"""The only interface to the built-in Matter and OTBR runtime objects."""

import asyncio
import logging
import re
from collections import Counter
from datetime import timedelta

from homeassistant.components.matter.helpers import get_node_device_identifier
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from matter_server.client.exceptions import MatterClientException
from matter_server.common.errors import MatterError

from .const import DEFAULT_INTERVAL, DOMAIN, INTERVAL
from .mesh import (
    ROLE_PATH,
    ROLES,
    ROUTE_PATH,
    TABLE_PATH,
    Neighbor,
    Node,
    Reading,
    build_mesh,
    matter_neighbors,
    node_id,
    supports_neighbor_table,
    thread_address,
)
from .snapshot import read_snapshot

_LOGGER = logging.getLogger(__name__)
MAX_CONCURRENT = 8
NODE_TIMEOUT = 15
ROUTER_TABLE_TIMEOUT = 7
POLL_BUDGET = 45
UNSUPPORTED_ATTRIBUTE = 0x86
UNSUPPORTED_READ = 0x8F
UNSUPPORTED_CLUSTER = 0xC3


def _observed_border_routers(
    hass: HomeAssistant,
    nodes: list[Node],
    registered: dict[str, dr.DeviceEntry],
    pending_agent_ids: set[str],
) -> list[Node]:
    """Match new peers and previously identified radios to current Thread advertisements."""
    if "thread" not in hass.config.components:
        return []
    # Only discovered routers use a bare radio address as their registry key.
    candidates = {key for key in registered if re.fullmatch("[0-9a-f]{16}", key)}
    # Until all OTBR addresses are known a new discovery could duplicate one.
    if all(node.ext for node in nodes if node.role == "border_router"):
        candidates.update(n.ext for node in nodes for n in node.neighbors if not n.child)
    candidates.difference_update(node.ext for node in nodes)
    if not candidates:
        return []

    try:
        from homeassistant.components.thread.discovery import async_read_zeroconf_cache
        from homeassistant.components.zeroconf import async_get_async_zeroconf

        records = async_read_zeroconf_cache(async_get_async_zeroconf(hass))
    except (ImportError, HomeAssistantError, OSError, AttributeError, ValueError) as exc:
        _LOGGER.debug("Thread discovery unavailable (%s)", type(exc).__name__)
        return []

    counts = Counter(record.extended_address for record in records)
    routers = []
    for record in records:
        ext = record.extended_address
        if (
            ext not in candidates
            or ext == "0000000000000000"
            or counts[ext] != 1
            or record.unconfigured
            or record.border_agent_id in pending_agent_ids
        ):
            continue
        # Keep the existing unknown peer's key so signal histories survive discovery.
        name = (record.model_name or "").strip()
        vendor = (record.vendor_name or "").strip()
        if vendor and not name.casefold().startswith(vendor.split()[0].casefold()):
            name = f"{vendor} {name}".strip()
        if not name and (device := registered.get(ext)):
            name = device.name_by_user or device.name
        if name:
            routers.append(Node(ext, name, ext, "border_router", "unmeasured"))
    return sorted(routers, key=lambda r: r.key)


async def _read_diagnostics(client, node_id: int, node: Node, paths: list[str] | str) -> bool:
    """Keep the live role even if the device omits or rejects its neighbor table."""
    try:
        result = await client.read_attribute(node_id, paths)
    except MatterError as exc:
        # A combined request can fail on the role even when the table is readable.
        if paths == TABLE_PATH or exc.status not in (UNSUPPORTED_ATTRIBUTE, UNSUPPORTED_READ):
            raise
        _LOGGER.debug("Matter node %s: unsupported attribute in %s", node_id, paths)
        return False
    if not isinstance(result, dict):
        _LOGGER.debug("Matter node %s returned an invalid read response for %s", node_id, paths)
        return False
    role = result.get(ROLE_PATH)
    if type(role) is int and (role == 0 or role in ROLES):
        node.role = ROLES.get(role, "unknown")
        node.role_cached = False
    table = result.get(TABLE_PATH)
    if not isinstance(table, list):
        reason = "invalid" if TABLE_PATH in result else "missing"
        _LOGGER.debug("Matter node %s: %s neighbor table for %s", node_id, reason, paths)
        return False
    try:
        node.neighbors = matter_neighbors(table)
    except ValueError:
        _LOGGER.debug("Matter node %s: invalid neighbor rows for %s", node_id, paths)
        return False
    if node.role in ("router", "leader") and isinstance(result.get(ROUTE_PATH), list):
        node.routes = result[ROUTE_PATH]
    return True


