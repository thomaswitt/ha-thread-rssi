#!/usr/bin/python3 -I
"""Export local OTBR observations to the current directory. Run on the Docker host."""

import json
import os
import re
import subprocess
import sys
import tempfile
import time

DESTINATION = "thread_rssi_otbr.json"
ADDRESS = re.compile(r"[0-9a-f]{16}")
RADIOS = re.compile(
    r"ExtAddr:([0-9a-f]{16}), RLOC16:0x[0-9a-f]{4}, "
    r"Radios:\[(15\.4\(\d+\)(?:, TREL\(\d+\))?|TREL\(\d+\))\]",
    re.IGNORECASE,
)


def ot_ctl(*args: str) -> list[str]:
    """Read one CLI result, requiring OpenThread's success marker."""
    output = subprocess.run(
        ["/usr/bin/docker", "exec", "otbr", "ot-ctl", *args],
        capture_output=True,
        check=True,
        text=True,
        timeout=4,
    ).stdout
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    if not lines or lines.pop() != "Done":
        raise ValueError("OpenThread command failed")
    return lines


def columns(line: str) -> list[str]:
    """Split an OpenThread table row."""
    return [cell.strip() for cell in line.strip("|").split("|")]


def collect() -> dict:
    """Read both tables, suppressing RSSI whenever a LAN radio is present."""
    timestamp = int(time.time())
    (address,) = ot_ctl("extaddr")
    if not ADDRESS.fullmatch(address.lower()):
        raise ValueError("Invalid address")

    header, _, *rows = ot_ctl("neighbor", "table")
    fields = columns(header)
    if not {"Role", "Avg RSSI", "Extended MAC"} <= set(fields):
        raise ValueError("Unknown table format")
    radios = {}
    for line in ot_ctl("multiradio", "neighbor", "list"):
        if match := RADIOS.fullmatch(line):
            radios[match[1].lower()] = "TREL" in match[2].upper()

    neighbors = []
    for line in rows:
        row = dict(zip(fields, columns(line), strict=True))
        ext = row["Extended MAC"].lower()
        # A neighbor can disappear between commands. Never infer a radio
        # measurement from a missing or unrecognized transport.
        if ext not in radios:
            continue
        trel = radios[ext]
        avg = int(row["Avg RSSI"])
        lqi = row.get("LQ In")
        if row["Role"] not in ("C", "R"):
            raise ValueError("Invalid role")
        neighbors.append(
            {
                "ext": ext,
                "router": row["Role"] == "R",
                "avg": None if trel or avg == 127 else avg,
                "lqi": None if trel or lqi is None else int(lqi),
                "trel": trel,
            }
        )
    if rows and not neighbors:
        raise ValueError("No matching radio information")
    return {"timestamp": timestamp, "ext": address.lower(), "neighbors": neighbors}


def export() -> None:
    """Publish a complete snapshot atomically with private permissions."""
    data = collect()
    with tempfile.NamedTemporaryFile(mode="w", dir=".", delete=False) as handle:
        try:
            json.dump(data, handle)
            handle.flush()
            os.replace(handle.name, DESTINATION)
        except OSError:
            os.unlink(handle.name)
            raise


if __name__ == "__main__":
    if os.geteuid() != 0:
        sys.exit("Run the OTBR exporter as root")
    try:
        export()
    except (OSError, ValueError, subprocess.SubprocessError):
        sys.exit("OTBR export failed. Check Docker, the otbr container and ot-ctl support.")
