"""Exercise the installed integration in HA Core with synthetic Matter and OTBR hardware."""

import asyncio
import json
import logging
import time
from base64 import b64encode
from contextlib import asynccontextmanager
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import AsyncMock, patch

from aiohttp import ClientSession
from homeassistant import bootstrap, loader
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.components.matter.helpers import get_node_device_identifier
from homeassistant.components.thread import discovery
from homeassistant.config_entries import SOURCE_IGNORE, ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from matter_server.common.errors import MatterError
from zeroconf.asyncio import AsyncServiceInfo, AsyncZeroconf

DOMAIN = "thread_rssi"
ROOT = Path(__file__).resolve().parents[1]
APPLE_AGENT_ID = "0123456789abcdef0123456789abcdef"


@asynccontextmanager
async def thread_cache(hass, address):
    """Run HA's real MeshCoP decoder against an isolated cache."""
    zc = AsyncZeroconf(interfaces=[])
    try:
        service = AsyncServiceInfo(
            discovery.THREAD_TYPE,
            "Living Room._meshcop._udp.local.",
            server="tv.local.",
            addresses=[bytes([192, 0, 2, 1])],
            port=9988,
            properties={
                "id": bytes.fromhex(APPLE_AGENT_ID),
                "mn": "Apple TV",
                "vn": "Apple Inc.",
                "xa": bytes.fromhex(address),
                "xp": bytes.fromhex("fedcba9876543210"),
            },
        )
        zc.zeroconf.cache.async_add_records(
            [
                service.dns_pointer(),
                service.dns_service(),
                service.dns_text(),
                *service.dns_addresses(),
            ]
        )
        with (
            patch.object(hass.config, "components", hass.config.components | {"thread"}),
            patch(
                "homeassistant.components.zeroconf.async_get_async_zeroconf",
                autospec=True,
                return_value=zc,
            ),
        ):
            yield
    finally:
        await zc.async_close()


