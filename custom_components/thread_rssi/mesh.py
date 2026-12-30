"""Turn a single round of directed Thread measurements into sensor readings."""

import base64
from collections import Counter
from dataclasses import dataclass, field
from hashlib import sha256
from typing import Any

ROLES = {1: "detached", 2: "sleepy", 3: "end_device", 4: "reed", 5: "router", 6: "leader"}
ROLE_PATH = "0/53/1"
TABLE_PATH = "0/53/7"
ROUTE_PATH = "0/53/8"


def node_id(key: str) -> str:
    """Match nodes, peers and route targets without exposing the fabric ID."""
    return sha256(key.encode()).hexdigest()[:32]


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


def supports_neighbor_table(attributes: dict) -> bool:
    """Skip reads only when Matter explicitly omits the cluster or attribute."""
    for path, required in (("0/29/1", 53), ("0/53/65531", 7)):
        ids = attributes.get(path)
        if (
            isinstance(ids, list)
            and ids
            and all(type(i) is int for i in ids)
            and required not in ids
        ):
            return False
    return True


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
    routes: list[dict] = field(default_factory=list)
    router_id: int | None = None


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
    parent: bool = False
    next_hop_for: tuple[str, ...] = ()
    next_hop_ids: tuple[str | None, ...] = ()

    def attributes(self) -> dict:
        """Expose display data without internal entity keys or fabric IDs."""
        return {
            key: value
            for key, value in vars(self).items()
            if key != "key" and (key != "next_hop_ids" or value)
        }


@dataclass
class Reading:
    """A device's confirmed parent first, then its other links by signal strength."""

    node: Node
    links: dict[str, Link]
    summary: dict = field(default_factory=dict)
    router_id: int | None = None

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
    addresses = Counter(node.ext for node in nodes if node.ext)
    tables = {n.key: _route_table(n.routes) for n in nodes if n.routes and n.status == "ok"}
    router_ids, destinations = _router_ids(nodes, tables, addresses)
    heard = {(node.ext, n.ext): n for node in nodes if node.ext for n in node.neighbors}
    parents: dict[str, list[tuple[Node, Neighbor]]] = {}
    for parent in nodes:
        if parent.status not in ("ok", "partial"):
            continue
        if parent.role not in ("router", "leader", "border_router"):
            continue
        for child in parent.neighbors:
            if child.child and not child.trel:
                parents.setdefault(child.ext, []).append((parent, child))
    result = {}
    for node in nodes:
        links = []
        # Count all current claims, including an old parent still reporting a handover.
        claims = parents.get(node.ext, [])
        parent = child = None
        # A device without Thread diagnostics can still be listed as a child.
        can_be_child = node.role in ("sleepy", "end_device", "reed") or (
            node.role == "unknown" and not node.neighbors
        )
        if can_be_child and len(claims) == 1:
            candidate, report = claims[0]
            if addresses[node.ext] == addresses[candidate.ext] == 1:
                parent, child = candidate, report
        hops = (
            _next_hops(node, tables[node.key], by_ext, destinations) if node.key in tables else {}
        )
        for n in node.neighbors:
            if n.child:
                continue
            peer = by_ext.get(n.ext)
            other = heard.get((n.ext, node.ext))
            lan = n.trel or (other and other.trel)
            reverse = other.rssi if other else None
            targets = () if lan else hops.get(n.ext, ())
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
                    parent=parent is not None and peer is parent and other is child and not lan,
                    next_hop_for=tuple(name for name, _ in targets),
                    next_hop_ids=tuple(target_id for _, target_id in targets),
                )
            )
        # A parent can still hear a sleepy device that missed the live read.
        # Don't pick a parent during a handover or replace a direct observation.
        if not node.neighbors and parent and child and child.rssi is not None:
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
                    parent=True,
                )
            )
        links.sort(
            key=lambda link: (
                not link.parent,
                link.quality == "trel",
                -(link.rssi if link.rssi is not None else -999),
                link.key,
            )
        )
        result[node.key] = Reading(
            node, {link.key: link for link in links}, router_id=router_ids.get(node.ext)
        )
    for reading in result.values():
        if reading.node.role == "border_router":
            reading.summary = _router_summary(reading.node, by_ext, heard)
    return result


def _link_cost(row: dict) -> int | None:
    if row.get("9") is False:
        return 16
    incoming, outgoing = (_integer(row.get(k), 0, 3) for k in ("5", "6"))
    if row.get("9") is not True or incoming is None or outgoing is None:
        return None
    return (16, 4, 2, 1)[min(incoming, outgoing)]


