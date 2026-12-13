#!/usr/bin/python3 -I
"""Export local OTBR observations to the current directory. Run on the Docker host."""

import argparse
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
    r"ExtAddr:([0-9a-f]{16}), RLOC16:(0x[0-9a-f]{4}), "
    r"Radios:\[(15\.4\(\d+\)(?:, TREL\(\d+\))?|TREL\(\d+\))\]",
    re.IGNORECASE,
)
ENTRY = re.compile(r"rloc16:(0x[0-9a-f]{4}) ext-addr:([0-9a-f]{16}) ver:\d+", re.IGNORECASE)
CLI_ERRORS = (OSError, ValueError, subprocess.SubprocessError)


def ot_ctl(*args: str, timeout: float = 4) -> list[str]:
    """Read one CLI result, requiring OpenThread's success marker."""
    output = subprocess.run(
        ["/usr/bin/docker", "exec", "otbr", "ot-ctl", *args],
        capture_output=True,
        check=True,
        text=True,
        timeout=timeout,
    ).stdout
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    if not lines or lines.pop() != "Done":
        raise ValueError("OpenThread command failed")
    return lines


def columns(line: str) -> list[str]:
    """Split an OpenThread table row."""
    return [cell.strip() for cell in line.strip("|").split("|")]


def local_table() -> list[dict]:
    """Read the local table with column names from the running OTBR version."""
    header, _, *rows = ot_ctl("neighbor", "table")
    fields = columns(header)
    if not {"Role", "Avg RSSI", "Extended MAC"} <= set(fields):
        raise ValueError("Unknown table format")
    return [dict(zip(fields, columns(line), strict=True)) for line in rows]


def router_locators(rows: list[dict]) -> dict[str, str]:
    """Only allow unique, non-reserved Thread router addresses as query targets."""
    result = {}
    seen = set()
    for row in rows:
        ext, rloc = row["Extended MAC"].lower(), row.get("RLOC16", "").lower()
        if row["Role"] != "R" or not re.fullmatch(r"0x[0-9a-f]{4}", rloc):
            continue
        if int(rloc, 16) % 1024 or rloc == "0xfc00" or not ADDRESS.fullmatch(ext):
            continue
        if ext in result or rloc in seen:
            return {}
        result[ext] = rloc
        seen.add(rloc)
    return result


def mesh_table(
    lines: list[str], router: bool, target: str
) -> tuple[list[dict], set[tuple[int, str]]]:
    """Parse one complete meshdiag reply. Error rates are optional, LQI is absent."""
    entries = []
    ids = set()
    for line in lines:
        if header := ENTRY.fullmatch(line):
            rloc = int(header[1], 16)
            if router:
                if rloc % 1024 or rloc == 0xFC00:
                    raise ValueError("Invalid router address")
                ids.add((rloc >> 10, header[2].lower()))
            elif not 0 < rloc - int(target, 16) < 1024:
                raise ValueError("Wrong parent in child table")
            entries.append(
                {
                    "ext": header[2].lower(),
                    "router": router,
                    "lqi": None,
                    "trel": False,
                    "error_rate": None,
                }
            )
        elif not entries or line.startswith("rloc16:"):
            raise ValueError("Invalid meshdiag entry")
        elif line.startswith("rss"):
            match = re.fullmatch(r"rss - ave:(-?\d+) last:-?\d+\s+margin:-?\d+", line)
            if not match or "avg" in entries[-1] or not -128 <= (avg := int(match[1])) <= 127:
                raise ValueError("Invalid meshdiag RSSI")
            entries[-1]["avg"] = None if avg == 127 else avg
        elif line.startswith("err-rate"):
            match = re.fullmatch(r"err-rate - frame:(\d+(?:\.\d+)?)% msg:\d+(?:\.\d+)?%", line)
            if not match or (rate := float(match[1])) > 100:
                raise ValueError("Invalid meshdiag error rate")
            entries[-1]["error_rate"] = rate
    if any("avg" not in entry for entry in entries):
        raise ValueError("Missing meshdiag RSSI")
    return entries, ids