async def exercise(hass):
    router = bytes.fromhex("fedcba9876543210")
    device = SimpleNamespace(
        node_id=42,
        available=True,
        node_data=SimpleNamespace(
            attributes={
                "0/51/0": [{"7": 4, "4": b64encode(b"abcdefgh").decode()}],
                "0/53/1": 5,  # Cached role must lose to the live reading.
            }
        ),
    )
    neighbor = {"0": int.from_bytes(router, "big"), "5": 3, "6": -64, "8": 0, "13": False}
    read = AsyncMock(return_value={"0/53/1": 2, "0/53/7": [neighbor]})
    client = SimpleNamespace(
        get_nodes=lambda: [device],
        read_attribute=read,
        server_info=SimpleNamespace(compressed_fabric_id=1),
    )
    entries = hass.config_entries
    matter = ConfigEntry(
        domain="matter",
        title="Example",
        source=SOURCE_IGNORE,
        version=1,
        minor_version=1,
        data={},
        options={},
        unique_id=None,
        discovery_keys={},
        subentries_data=(),
    )
    await entries.async_add(matter)
    matter.runtime_data = SimpleNamespace(adapter=SimpleNamespace(matter_client=client))
    registry = dr.async_get(hass)
    record = registry.async_get_or_create(
        config_entry_id=matter.entry_id,
        identifiers={get_node_device_identifier(client.server_info, device.node_id)},
        name="Example model",
    )
    registry.async_update_device(record.id, name_by_user="Test shade")
    otbr = SimpleNamespace(
        entry_id="test-otbr",
        state=ConfigEntryState.LOADED,
        title="Example router",
        runtime_data=SimpleNamespace(get_extended_address=AsyncMock(return_value=router)),
    )
    loaded = entries.async_loaded_entries
    otbrs = [
        otbr,
        SimpleNamespace(
            entry_id="test-peer",
            state=ConfigEntryState.LOADED,
            title="Remote router",
            runtime_data=SimpleNamespace(
                get_extended_address=AsyncMock(return_value=bytes.fromhex("0000000000000003"))
            ),
        ),
    ]

    sources_by_domain = {"matter": [matter]}
    configured = entries.async_entries

    def configured_sources(domain=None, *args, **kwargs):
        if domain == "otbr":
            return otbrs
        return configured(domain, *args, **kwargs)

    def sources(domain):
        return sources_by_domain.get(domain, loaded(domain))

    def signal():
        return {
            s.entity_id: s.state
            for s in hass.states.async_all("sensor")
            if s.attributes.get("unit_of_measurement") == "dBm"
        }

    def readings(node_id, peer=None, peer_id=None):
        return {
            s.attributes["metric"]: s.state
            for s in hass.states.async_all("sensor")
            if s.attributes.get("thread_rssi") == "signal"
            and s.attributes["thread_rssi_id"] == node_id
            and s.attributes.get("peer") == peer
            and s.attributes.get("peer_id") == peer_id
        }

    absent = await entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert absent["reason"] == "matter_required", absent

    with (
        patch.object(entries, "async_loaded_entries", sources),
        patch.object(entries, "async_entries", configured_sources),
    ):
        flow = await entries.flow.async_init(DOMAIN, context={"source": "user"})
        assert flow["type"] == "form", flow
        result = await entries.flow.async_configure(flow["flow_id"], {"interval": 10})
        assert result["type"] == "create_entry", result
        await hass.async_block_till_done()
        entry = result["result"]
        assert entry.state is ConfigEntryState.LOADED, entry

        def router_states():
            return [
                s
                for s in hass.states.async_all("sensor")
                if s.attributes.get("role") == "border_router" and s.state != "unavailable"
            ]

        (node,) = [
            s
            for s in hass.states.async_all("sensor")
            if s.attributes.get("thread_rssi") == "node" and s.attributes["role"] == "sleepy"
        ]
        assert node.attributes["device"] == "Test shade"
        node_id = node.attributes["thread_rssi_id"]
        assert len(bytes.fromhex(node_id)) == 16
        assert readings(node_id) == {"rssi": "-64", "reverse_rssi": "unknown"}
        sensors = er.async_entries_for_device(er.async_get(hass), record.id)
        states = {hass.states.get(sensor.entity_id).state for sensor in sensors}
        assert {"-64", "3", "0", "good", "ok", "sleepy", "Example router"} <= states, states
        (link,) = node.attributes["links"]
        assert link["peer"] == "Example router" and link["peer_role"] == "border_router"
        assert link["rssi"] == -64 and link["reverse_rssi"] is None
        assert link["lqi"] == 3 and link["error_rate"] == 0
        signals = signal()
        assert "-64" in signals.values(), signals
        read.assert_awaited_with(42, ["0/53/1", "0/53/7", "0/53/8"])
        # Optional route diagnostics cannot hide otherwise available radio data.
        for failure in ({}, TimeoutError()):
            read.side_effect = [failure, read.return_value]
            await entry.runtime_data.async_refresh()
            read.assert_awaited_with(42, ["0/53/1", "0/53/7"])
            read.side_effect = None
            assert signal() == signals
        otbr.state = ConfigEntryState.SETUP_RETRY
        await entry.runtime_data.async_refresh()
        assert hass.states.get(node.entity_id).attributes["links"][0]["peer"] == "Example router"
        otbr.state = ConfigEntryState.LOADED
        duplicate = await entries.flow.async_init(DOMAIN, context={"source": "user"})
        assert duplicate["reason"] == "already_configured", duplicate

        (module,) = [url for url in hass.data[DATA_EXTRA_MODULE_URL].urls if "thread" in url]
        async with (
            ClientSession() as session,
            session.get(f"http://127.0.0.1:{hass.config.api.port}{module}") as response,
        ):
            assert response.status == 200 and "thread-rssi-card" in await response.text()

        # A local OTBR observation supplies the reverse value. Expiry withdraws it.
        path = Path(hass.config.path("thread_rssi_otbr.json"))
        snapshot = {
            "ext": router.hex(),
            "router_id": 0,
            "timestamp": int(time.time()),
            "neighbors": [
                {"ext": b"abcdefgh".hex(), "router": False, "avg": -82, "lqi": 2, "trel": False},
                {"ext": "0000000000000003", "router": True, "avg": None, "lqi": None, "trel": True},
            ],
        }
        path.write_text(json.dumps(snapshot))
        path.chmod(0o600)
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        assert "-82" in signal().values()
        assert hass.states.get(node.entity_id).attributes["links"][0]["quality"] == "fair"
        quality = next(
            hass.states.get(sensor.entity_id)
            for sensor in sensors
            if hass.states.get(sensor.entity_id).state == "fair"
        )
        assert quality.attributes["parent"] and not quality.attributes["next_hop_for"]
        hub = next(
            s
            for s in hass.states.async_all("sensor")
            if s.attributes.get("device") == "Example router"
        )
        assert hub.attributes["radio_neighbors"] == 1 and hub.attributes["trel_count"] == 1
        assert hub.attributes["router_id"] == 0
        assert hub.attributes["weakest_rssi"] == -82
        assert hub.attributes["weakest_peer_id"] == node_id
        hub_id = hub.attributes["thread_rssi_id"]
        assert hub_id != node_id
        assert link["peer_id"] == hub_id
        assert readings(hub_id) == {"weakest_rssi": "-82"}
        assert readings(node_id) == {"rssi": "-64", "reverse_rssi": "-82"}
        # A second entry for the same radio must not take over a registered device.
        duplicate_router = SimpleNamespace(
            entry_id="another-entry",
            title="Another name",
            state=ConfigEntryState.LOADED,
            runtime_data=SimpleNamespace(get_extended_address=AsyncMock(return_value=router)),
        )
        otbrs.insert(0, duplicate_router)
        otbr.state = ConfigEntryState.SETUP_RETRY
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        assert len(router_states()) == 2
        assert not registry.async_get_device_by_identifier(
            (DOMAIN, "otbr_another-entry"), entry.entry_id
        )
        assert hass.states.get(hub.entity_id).state == "ok"
        merged = hass.states.get(node.entity_id).attributes["links"][0]
        assert merged["parent"] and merged["peer_id"] == hub_id and merged["reverse_rssi"] == -82
        otbr.state = ConfigEntryState.LOADED
        otbrs.append(otbrs.pop(0))

        # A Thread interface doesn't guarantee the Thread diagnostics cluster.
        attrs = device.node_data.attributes
        del attrs["0/53/1"]
        attrs["0/29/1"] = [29, 49, 51]
        read.reset_mock()
        await entry.runtime_data.async_refresh()
        read.assert_not_awaited()
        valve = hass.states.get(node.entity_id)
        assert valve.state == "unsupported" and valve.attributes["role"] == "unknown"
        assert valve.attributes["links"][0]["parent"]
        assert readings(node_id) == {"rssi": "unknown", "reverse_rssi": "-82"}
        device.available = False
        await entry.runtime_data.async_refresh()
        assert hass.states.get(node.entity_id).state == "offline"
        device.available = True
        attrs["0/29/1"].append(53)
        # Keep the live role when a combined read omits the table. Try the table alone.
        read.side_effect = [{"0/53/1": 2}, {"0/53/7": [neighbor]}]
        await entry.runtime_data.async_refresh()
        read.assert_awaited_with(42, "0/53/7")
        restored = hass.states.get(node.entity_id)
        assert restored.state == "ok" and not restored.attributes["role_cached"]
        assert restored.attributes["role"] == "sleepy"
        assert readings(node_id) == {"rssi": "-64", "reverse_rssi": "-82"}
        read.side_effect = [{"0/53/1": 2, "0/53/7": []}]
        await entry.runtime_data.async_refresh()
        assert hass.states.get(node.entity_id).state == "partial"
        # A combined read can fail because just one attribute is unsupported.
        missing_attribute = MatterError()
        missing_attribute.status = 0x86
        attrs["0/53/1"] = 0
        read.side_effect = [missing_attribute, {"0/53/7": [neighbor]}]
        await entry.runtime_data.async_refresh()
        read.assert_awaited_with(42, "0/53/7")
        restored = hass.states.get(node.entity_id)
        assert restored.state == "ok" and not restored.attributes["role_cached"]
        assert readings(node_id) == {"rssi": "-64", "reverse_rssi": "-82"}
        missing_cluster = MatterError()
        missing_cluster.status = 0xC3
        for responses in ([missing_cluster], [missing_attribute, missing_attribute]):
            read.side_effect = responses
            await entry.runtime_data.async_refresh()
            assert hass.states.get(node.entity_id).state == "unsupported"
            assert readings(node_id) == {"rssi": "unknown", "reverse_rssi": "-82"}
        logger = "custom_components.thread_rssi.coordinator"
        rejected = MatterError("private network address")
        rejected.status = 126
        for responses, reason in (
            ([{"0/53/1": 2}, {}], "missing neighbor table"),
            ([{"0/53/1": 2, "0/53/7": [{}]}] * 2, "invalid neighbor rows"),
            ([OSError("private network address")], "OSError"),
            ([MatterError()], "MatterError"),
            ([rejected], "MatterError, status 126"),
        ):
            read.side_effect = responses
            with TestCase().assertLogs(logger, logging.DEBUG) as logs:
                await entry.runtime_data.async_refresh()
            message = " ".join(logs.output)
            assert "node 42" in message and reason in message
            assert "private network address" not in message and "Test shade" not in message
            failed = hass.states.get(node.entity_id)
            assert failed.state == "error" and failed.attributes["links"][0]["parent"]
            if len(responses) == 2:
                assert (
                    failed.attributes["role"] == "sleepy" and not failed.attributes["role_cached"]
                )
            assert readings(node_id) == {"rssi": "unknown", "reverse_rssi": "-82"}
        read.side_effect = None
        del attrs["0/29/1"]
        attrs["0/53/1"] = 5

        # A stronger neighbor must not displace a uniquely confirmed parent.
        read.return_value["0/53/7"].append(neighbor | {"0": 3, "6": -38})
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        links = hass.states.get(node.entity_id).attributes["links"]
        assert [link["parent"] for link in links] == [True, False]
        assert links[0]["peer_id"] == hub_id
        assert hass.states.get(quality.entity_id).attributes["parent"]
        assert readings(node_id) == {"rssi": "-64", "reverse_rssi": "-82"}
        peer_signals = signal().keys() - signals.keys()
        assert len(peer_signals) == 4
        read.return_value["0/53/7"].pop()

        device.node_data.attributes["0/53/1"] = 2
        read.side_effect = TimeoutError
        await entry.runtime_data.async_refresh()
        assert hass.states.get(hub.entity_id).attributes["weakest_rssi"] == -82
        missed = hass.states.get(node.entity_id)
        assert missed.state == "timeout"
        assert missed.attributes["links"][0]["rssi"] is None
        assert missed.attributes["links"][0]["reverse_rssi"] == -82
        assert missed.attributes["links"][0]["parent"]
        read.assert_awaited_with(42, ["0/53/1", "0/53/7"])
        read.side_effect = None

        child = snapshot["neighbors"].pop(0)
        snapshot["remotes"] = [
            {
                "ext": "0000000000000003",
                "partial": True,
                "neighbors": [
                    child | {"avg": -71, "lqi": None, "error_rate": 4.29},
                    snapshot["neighbors"][0] | {"ext": router.hex()},
                    child | {"ext": "0000000000000004", "router": True},
                ],
            }
        ]
        neighbor["0"] = 3
        path.write_text(json.dumps(snapshot))
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        remote = next(
            s
            for s in hass.states.async_all("sensor")
            if s.attributes.get("device") == "Remote router"
        )
        assert remote.state == "partial" and remote.attributes["weakest_rssi"] == -71
        assert len(remote.attributes["links"]) == 1
        assert remote.attributes["links"][0]["quality"] == "trel"
        assert remote.attributes["links"][0]["peer_id"] == hub_id
        assert (
            hass.states.get(node.entity_id).attributes["links"][0]["peer_id"]
            == remote.attributes["thread_rssi_id"]
        )
        assert hass.states.get(node.entity_id).attributes["links"][0]["reverse_rssi"] == -71
        assert hass.states.get(hub.entity_id).attributes["radio_neighbors"] == 0
        assert hass.states.get(hub.entity_id).attributes["weakest_rssi"] is None
        snapshot["timestamp"] -= 300
        path.write_text(json.dumps(snapshot))
        await entry.runtime_data.async_refresh()
        assert "-82" not in signal().values()
        assert hass.states.get(hub.entity_id).state == "stale"
        assert "router_id" not in hass.states.get(hub.entity_id).attributes
        assert hass.states.get(remote.entity_id).state == "stale"
        assert "-71" not in signal().values()
        assert not hass.states.get(quality.entity_id).attributes["parent"]
        path.unlink()

        # Parent changes must keep the original device's sensor IDs.
        neighbor["0"] = 19
        neighbor["6"] = -73
        await entry.runtime_data.async_refresh()
        assert all(
            signal()[key] == "-73"
            for key in signals
            if "test_shade" in key and signals[key] == "-64"
        )
        neighbor["0"] = int.from_bytes(router, "big")
        neighbor["6"] = -64

        sources_by_domain["matter"] = []
        await entry.runtime_data.async_refresh()
        missing = hass.states.get(node.entity_id)
        assert missing.state == "source_down" and not missing.attributes["links"]
        assert missing.attributes["thread_rssi_id"] == node_id
        assert not readings(node_id)
        assert all(value == "unavailable" for value in signal().values())
        sources_by_domain["matter"] = [matter]
        read.side_effect = TimeoutError
        await entry.runtime_data.async_refresh()
        missing = hass.states.get(node.entity_id)
        assert missing.attributes["status"] == "timeout" and not missing.attributes["links"]
        assert "-64" not in signal().values()

        read.side_effect = None
        options = await entries.options.async_init(entry.entry_id)
        changed = await entries.options.async_configure(options["flow_id"], {"interval": 15})
        assert changed["type"] == "create_entry", changed
        await hass.async_block_till_done()
        assert entry.state is ConfigEntryState.LOADED
        assert entry.runtime_data.update_interval.total_seconds() == 15 * 60
        # Registry entries for retired links remain unavailable after a reload.
        expected_signals = signals | dict.fromkeys(peer_signals, "unavailable")
        assert signal() == expected_signals, (signal(), expected_signals)
        assert hass.states.get(node.entity_id).attributes["status"] == "ok"
        assert hass.states.get(node.entity_id).attributes["thread_rssi_id"] == node_id

        # A router's measurements follow the current peer label, independent of entity IDs.
        read.return_value["0/53/1"] = 5
        read.return_value["0/53/8"] = [
            {"0": neighbor["0"], "1": 62 << 10, "2": 62, "8": True, "9": True}
        ]
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        expected = {"rssi": "-64", "reverse_rssi": "unknown"}
        assert readings(node_id, "Example router", hub_id) == expected
        assert hass.states.get(hub.entity_id).attributes["router_id"] == 62
        sources_by_domain["matter"] = []
        await entry.runtime_data.async_refresh()
        assert "router_id" not in hass.states.get(hub.entity_id).attributes
        sources_by_domain["matter"] = [matter]
        del read.return_value["0/53/8"]
        registry.async_update_device(record.id, name_by_user="Renamed device")
        otbr.title = "Renamed router"
        await entry.runtime_data.async_refresh()
        renamed = hass.states.get(node.entity_id)
        assert renamed.attributes["device"] == "Renamed device"
        assert renamed.attributes["thread_rssi_id"] == node_id
        assert renamed.attributes["links"][0]["peer_id"] == hub_id
        assert hass.states.get(hub.entity_id).attributes["thread_rssi_id"] == hub_id
        assert "router_id" not in hass.states.get(hub.entity_id).attributes
        assert not readings(node_id, "Example router", hub_id)
        assert readings(node_id, "Renamed router", hub_id) == expected

        # Only the dormant duplicate can be removed from an upgraded installation.
        from custom_components.thread_rssi import async_remove_config_entry_device

        active = registry.async_get_device_by_identifier((DOMAIN, "otbr_test-otbr"), entry.entry_id)
        dormant = registry.async_get_or_create(
            identifiers={(DOMAIN, "otbr_another-entry")},
            config_entry_id=entry.entry_id,
        )
        # Simulate upgrading from two registered devices. The previous last match
        # owns the per-peer entities, even if the other key sorts first.
        otbrs.insert(0, otbrs.pop())
        entries.async_update_entry(entry, data={})
        assert await entries.async_reload(entry.entry_id)
        await hass.async_block_till_done()
        assert readings(node_id, "Renamed router", hub_id) == expected
        otbrs.append(otbrs.pop(0))
        await entry.runtime_data.async_refresh()
        assert readings(node_id, "Renamed router", hub_id) == expected
        registry.async_update_device(dormant.id, disabled_by=dr.DeviceEntryDisabler.USER)
        entries.async_update_entry(entry, data={})
        assert await entries.async_reload(entry.entry_id)
        await hass.async_block_till_done()
        assert readings(node_id, "Renamed router", hub_id) == expected
        assert not await async_remove_config_entry_device(hass, entry, active)
        assert await async_remove_config_entry_device(hass, entry, dormant)
        assert not await async_remove_config_entry_device(hass, entry, record)
        registry.async_remove_device(dormant.id)
        registry.async_update_device(active.id, name_by_user="Kitchen")
        await entry.runtime_data.async_refresh()
        assert readings(node_id, "Kitchen", hub_id) == expected

        # A pending entry that later resolves to this radio never owned its links.
        otbrs.pop()
        entries.async_update_entry(entry, data={})
        late = SimpleNamespace(
            entry_id="late",
            unique_id=None,
            title="Late",
            state=ConfigEntryState.SETUP_RETRY,
            runtime_data=otbr.runtime_data,
        )
        otbrs.append(late)
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        late.state = ConfigEntryState.LOADED
        await entry.runtime_data.async_refresh()
        assert readings(node_id, "Kitchen", hub_id) == expected
        assert entry.data == {"otbr_owners": ["otbr_test-otbr"]}
        assert await entries.async_reload(entry.entry_id)
        await hass.async_block_till_done()
        assert readings(node_id, "Kitchen", hub_id) == expected
        replacement = bytes.fromhex("000000000000002a")
        otbr.runtime_data.get_extended_address.return_value = replacement
        neighbor["0"] = int.from_bytes(replacement, "big")
        await entry.runtime_data.async_refresh()
        assert readings(node_id, "Kitchen", hub_id) == expected
        otbr.runtime_data.get_extended_address.return_value = router
        neighbor["0"] = int.from_bytes(router, "big")
        otbrs.pop()

        # Renaming a sensor must not make the next poll try to add a duplicate.
        with TestCase().assertNoLogs("homeassistant.helpers.entity_platform", logging.ERROR):
            er.async_get(hass).async_update_entity(
                hub.entity_id, new_entity_id="sensor.kitchen_hub"
            )
            await hass.async_block_till_done()
            for _ in range(2):
                await entry.runtime_data.async_refresh()
                await hass.async_block_till_done()
                assert hass.states.get("sensor.kitchen_hub").attributes["thread_rssi_id"] == hub_id

        # Observe a peer before the Thread cache identifies it. Its history stays put.
        neighbor["0"] = 19
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        unknown = hass.states.get(node.entity_id).attributes["links"][0]
        assert unknown["peer_role"] == "unknown"
        address = "0000000000000013"
        async with thread_cache(hass, address):
            # An advertisement alone must never introduce a new device.
            neighbor["0"] = int.from_bytes(router, "big")
            await entry.runtime_data.async_refresh()
            assert address not in entry.runtime_data.data
            neighbor["0"] = 19
            neighbor["13"] = True
            await entry.runtime_data.async_refresh()
            assert address not in entry.runtime_data.data
            neighbor["13"] = False
            apple = SimpleNamespace(
                extended_address=address,
                model_name=None,
                vendor_name=None,
                border_agent_id=None,
                unconfigured=False,
            )
            with patch.object(discovery, "async_read_zeroconf_cache", return_value=[apple, apple]):
                await entry.runtime_data.async_refresh()
                assert len(router_states()) == 2
            pending = SimpleNamespace(
                entry_id="pending",
                title="Pending",
                state=ConfigEntryState.SETUP_RETRY,
                unique_id=None,
            )
            otbrs.append(pending)
            await entry.runtime_data.async_refresh()
            await hass.async_block_till_done()
            assert not registry.async_get_device_by_identifier((DOMAIN, address), entry.entry_id)
            otbrs.pop()
            await entry.runtime_data.async_refresh()
            await hass.async_block_till_done()
            assert len(router_states()) == 3
            tv = next(s for s in router_states() if s.attributes["device"] == "Apple TV")
            assert tv.attributes["radio_neighbors"] == 1 and tv.attributes["weakest_rssi"] == -64
            assert tv.attributes["thread_rssi_id"] == unknown["peer_id"]
            assert readings(node_id, "Apple TV", unknown["peer_id"]) == expected
            tv_device = registry.async_get_device_by_identifier((DOMAIN, address), entry.entry_id)
            assert tv_device and not await async_remove_config_entry_device(hass, entry, tv_device)

            # The advertisement persists while the only observer changes peers or times out.
            neighbor["0"] = int.from_bytes(router, "big")
            await entry.runtime_data.async_refresh()
            quiet = hass.states.get(tv.entity_id)
            assert quiet.state == "unmeasured" and quiet.attributes["radio_neighbors"] == 0
            assert quiet.attributes["weakest_rssi"] is None and not quiet.attributes["links"]
            assert not readings(node_id, "Apple TV", unknown["peer_id"])
            otbrs.append(pending)
            await entry.runtime_data.async_refresh()
            assert hass.states.get(tv.entity_id).state == "unmeasured"
            pending.unique_id = APPLE_AGENT_ID
            await entry.runtime_data.async_refresh()
            assert address not in entry.runtime_data.data
            otbrs.pop()

            read.side_effect = TimeoutError
            assert await entries.async_reload(entry.entry_id)
            await hass.async_block_till_done()
            assert hass.states.get(node.entity_id).state == "timeout"
            assert hass.states.get(tv.entity_id).state == "unmeasured"
            assert hass.states.get(tv.entity_id).attributes["thread_rssi_id"] == unknown["peer_id"]
            read.side_effect = None

            # A known radio can lose its model name, but still needs a unique advertisement.
            with patch.object(discovery, "async_read_zeroconf_cache", return_value=[apple]):
                await entry.runtime_data.async_refresh()
                assert hass.states.get(tv.entity_id).attributes["device"] == "Apple TV"
            inactive = SimpleNamespace(extended_address=address, unconfigured=True)
            for records in ([], [apple, apple], [inactive]):
                with patch.object(discovery, "async_read_zeroconf_cache", return_value=records):
                    await entry.runtime_data.async_refresh()
                    assert hass.states.get(tv.entity_id).state == "unavailable"

            # A configured router takes precedence when its radio address is known.
            otbr.runtime_data.get_extended_address.return_value = bytes.fromhex(address)
            await entry.runtime_data.async_refresh()
            assert len(router_states()) == 2 and address not in entry.runtime_data.data
            otbr.runtime_data.get_extended_address.return_value = router

            # A child report can supply a current reading for an already identified router.
            neighbor["0"] = 19
            neighbor["13"] = True
            await entry.runtime_data.async_refresh()
            child_report = hass.states.get(tv.entity_id)
            assert child_report.state == "unmeasured" and not child_report.attributes["links"]
            assert child_report.attributes["radio_neighbors"] == 1
            assert child_report.attributes["weakest_rssi"] == -64
            neighbor["13"] = False
            await entry.runtime_data.async_refresh()
            assert hass.states.get(tv.entity_id).attributes["weakest_rssi"] == -64
            assert readings(node_id, "Apple TV", unknown["peer_id"]) == expected

            with patch.object(discovery, "async_read_zeroconf_cache", side_effect=OSError()):
                await entry.runtime_data.async_refresh()
            assert entry.runtime_data.last_update_success and len(router_states()) == 2
            assert hass.states.get(node.entity_id).attributes["links"][0]["peer_role"] == "unknown"
            assert await async_remove_config_entry_device(hass, entry, tv_device)
            registry.async_remove_device(tv_device.id)
            await hass.async_block_till_done()
            await entry.runtime_data.async_refresh()
            await hass.async_block_till_done()
            assert len(router_states()) == 3 and hass.states.get(tv.entity_id).state == "unmeasured"

        # Matching titles or unreadable addresses are not evidence of duplicate radios.
        otbrs[:] = [
            SimpleNamespace(
                entry_id=key, title="Hub", state=ConfigEntryState.SETUP_RETRY, unique_id=None
            )
            for key in ("first", "second")
        ]
        await entry.runtime_data.async_refresh()
        await hass.async_block_till_done()
        labels = {s.entity_id: s.attributes["device"] for s in router_states()}
        assert len(set(labels.values())) == 2 and all(
            label.startswith("Hub · ") for label in labels.values()
        )
        assert all(s.state == "error" for s in router_states())
        otbrs.pop(0)
        await entry.runtime_data.async_refresh()
        (remaining,) = router_states()
        assert remaining.attributes["device"] == labels[remaining.entity_id]
        assert await entries.async_unload(entry.entry_id)
        assert entry.state is ConfigEntryState.NOT_LOADED
        assert module not in hass.data[DATA_EXTRA_MODULE_URL].urls


async def main():
    with TemporaryDirectory() as config:
        copytree(ROOT / "custom_components" / DOMAIN, Path(config) / "custom_components" / DOMAIN)
        hass = HomeAssistant(config)
        loader.async_setup(hass)
        hass.config.skip_pip = True
        try:
            assert await bootstrap.async_from_config_dict({"frontend": {}}, hass)
            await hass.async_start()
            await exercise(hass)
        finally:
            await hass.async_stop(force=True)
    print("Home Assistant smoke test passed")


if __name__ == "__main__":
    asyncio.run(main())
