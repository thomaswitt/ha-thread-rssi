"""Read the optional local OTBR snapshot in an executor."""

import json
import os
import re
import stat
import time

_MAX_SIZE = 64 * 1024
_ADDRESS = re.compile(r"[0-9a-f]{16}")


def _valid_neighbor(row: dict) -> bool:
    if not isinstance(row, dict) or set(row) - {"error_rate"} != {
        "ext",
        "router",
        "avg",
        "lqi",
        "trel",
    }:
        return False
    avg, lqi, rate = row["avg"], row["lqi"], row.get("error_rate")
    return (
        isinstance(row["ext"], str)
        and bool(_ADDRESS.fullmatch(row["ext"]))
        and isinstance(row["router"], bool)
        and isinstance(row["trel"], bool)
        and (avg is None or (type(avg) is int and -128 <= avg <= 126))
        and (lqi is None or (type(lqi) is int and 0 <= lqi <= 3))
        and (rate is None or (type(rate) in (float, int) and 0 <= rate <= 100))
        and (not row["trel"] or (avg is None and lqi is None and rate is None))
    )


def _valid_table(ext: str, rows: list[dict]) -> bool:
    return (
        isinstance(ext, str)
        and bool(_ADDRESS.fullmatch(ext))
        and isinstance(rows, list)
        and all(_valid_neighbor(row) for row in rows)
        and len({ext} | {row["ext"] for row in rows}) == len(rows) + 1
    )


def read_snapshot(path: str) -> tuple[str, list[dict], list[dict], int | None] | None:
    """Return a recent local snapshot, None if absent, or raise ValueError."""
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return None
    except OSError:
        raise ValueError("Cannot open OTBR snapshot") from None
    try:
        info = os.fstat(fd)
        if (
            not stat.S_ISREG(info.st_mode)
            or info.st_uid not in (0, os.geteuid())
            or stat.S_IMODE(info.st_mode) != 0o600
        ):
            raise ValueError
        raw = os.read(fd, _MAX_SIZE + 1)
        if len(raw) > _MAX_SIZE:
            raise ValueError
        data = json.loads(raw)
    except (OSError, ValueError, RecursionError):
        raise ValueError("Cannot read OTBR snapshot") from None
    finally:
        os.close(fd)

    if not isinstance(data, dict) or set(data) - {"remotes", "router_id"} != {
        "timestamp",
        "ext",
        "neighbors",
    }:
        raise ValueError("Invalid OTBR snapshot")
    router_id = data.get("router_id")
    if "router_id" in data and (type(router_id) is not int or not 0 <= router_id <= 62):
        raise ValueError("Invalid OTBR router ID")
    timestamp = data["timestamp"]
    if type(timestamp) is not int or not -5 <= time.time() - timestamp <= 150:
        raise ValueError("Expired OTBR snapshot")
    ext, rows = data["ext"], data["neighbors"]
    remotes = data.get("remotes", [])
    if not _valid_table(ext, rows) or not isinstance(remotes, list):
        raise ValueError("Invalid OTBR neighbors")
    targets = {row["ext"] for row in rows if row["router"] and row["trel"]}
    for remote in remotes:
        if (
            not isinstance(remote, dict)
            or set(remote) != {"ext", "neighbors", "partial"}
            or not isinstance(remote["partial"], bool)
            or not _valid_table(remote["ext"], remote["neighbors"])
            or remote["ext"] not in targets
            or any(row["trel"] != (row["ext"] == ext) for row in remote["neighbors"])
        ):
            raise ValueError("Invalid remote OTBR table")
        targets.remove(remote["ext"])
    return ext, rows, remotes, router_id