def remote_tables(
    local: str, targets: dict[str, str], trel: set[str]
) -> tuple[list[dict], int | None]:
    """Use one bounded, sequential meshdiag session and revalidate locator ownership."""
    deadline = time.monotonic() + 20
    results = []
    reports = {}
    # Three slow targets can exhaust the deadline. Rotate the first one per minute.
    ordered = list(targets.items())
    start = int(time.time() // 60) % len(ordered) if len(ordered) > 2 else 0
    for ext, rloc in ordered[start:] + ordered[:start]:
        neighbors = []
        completed = 0
        for command in ("childtable", "routerneighbortable"):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            try:
                lines = ot_ctl("meshdiag", command, rloc, timeout=min(remaining, 4))
                table, ids = mesh_table(lines, command == "routerneighbortable", rloc)
            except CLI_ERRORS:
                continue
            completed += 1
            reports.setdefault(ext, set()).update(ids)
            for row in table:
                if row["ext"] == local:
                    row.update(trel=True, avg=None, error_rate=None)
                elif row["ext"] in trel:
                    # meshdiag doesn't reveal the transport between two other routers.
                    continue
                neighbors.append(row)
        if completed and len({row["ext"] for row in neighbors}) == len(neighbors):
            results.append({"ext": ext, "neighbors": neighbors, "partial": completed == 1})
    if not results:
        return [], None
    try:
        current = router_locators(local_table())
    except CLI_ERRORS:
        return [], None
    remotes = [row for row in results if current.get(row["ext"]) == targets[row["ext"]]]

    # Only trust reporters whose locator still matches. Router IDs can be reassigned.
    claims = {(int(rloc, 16) >> 10, ext) for ext, rloc in current.items() if ext != local}
    for remote in remotes:
        claims.update(reports[remote["ext"]])
    candidates = {rid for rid, ext in claims if ext == local}
    if len(candidates) != 1 or any(rid in candidates and ext != local for rid, ext in claims):
        return remotes, None
    return remotes, candidates.pop()


def collect(meshdiag: bool = False) -> dict:
    """Read both tables, suppressing RSSI whenever a LAN radio is present."""
    timestamp = int(time.time())
    (address,) = ot_ctl("extaddr")
    address = address.lower()
    if not ADDRESS.fullmatch(address):
        raise ValueError("Invalid address")

    rows = local_table()
    radios = {}
    for line in ot_ctl("multiradio", "neighbor", "list"):
        if match := RADIOS.fullmatch(line):
            radios[match[1].lower()] = (match[2].lower(), "TREL" in match[3].upper())

    neighbors = []
    for row in rows:
        ext = row["Extended MAC"].lower()
        # A neighbor can disappear between commands. Never infer a radio
        # measurement from a missing or unrecognized transport.
        if ext not in radios:
            continue
        _, trel = radios[ext]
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
    data = {"timestamp": timestamp, "ext": address, "neighbors": neighbors}
    if meshdiag:
        targets = {
            ext: rloc
            for ext, rloc in router_locators(rows).items()
            if ext != address and radios.get(ext) == (rloc, True)
        }
        trel_peers = {ext for ext, (_, trel) in radios.items() if trel}
        data["remotes"], router_id = remote_tables(address, targets, trel_peers)
        if router_id is not None:
            data["router_id"] = router_id
    return data


def export(meshdiag: bool = False) -> None:
    """Publish a complete snapshot atomically with private permissions."""
    data = collect(meshdiag)
    with tempfile.NamedTemporaryFile(mode="w", dir=".", delete=False) as handle:
        try:
            json.dump(data, handle)
            handle.flush()
            os.replace(handle.name, DESTINATION)
        except OSError:
            os.unlink(handle.name)
            raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--meshdiag", action="store_true", help="Query other TREL routers")
    options = parser.parse_args()
    if os.geteuid() != 0:
        sys.exit("Run the OTBR exporter as root")
    try:
        export(options.meshdiag)
    except CLI_ERRORS:
        sys.exit("OTBR export failed. Check Docker, the otbr container and ot-ctl support.")