async def _read_node(client, node_id: int, node: Node, slots: asyncio.Semaphore) -> None:
    async with slots:
        node.status = "timeout"
        try:
            async with asyncio.timeout(NODE_TIMEOUT):
                if node.role in ("router", "leader"):
                    try:
                        # Leave time for a basic read if the optional table stalls.
                        async with asyncio.timeout(ROUTER_TABLE_TIMEOUT):
                            if await _read_diagnostics(
                                client, node_id, node, [ROLE_PATH, TABLE_PATH, ROUTE_PATH]
                            ):
                                node.status = "ok"
                                return
                    except (TimeoutError, MatterError, MatterClientException) as exc:
                        _LOGGER.debug(
                            "Matter node %s: retrying without route table (%s)",
                            node_id,
                            type(exc).__name__,
                        )
                ok = await _read_diagnostics(client, node_id, node, [ROLE_PATH, TABLE_PATH])
                if not ok:
                    ok = await _read_diagnostics(client, node_id, node, TABLE_PATH)
                node.status = "ok" if ok else "error"
        except TimeoutError:
            _LOGGER.debug("Matter node %s: Thread read timed out", node_id)
        except asyncio.CancelledError:
            # Matter Server cancels pending replies on disconnect.
            if asyncio.current_task().cancelling():
                raise
            _LOGGER.debug("Matter node %s: Thread read cancelled by server", node_id)
            node.status = "error"
        except (MatterError, MatterClientException, OSError, TypeError, ValueError) as exc:
            status = exc.status if isinstance(exc, MatterError) else None
            _LOGGER.debug(
                "Matter node %s: Thread read failed (%s%s)",
                node_id,
                type(exc).__name__,
                f", status {status}" if type(status) is int else "",
            )
            node.status = (
                "unsupported"
                if status in (UNSUPPORTED_ATTRIBUTE, UNSUPPORTED_READ, UNSUPPORTED_CLUSTER)
                else "error"
            )