def _route_table(rows: list[dict]) -> dict[int, dict]:
    """Keep allocated routers with matching RLOC16s. Reject duplicate IDs."""
    routes = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("8") is not True:
            continue
        target = _integer(row.get("2"), 0, 62)
        if target is None or _integer(row.get("1"), 0, 0xFFFF) != target << 10:
            continue
        if target in routes:
            return {}
        routes[target] = row
    return routes


def _router_ids(
    nodes: list[Node], tables: dict[str, dict[int, dict]], addresses: Counter
) -> tuple[dict[str, int], dict[tuple[str, int], Node]]:
    """Keep device labels unique across networks and resolve names within a first hop."""
    claims: set[tuple[str, int]] = set()
    targets: dict[tuple[str, int], set[str]] = {}
    for node in nodes:
        if node.status == "ok" and node.ext and _integer(node.router_id, 0, 62) is not None:
            claims.add((node.ext, node.router_id))
            for neighbor in node.neighbors:
                if neighbor.trel:
                    targets.setdefault((neighbor.ext, node.router_id), set()).add(node.ext)
        radios = {}
        for rid, row in tables.get(node.key, {}).items():
            address = _integer(row.get("0"), 1, (1 << 64) - 1)
            if address is None:
                continue
            ext = f"{address:016x}"
            # A router has no established link to itself.
            if row.get("9") is True or (ext == node.ext and row.get("9") is False):
                claims.add((ext, rid))
                radios[rid] = ext
        # A table identifying both radios links them to the same partition.
        for via in radios.values():
            for rid, ext in radios.items():
                if via != ext:
                    targets.setdefault((via, rid), set()).add(ext)

    # Even unnamed radios count when two partitions reuse an ID.
    ext_count = Counter(ext for ext, _ in claims)
    id_count = Counter(rid for _, rid in claims)
    unique = {ext for ext, count in ext_count.items() if count == 1 and addresses[ext] <= 1}
    routers = {
        n.ext: n
        for n in nodes
        if n.ext in unique and n.role in ("router", "leader", "border_router")
    }
    labels = {ext: rid for ext, rid in claims if ext in routers and id_count[rid] == 1}
    destinations = {}
    for (via, rid), candidates in targets.items():
        if via in unique and len(candidates) == 1:
            (ext,) = candidates
            if ext in routers:
                destinations[via, rid] = routers[ext]
    return labels, destinations


def _next_hops(
    node: Node,
    routes: dict[int, dict],
    by_ext: dict[str, Node],
    destinations: dict[tuple[str, int], Node],
) -> dict[str, list[tuple[str, str | None]]]:
    """Estimate indirect routes using OpenThread's strict lower-cost comparison."""
    neighbors = {n.ext for n in node.neighbors if not n.child and not n.trel}
    result: dict[str, list[tuple[str, str | None]]] = {}
    for target, row in routes.items():
        hop_id = _integer(row.get("3"), 0, 62)
        cost = _integer(row.get("4"), 1, 15)
        direct = _link_cost(row)
        if hop_id == target or hop_id not in routes or cost is None or direct is None:
            continue
        hop = routes[hop_id]
        # NextHop can be an unused alternate. PathCost excludes the first link.
        first = _link_cost(hop)
        if first is None or cost + first >= direct:
            continue
        address = _integer(hop.get("0"), 1, (1 << 64) - 1)
        destination = _integer(row.get("0"), 0, (1 << 64) - 1)
        if address is None or destination is None:
            continue
        via, ext = f"{address:016x}", f"{destination:016x}"
        if via not in neighbors or via == ext or node.ext in (via, ext):
            continue
        peer = by_ext.get(ext) if destination else None
        if not destination and row["9"] is False:
            router = destinations.get((via, target))
            if router and router.ext not in (node.ext, via):
                peer = router
        destination_info = (peer.name, node_id(peer.key)) if peer else (f"Router {target}", None)
        result.setdefault(via, []).append(destination_info)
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
        peer = by_ext.get(ext)
        name = peer.name if peer else f"? {ext}"
        peer_id = node_id(peer.key if peer else ext)
        readings.extend((n.rssi, name, peer_id) for n in pair if n and n.rssi is not None)
    weakest, name, peer_id = min(readings, default=(None, None, None))
    return {
        "radio_neighbors": len(peers) - trel,
        "weakest_rssi": weakest,
        "weakest_peer": name,
        "weakest_peer_id": peer_id,
        "trel_count": trel,
    }
