"""Live Thread radio diagnostics for Home Assistant."""

import re
from pathlib import Path

from homeassistant.components import frontend
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import DOMAIN
from .coordinator import ThreadCoordinator

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = (Platform.SENSOR,)
CARD_PATH = "/thread_rssi/thread-rssi-card.js"


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Expose just the card, once per Home Assistant process."""
    source = Path(__file__).with_name("thread-rssi-card.js")
    await hass.http.async_register_static_paths([StaticPathConfig(CARD_PATH, str(source), True)])
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry[ThreadCoordinator]) -> None:
    """Start polling and load the bundled dashboard card."""
    coordinator = ThreadCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    version = (await async_get_integration(hass, DOMAIN)).version
    url = f"{CARD_PATH}?v={version}"
    frontend.add_extra_js_url(hass, url)
    entry.async_on_unload(lambda: frontend.remove_extra_js_url(hass, url))


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry[ThreadCoordinator]) -> bool:
    """Release the sensors and their coordinator listeners."""
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_remove_config_entry_device(
    hass: HomeAssistant,
    config_entry: ConfigEntry[ThreadCoordinator],
    device_entry: dr.AnyDeviceEntry,
) -> bool:
    """Allow manual removal of retired router devices without pruning user history."""
    if config_entry.state is not ConfigEntryState.LOADED:
        return False
    coordinator = config_entry.runtime_data
    if not coordinator.last_update_success or len(device_entry.identifiers) != 1:
        return False
    domain, key = next(iter(device_entry.identifiers))
    is_router = key.startswith("otbr_") or re.fullmatch("[0-9a-f]{16}", key) is not None
    return domain == DOMAIN and is_router and key not in coordinator.data