class ThreadCoordinator(DataUpdateCoordinator[dict[str, Reading]]):
    """Bound live reads and retain only identities between poll cycles."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=timedelta(minutes=entry.options.get(INTERVAL, DEFAULT_INTERVAL)),
        )
        self._addresses: dict[str, str] = {}
        self._snapshot_sources: set[str] = set()
        self._next_node: str | None = None

    async def _read_router(self, entry: ConfigEntry, node: Node) -> None:
        try:
            async with asyncio.timeout(3):
                address = await entry.runtime_data.get_extended_address()
            if not isinstance(address, bytes) or len(address) != 8 or not any(address):
                raise ValueError("Invalid address")
            node.ext = self._addresses[entry.entry_id] = address.hex()
            node.status = "unmeasured"
        except (HomeAssistantError, OSError, ValueError, AttributeError):
            node.status = "error"

    def _unique_routers(
        self, routers: list[Node], registered: dict[str, dr.DeviceEntry]
    ) -> list[Node]:
        """Keep a registered sensor identity when several entries reach one radio."""
        saved = self.config_entry.data.get("otbr_owners", [])
        owners = set(saved).intersection(router.key for router in routers)

        def priority(router: Node) -> tuple[bool, bool, bool, bool]:
            record = registered.get(router.key)
            previous = (self.data or {}).get(router.key)
            return (
                bool(record and record.disabled),
                router.key not in owners,
                previous is None or previous.node.ext is None,
                record is None,
            )

        # Before deduplication, the last entry for an address owned the peer links.
        unique = {}
        for router in sorted(reversed(routers), key=priority):
            # Unresolved entries must never collapse together by name or missing address.
            primary = unique.setdefault(router.ext or router.key, router)
            if primary is router:
                continue
            owners.add(primary.key)
            owners.discard(router.key)
            if router.status == "unmeasured":
                primary.status = router.status
        # Both entries can have registry records after a delayed startup. Remember
        # which one owns the links across reloads, without storing radio addresses.
        if owners != set(saved):
            self.hass.config_entries.async_update_entry(
                self.config_entry, data={**self.config_entry.data, "otbr_owners": sorted(owners)}
            )
        return sorted(unique.values(), key=lambda r: r.key)

    async def _apply_snapshot(self, routers: list[Node], nodes: list[Node]) -> None:
        path = self.hass.config.path("thread_rssi_otbr.json")
        try:
            snapshot = await self.hass.async_add_executor_job(read_snapshot, path)
        except ValueError:
            _LOGGER.debug("Ignoring invalid or expired local OTBR snapshot")
            snapshot = None
        for router in routers:
            if router.key in self._snapshot_sources:
                router.status = "stale"
        if not snapshot:
            return
        address, rows, remotes, router_id = snapshot
        configured = {router.ext: router for router in routers}
        if address not in configured:
            return
        configured[address].router_id = router_id
        matter_addresses = {node.ext for node in nodes}
        for table in [{"ext": address, "neighbors": rows}, *remotes]:
            if not (router := configured.get(table["ext"])):
                continue
            self._snapshot_sources.add(router.key)
            router.status = "partial" if table.get("partial") else "ok"
            for row in table["neighbors"]:
                # Remote router tables do not identify their transports. Accept
                # only the known LAN hop and Matter peers for router-to-router links.
                if (
                    router.ext != address
                    and row["router"]
                    and not row["trel"]
                    and row["ext"] not in matter_addresses
                ):
                    continue
                router.neighbors.append(
                    Neighbor(
                        row["ext"],
                        row["avg"],
                        row["lqi"],
                        row.get("error_rate"),
                        child=not row["router"],
                        trel=row["trel"],
                    )
                )

    async def _async_update_data(self) -> dict[str, Reading]:
        entries = self.hass.config_entries.async_loaded_entries("matter")
        if not entries:
            raise UpdateFailed("The Matter integration is not loaded")
        entry = entries[0]
        try:
            client = entry.runtime_data.adapter.matter_client
            info = client.server_info
            devices = client.get_nodes()
            if info is None or not callable(client.read_attribute):
                raise UpdateFailed("Matter Server is not ready")
        except AttributeError as exc:
            raise UpdateFailed("Incompatible Matter client") from exc

        registry = dr.async_get(self.hass)
        slots = asyncio.Semaphore(MAX_CONCURRENT)
        nodes = []
        pending = []
        labels = {}
        for device in devices:
            attrs = device.node_data.attributes
            if (ext := thread_address(attrs)) is None:
                continue
            identifier = get_node_device_identifier(info, device.node_id)
            record = registry.async_get_device_by_identifier(identifier, entry.entry_id)
            name = (record.name_by_user or record.name) if record else None
            role = attrs.get(ROLE_PATH)
            node = Node(
                identifier[1],
                name or f"Matter {device.node_id}",
                ext,
                ROLES.get(role, "unknown") if type(role) is int else "unknown",
                "not_polled" if device.available else "offline",
                role_cached=type(role) is int and role in ROLES,
                device_id=record.id if record else None,
            )
            nodes.append(node)
            labels[node.key] = device.node_id
            if device.available and not supports_neighbor_table(attrs):
                node.status = "unsupported"
                _LOGGER.debug("Matter node %s does not advertise a neighbor table", device.node_id)
            elif device.available:
                pending.append(node)

        # Resume at a queued node if the previous cycle ran out of time.
        start = next((i for i, n in enumerate(pending) if n.key == self._next_node), 0)
        pending = pending[start:] + pending[:start]
        tasks = [_read_node(client, labels[n.key], n, slots) for n in pending]

        routers = []
        borders = self.hass.config_entries.async_entries(
            "otbr", include_ignore=False, include_disabled=False
        )
        for border in borders:
            router = Node(
                f"otbr_{border.entry_id}",
                border.title,
                self._addresses.get(border.entry_id),
                "border_router",
                "error",
            )
            routers.append(router)
            if border.state is ConfigEntryState.LOADED:
                tasks.append(self._read_router(border, router))

        # Queued nodes remain 'not_polled'. Cancellation drains the in-flight requests.
        try:
            async with asyncio.timeout(POLL_BUDGET):
                await asyncio.gather(*tasks)
        except TimeoutError:
            pass
        self._next_node = next((n.key for n in pending if n.status == "not_polled"), None)
        registered = {
            key: device
            for device in dr.async_entries_for_config_entry(registry, self.config_entry.entry_id)
            for domain, key in device.identifiers
            if domain == DOMAIN
        }
        routers = self._unique_routers(routers, registered)
        if routers:
            await self._apply_snapshot(routers, nodes)
        # A pending OTBR may already identify its advertisement by Border Agent ID.
        pending_agent_ids = {
            border.unique_id
            for border in borders
            if border.entry_id not in self._addresses and border.unique_id
        }
        routers.extend(
            _observed_border_routers(self.hass, nodes + routers, registered, pending_agent_ids)
        )
        for router in routers:
            if (record := registered.get(router.key)) and record.name_by_user:
                router.name = record.name_by_user
        names = Counter(node.name for node in nodes + routers)
        for node in nodes:
            if names[node.name] > 1:
                node.name += f" · #{labels[node.key]}"
        for router in routers:
            record = registered.get(router.key)
            if record and record.name_by_user:
                continue
            # A missing peer must not renumber the other routers sharing its model.
            label = f"{router.name} · {node_id(router.key)[:6]}"
            if names[router.name] > 1 or (record and record.name == label):
                router.name = label
        return build_mesh(nodes + routers)
