"""Configure Thread RSSI with the existing Matter integration."""

import probatio
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import DEFAULT_INTERVAL, DOMAIN, INTERVAL


def _schema(interval: int) -> probatio.Schema:
    return probatio.Schema(
        {
            probatio.Required(INTERVAL, default=interval): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=5,
                    max=60,
                    step=1,
                    mode=selector.NumberSelectorMode.BOX,
                    unit_of_measurement="min",
                )
            )
        }
    )


class ThreadRSSIConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Use one monitor for Home Assistant's Matter fabric."""

    async def async_step_user(self, user_input=None):
        """Check prerequisites and configure the polling interval."""
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")
        if not self.hass.config_entries.async_loaded_entries("matter"):
            return self.async_abort(reason="matter_required")
        if user_input is None:
            return self.async_show_form(step_id="user", data_schema=_schema(DEFAULT_INTERVAL))
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        return self.async_create_entry(title="Thread RSSI", data={}, options=user_input)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        """Allow polling changes after setup."""
        return ThreadRSSIOptionsFlow()


class ThreadRSSIOptionsFlow(config_entries.OptionsFlowWithReload):
    """Reload the coordinator with the new interval."""

    async def async_step_init(self, user_input=None):
        """Set the number of minutes between reads."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id="init",
            data_schema=_schema(self.config_entry.options.get(INTERVAL, DEFAULT_INTERVAL)),
        )
