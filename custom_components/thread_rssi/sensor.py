"""Stable node sensors and directed router links for Thread diagnostics."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import PERCENTAGE, SIGNAL_STRENGTH_DECIBELS_MILLIWATT
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import ThreadCoordinator
from .mesh import Link, Reading, node_id

PARALLEL_UPDATES = 0
METRICS = ("rssi", "reverse_rssi", "lqi", "error_rate", "quality")
SIGNAL_METRICS = ("rssi", "reverse_rssi", "weakest_rssi")
ICONS = {
    "role": "mdi:access-point-network",
    "status": "mdi:check-network-outline",
    "peer": "mdi:transit-connection-variant",
    "quality": "mdi:signal",
    "lqi": "mdi:signal-cellular-3",
    "error_rate": "mdi:alert-circle-outline",
    "radio_neighbors": "mdi:access-point-network",
    "weakest_peer": "mdi:signal-cellular-1",
    "trel_count": "mdi:lan-connect",
}


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry[ThreadCoordinator],
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Discover new nodes and links after setup, including late sleepy replies."""
    coordinator = entry.runtime_data
    known = set()

    @callback
    def discover() -> None:
        new = []
        for reading in coordinator.data.values():
            for metric, peer in _sensors(reading):
                key = (reading.node.key, metric, peer)
                if key not in known:
                    new.append(ThreadSensor(coordinator, reading, metric, peer, known))
                    known.add(key)
        if new:
            async_add_entities(new)

    async_add_entities([LinkCount(coordinator)])
    discover()
    entry.async_on_unload(coordinator.async_add_listener(discover))


def _sensors(reading: Reading):
    yield "status", None
    yield "role", None
    for metric in reading.summary:
        if metric != "weakest_peer_id":
            yield metric, None
    # A roaming end device keeps its history as it changes parent. For routers
    # a measurement belongs to a particular peer, never to its position in a list.
    if reading.node.role not in ("router", "leader", "border_router"):
        yield "peer", None
        for metric in METRICS:
            yield metric, None
        if len(reading.links) <= 1:
            return
    for peer, link in reading.links.items():
        for metric in METRICS:
            if metric != "quality" and link.quality == "trel":
                continue
            if (
                reading.node.role == "border_router"
                and metric in ("lqi", "error_rate")
                and getattr(link, metric) is None
            ):
                continue
            yield metric, peer


class LinkCount(CoordinatorEntity[ThreadCoordinator], SensorEntity):
    """Provide an update target even before the first Thread device joins."""

    _attr_unique_id = "thread_rssi_links"
    _attr_name = "Thread RSSI links"
    _attr_icon = "mdi:transit-connection-variant"

    @property
    def native_value(self) -> int:
        return sum(len(reading.links) for reading in self.coordinator.data.values())


class ThreadSensor(CoordinatorEntity[ThreadCoordinator], SensorEntity):
    """A node diagnostic, a current parent metric, or one directed router metric."""

    _attr_has_entity_name = True
    _unrecorded_attributes = frozenset(
        {
            "links",
            "thread_rssi_id",
            "router_id",
            "metric",
            "peer",
            "peer_id",
            "weakest_peer_id",
            "next_hop_ids",
        }
    )

    def __init__(
        self,
        coordinator: ThreadCoordinator,
        reading: Reading,
        metric: str,
        peer: str | None,
        known: set[tuple[str, str, str | None]],
    ) -> None:
        super().__init__(coordinator)
        node = reading.node
        self._key = node.key
        self._peer = peer
        self._metric = metric
        self._known = known
        self._thread_rssi_id = node_id(node.key)
        self._attr_unique_id = f"{node.key}_{peer or 'current'}_{metric}"
        self._attr_translation_key = f"link_{metric}" if peer else metric
        if peer:
            self._attr_translation_placeholders = {"peer": reading.links[peer].peer}

        if node.device_id:
            self.device_entry = dr.async_get(coordinator.hass).async_get(node.device_id)
        else:
            self._attr_device_info = dr.DeviceInfo(
                identifiers={(DOMAIN, node.key)},
                name=node.name,
            )

        if metric in SIGNAL_METRICS:
            self._attr_device_class = SensorDeviceClass.SIGNAL_STRENGTH
            self._attr_native_unit_of_measurement = SIGNAL_STRENGTH_DECIBELS_MILLIWATT
        else:
            self._attr_icon = ICONS[metric]
        if metric == "error_rate":
            self._attr_native_unit_of_measurement = PERCENTAGE
        if metric in SIGNAL_METRICS or metric in ("error_rate", "lqi"):
            self._attr_state_class = SensorStateClass.MEASUREMENT

    async def async_removed_from_registry(self) -> None:
        """Rediscover deleted sensors if their router returns, but keep renames intact."""
        self._known.discard((self._key, self._metric, self._peer))

    def _link(self, reading: Reading) -> Link | None:
        if self._peer:
            return reading.links.get(self._peer)
        if reading.node.role in ("router", "leader", "border_router"):
            return None
        return next(iter(reading.links.values()), None)

    @property
    def available(self) -> bool:
        """Withdraw obsolete links immediately without erasing registry customizations."""
        reading = self.coordinator.data.get(self._key)
        if not reading:
            return False
        if not super().available:
            return self._metric == "status"
        return (
            self._metric in ("status", "role")
            or self._metric in reading.summary
            or self._link(reading) is not None
        )

    @property
    def native_value(self) -> str | int | float | None:
        reading = self.coordinator.data.get(self._key)
        if not reading:
            return None
        if self._metric == "status":
            return reading.status if self.coordinator.last_update_success else "source_down"
        if self._metric == "role":
            return reading.node.role
        if self._metric in reading.summary:
            return reading.summary[self._metric]
        return getattr(self._link(reading), self._metric, None)

    @property
    def extra_state_attributes(self) -> dict | None:
        """Make the current rows discoverable without a second frontend API."""
        reading = self.coordinator.data.get(self._key)
        if not reading:
            return None
        if self._metric in SIGNAL_METRICS:
            attributes = {
                "thread_rssi": "signal",
                "thread_rssi_id": self._thread_rssi_id,
                "metric": self._metric,
            }
            if self._peer and (link := reading.links.get(self._peer)):
                attributes["peer"] = link.peer
                attributes["peer_id"] = node_id(self._peer)
            return attributes
        if self._metric == "quality" and self.coordinator.last_update_success:
            if link := self._link(reading):
                return {
                    "parent": link.parent,
                    "next_hop_for": list(link.next_hop_for),
                    "next_hop_ids": list(link.next_hop_ids),
                }
        if self._metric != "status":
            return None
        if not self.coordinator.last_update_success:
            return {
                "thread_rssi": "node",
                "thread_rssi_id": self._thread_rssi_id,
                "device": reading.node.name,
                "role": reading.node.role,
                "role_cached": True,
                "status": "source_down",
                "links": [],
            }
        return {
            "thread_rssi": "node",
            "thread_rssi_id": self._thread_rssi_id,
            "device": reading.node.name,
            "role": reading.node.role,
            "role_cached": reading.node.role_cached,
            "status": reading.status,
            **({"router_id": reading.router_id} if reading.router_id is not None else {}),
            "links": [
                link.attributes() | {"peer_id": node_id(link.key)}
                for link in reading.links.values()
            ],
            **reading.summary,
        }
