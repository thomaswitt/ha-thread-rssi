"""Turn a single round of directed Thread measurements into sensor readings."""

import base64
from dataclasses import dataclass, field
from typing import Any

ROLES = {1: "detached", 2: "sleepy", 3: "end_device", 4: "reed", 5: "router", 6: "leader"}
ROLE_PATH = "0/53/1"
TABLE_PATH = "0/53/7"


def thread_address(attributes: dict) -> str | None:
    """Get the extended address of the Thread interface, ignoring Wi-Fi nodes."""
    for interface in attributes.get("0/51/0") or ():
        if not isinstance(interface, dict) or interface.get("7") != 4:
            continue
        try:
            address = base64.b64decode(interface["4"], validate=True)
        except (ValueError, KeyError, TypeError):
            continue
        if len(address) == 8:
            return address.hex()
    return None


def _integer(value: Any, minimum: int, maximum: int) -> int | None:
    return value if type(value) is int and minimum <= value <= maximum else None


@dataclass(frozen=True)
class Neighbor:
    """One local table entry. Children provide the other direction of a link."""

    ext: str
    rssi: int | None
    lqi: int | None
    error_rate: float | None = None
    child: bool = False
    trel: bool = False


def matter_neighbors(entries: list) -> list[Neighbor]:
    """Decode Matter's numeric field tags without narrowing 64-bit addresses."""
    neighbors = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        address = _integer(entry.get("0"), 0, (1 << 64) - 1)
        if address is None:
            continue
        avg = _integer(entry.get("6"), -128, 0)
        if avg is None:
            avg = _integer(entry.get("7"), -128, 0)
        neighbors[address] = Neighbor(
            f"{address:016x}",
            avg,
            _integer(entry.get("5"), 0, 3),
            _integer(entry.get("8"), 0, 100),
            child=bool(entry.get("13")),
        )
    if entries and not neighbors:
        raise ValueError("Invalid neighbor table")
    return list(neighbors.values())


@dataclass
class Node:
    """Data from one source in this polling cycle."""

    key: str
    name: str
    ext: str | None
    role: str
    status: str
    neighbors: list[Neighbor] = field(default_factory=list)
    role_cached: bool = False
    device_id: str | None = None


@dataclass(frozen=True)
class Link:
    """One visible link from a device to its parent or a router peer."""

    key: str
    peer: str
    peer_role: str
    rssi: int | None
    reverse_rssi: int | None
    lqi: int | None
    error_rate: float | None
    quality: str

    def attributes(self) -> dict:
        """Expose display data without internal entity keys or fabric IDs."""
        return {key: value for key, value in vars(self).items() if key != "key"}


@dataclass
class Reading:
    """A device and all of its current non-child links, strongest first."""

    node: Node
    links: dict[str, Link]
    summary: dict = field(default_factory=dict)

    @property
    def status(self) -> str:
        if self.node.status == "ok" and not self.node.neighbors and self.links:
            return "partial"
        if self.node.status == "ok" and not (self.links or self.summary.get("radio_neighbors")):
            return "empty"
        return self.node.status


def quality(local: int | None, remote: int | None) -> str:
    """Use the weaker of the measured directions, including one-sided links."""
    worst = min((value for value in (local, remote) if value is not None), default=None)
    if worst is None:
        return "unknown"
    if worst >= -75:
        return "good"
    return "fair" if worst >= -85 else "poor"


def build_mesh(nodes: list[Node]) -> dict[str, Reading]:
    """Join both directions within this round only. Never mix TREL with radio."""
    by_ext = {node.ext: node for node in nodes if node.ext}
    heard = {(node.ext, n.ext): n for node in nodes if node.ext for n in node.neighbors}
    parents: dict[str, list[tuple[Node, Neighbor]]] = {}
    for parent in nodes:
        for child in parent.neighbors:
            if child.child and not child.trel:
                parents.setdefault(child.ext, []).append((parent, child))
    result = {}
    for node in nodes:
        links = []
        for n in node.neighbors:
            if n.child:
                continue
            peer = by_ext.get(n.ext)
            other = heard.get((n.ext, node.ext))
            lan = n.trel or (other and other.trel)
            reverse = other.rssi if other else None
            links.append(
                Link(
                    peer.key if peer else n.ext,
                    peer.name if peer else f"? {n.ext}",
                    peer.role if peer else "unknown",
                    None if lan else n.rssi,
                    None if lan else reverse,
                    None if lan else n.lqi,
                    None if lan else n.error_rate,
                    "trel" if lan else quality(n.rssi, reverse),
                )
            )
        # A parent can still hear a sleepy device that missed the live read.
        # Don't pick a parent during a handover or replace a direct observation.
        if not node.neighbors and node.role in ("sleepy", "end_device", "reed"):
            candidates = parents.get(node.ext, [])
            if len(candidates) == 1:
                parent, child = candidates[0]
                if child.rssi is not None:
                    links.append(
                        Link(
                            parent.key,
                            parent.name,
                            parent.role,
                            None,
                            child.rssi,
                            None,
                            None,
                            quality(None, child.rssi),
                        )
                    )
        links.sort(
            key=lambda link: (
                link.quality == "trel",
                -(link.rssi if link.rssi is not None else -999),
                link.key,
            )
        )
        result[node.key] = Reading(node, {link.key: link for link in links})
    for reading in result.values():
        if reading.node.role == "border_router":
            reading.summary = _router_summary(reading.node, by_ext, heard)
    return result


def _router_summary(router: Node, by_ext: dict[str, Node], heard: dict) -> dict:
    """Keep local observations of children even if they did not answer this poll."""
    peers = {b if a == router.ext else a for a, b in heard if router.ext in (a, b)}
    readings = []
    trel = 0
    for ext in peers:
        pair = [heard.get((router.ext, ext)), heard.get((ext, router.ext))]
        if any(n and n.trel for n in pair):
            trel += 1
            continue
        name = by_ext[ext].name if ext in by_ext else f"? {ext}"
        readings.extend((n.rssi, name) for n in pair if n and n.rssi is not None)
    weakest, peer = min(readings, default=(None, None))
    return {
        "radio_neighbors": len(peers) - trel,
        "weakest_rssi": weakest,
        "weakest_peer": peer,
        "trel_count": trel,
    }
