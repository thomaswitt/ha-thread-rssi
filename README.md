# Thread RSSI for Home Assistant

Which router is a sensor using? Can that router hear the sensor as well as the sensor hears it? Thread RSSI reads live Matter neighbor tables and turns each side of a link into a Home Assistant sensor. The included dashboard card shows the whole network, one device, or just the border routers.

![A sample network with radio links, a LAN link, an offline device and a timed-out sensor](https://raw.githubusercontent.com/thomaswitt/ha-thread-rssi/main/examples/dashboard.png)

*Example with fictional devices. The card switches to stacked readings on small screens and follows the Home Assistant theme and language (English or German).*

## Install

You need Home Assistant 2026.11 or later and the built-in [Matter integration](https://www.home-assistant.io/integrations/matter/) with Matter-over-Thread devices. Add your [OpenThread Border Routers](https://www.home-assistant.io/integrations/otbr/) to Home Assistant for named, configured routers. The card can also identify observed neighbors from Home Assistant's Thread discovery cache.

<!-- HACS: disable -->
[![Open the repository in the Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=thomaswitt&repository=ha-thread-rssi&category=integration)

In **Settings → Marketplace**, use **Add from link** with `https://github.com/thomaswitt/ha-thread-rssi`. Select **Integration** if prompted and install. Adding by link requires a GitHub connection in the Marketplace. Follow any restart prompt.

<!-- HACS: enable -->
[![Start setup](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=thread_rssi)

1. In **Settings → Devices & services → Add integration**, select **Thread RSSI**.
2. Choose a polling interval. The default is 10 minutes, adjustable from 5 to 60 minutes. Frequent live reads can shorten battery life.
3. Reload the browser, then add **Thread RSSI** to a dashboard. The integration loads the card automatically. No separate card download, resource entry, or token is needed.

**No border routers found?** If your OTBR runs in a separate container or VM, add the [OpenThread Border Router integration](https://www.home-assistant.io/integrations/otbr/) in Home Assistant. Use the OTBR REST API URL that Home Assistant can reach from its own network. Check the card after the next poll. The optional exporter is only needed for additional measurements.

## Dashboard

Paste the [example dashboard](examples/dashboard.yaml) into the raw configuration editor of a **new** dashboard. It discovers your sensors automatically. For a single card, use the manual card editor.

Upgrading the integration leaves your saved dashboards intact. The example has four views. To add [Mesh](#explore-the-mesh) to an existing dashboard, copy the last view and keep your own aliases and device types.

```yaml
type: custom:thread-rssi-card
title: Thread network
filter: all
language: en
```

The **Devices** view groups neighbors by device. Each device name aligns with its first neighbor. Hover over a neighbor to check its role. Screen readers announce it with the name. The signal legend sits above the table.

The **Issues** button counts devices with at least one issue in the current search. Select it to see only the affected rows. Select it again to return to the same search and sort order. The card stays within the configured `filter`. A fixed `issues` table needs no toggle.

**Type** groups devices in the same order as the **Readings** picker. Border routers come first, followed by repeaters, blinds, smoke detectors and other devices. Each group counts devices once. Within a room, blinds named Left, Center and Right follow their physical order.

**Name**, **Weakest first** and **Most errors** keep border routers first and repeaters second. The selected sort applies within those two groups and across all remaining devices. Diagnostic sorts rank each device by its worst matching link. Type and Name list radio neighbors alphabetically, then LAN links.

The card recognizes border routers by Thread role. It can identify blinds and smoke detectors through cover and smoke entities on the same Home Assistant device. A Thread router may be a plug or a light. To mark dedicated repeaters and override inferred types, add the same optional mapping to your Devices, Readings and Mesh cards. Use the Thread status entity ID or original device name before aliases. Unrecognized devices appear under **Other devices**.

```yaml
device_types:
  sensor.hall_thread_status: repeater
  "Window shades": blind
  "Kitchen alarm": smoke_detector
  "Desk lamp": other
```

The card keeps your Home Assistant device names in every language. All four views show the assigned room next to the name. An area set on the status entity takes priority over the device area. Devices without an area keep their existing label. To override the interface language, set `language` to `en` or `de`. An optional `aliases` mapping replaces exact names on this card only. Mesh details also show the original name. The card uses rooms to distinguish devices with the same name and keeps a number when the room alone is insufficient. A route hint with insufficient information to distinguish them is marked **ambiguous**.

| `filter` | What you see |
| --- | --- |
| `all` | Searchable table, sortable by type, name, weakest signal or error rate |
| `coordinators` | Only border routers, with their observed neighbor counts and weakest measured link |
| `border_routers` | All links with a border router on either end |
| `issues` | Weak or marginal links, failed or skipped reads, stale data and offline devices |
| `routers` | Routers and leaders |
| `sleepy` | Sleepy end devices |

### Compare border routers

Thread RSSI shows one active device per known OTBR radio address. Separate routers with the same default name get a short, stable suffix. Rename a router's Thread RSSI device in Home Assistant to use your own label on the next poll. When upgrading, an old duplicate can remain in the device registry with unavailable sensors. After a successful refresh, you can remove the inactive **Thread RSSI** device from its device page. Keep the active device and its history.

Other border routers, such as an Apple TV, first appear when a neighbor report matches exactly one configured Thread advertisement in Home Assistant's cache by extended address. The advertised model or vendor supplies the name. Once identified, the router stays visible while that unique advertisement remains, even if no neighbor reports it during a poll. The card then shows **No reports** and clears the previous signal readings.

If the advertisement disappears or becomes ambiguous, the router's status sensor becomes unavailable and any observed peer appears as **Unknown neighbour**. To label a known peer on one card, use its exact `peer` value from the Thread status sensor's `links` in `aliases`. Keep addresses private. When discovery replaces an address with a name, update any alias that used the old address.

The **Border routers** view groups each router's confirmed children, other radio neighbors and LAN links. Each group shows the router's status and weakest measured link. **At router** shows how well the router hears its neighbor. **At neighbour** shows how well the neighbor hears the router. Hover over either number to see the sender and receiver. A neighbor can report a link even when the router has no local reading. Radio neighbors are not necessarily children.

```yaml
type: custom:thread-rssi-card
mode: border_routers
```

Use this mode without `filter` or `entity`. To keep a compact router summary, use `filter: coordinators` instead.

### Choose a device

The **Readings** view discovers all Thread devices, including border routers and offline devices. Choose a device and then a neighbour. When you switch devices, the card keeps the same neighbour if it is available. Otherwise it selects the first available neighbour. The two signal values, LQI, frame error rate and 24-hour Home Assistant history graph follow the selected link. Click either RSSI value to open its sensor. The selection stays local to the card, so two people can inspect different devices at the same time.

```yaml
type: custom:thread-rssi-card
mode: readings
```

Use this mode without `entity` or `filter`. Existing `language` and `aliases` settings still work. With a fixed dashboard from an earlier release, replace the example cards on the Readings tab with the card above.

The graph uses the built-in [history graph](https://www.home-assistant.io/dashboards/history-graph/). End-device history follows the device when it changes parents. Routers have separate histories for each peer. If only the neighbour reports a link, its LQI and errors are labelled accordingly. Offline devices and LAN links have no current radio graph.

### Explore the mesh

```yaml
type: custom:thread-rssi-card
mode: mesh
```

Use a full-width card without `entity` or `filter`. Mesh uses the same local sensor reports as Devices. Each pair gets one line even when both devices report the link, so its counts can differ from the table. Distance on screen has no physical meaning.

- **Radio.** Hover over a line, a connected child or a neighbor in the details panel to see both readings. Each arrow points from sender to receiver. The dot matches the color at the receiving end of the line. A green line at the shade and red at the router means the shade hears the router well but the router hears the shade poorly. Gray dashes mean a reading is missing. A blue double line connects routers over your local network.
- **Parents.** A hollow marker means the device reported a single neighbor and its parent is unconfirmed. A router may still hear a child that timed out. An unassigned device can retain its place after losing its link. Select it to see any remaining neighbors.
- **Details.** Select a device, then a neighbor, or select a line directly. LQI and errors belong to the device on that row. **Switch endpoint** changes perspective. A likely first hop is an estimate from the selected device. **View signal history** opens the built-in 24-hour chart on demand where signal sensors exist. Press Escape to close details.
- **Open device.** Administrators can open the linked Home Assistant device, even when it is offline. If you lack access or the status sensor has no device, use **Open status sensor**. A neighbor known only from another device's report may have neither action.
- **Issues** dims healthy links. Weak signals and conflicting measurements count at both ends. A missed or incomplete poll counts only against the device that failed to respond fully.
- **Small screens.** Tap the child count to expand a group. In dense layouts, select a router to focus its arcs. All reported links remain available in the neighbor list.

### Pin a sensor

Use `entity` with a **Thread status** sensor for one device or with an individual measurement for a single large value. Tap a row to open the corresponding sensor. For example, replace these example IDs with the ones from your device page.

```yaml
type: custom:thread-rssi-card
entity: sensor.test_shade_thread_status
```

```yaml
type: custom:thread-rssi-card
title: Window shades
entity: sensor.test_shade_thread_rssi_at_device
```

Native cards, history and automations can use the same sensors.

```yaml
type: history-graph
hours_to_show: 24
entities:
  - entity: sensor.test_shade_thread_rssi_at_device
    name: At the shade
  - entity: sensor.test_shade_thread_rssi_at_neighbor
    name: At the parent
```

## Read the numbers

- **RSSI** is measured at the receiver in dBm. In the Devices table, **At device** shows how well the device hears its neighbor. **At neighbour** shows how well the neighbor hears the device. A dash means that direction was not measured. The integration uses average RSSI, falling back to last RSSI when needed.
- **Signal colors** apply to each reading separately in Devices and Border routers. Green starts at −75 dBm, amber covers −76 through −85 dBm, and red is below −85 dBm. A gray dash marks a missing reading.
- **Signal bars** show the weaker of the available readings. For example, −58 dBm is green and −79 dBm is amber, so the bars are amber. If only one reading is available, the bars reflect that direction alone.
- **LQI** is the device's inbound link quality (0–3). **Errors** is the frame error percentage reported by the device. Missing readings stay unknown. Zero is a valid measurement.
- **TREL** carries traffic over the LAN. Its frames can distort OpenThread's RSSI averages. Known TREL links show LAN with radio measurements suppressed.
- **Observed neighbors** count unique peers per border router, including reports by other devices. The weakest signal uses all measured directions. The link count for the table counts directed rows, so two routers may show each other twice.

## Which neighbor carries traffic?

**Parent** marks the one router that currently lists the end device as a child and matches its radio link. That router takes priority even when another neighbor has a stronger signal. A parent can still report a signal when the child misses a poll. If two routers claim the same child, the card leaves the parent unresolved.

**Likely hop to** lists destinations for which the indicated neighbor appears to be the first hop on an indirect route. For example, “Gallery hub · Likely hop to Studio hub” means the source would probably forward traffic for Studio hub to Gallery hub. Other destinations may take different paths.

**Devices** shows a searchable label such as `Router 0` next to a router's name when current Matter route tables or the optional exporter identify it unambiguously. The same number appears as `router_id` on its **Thread status** sensor. These numbers can change and are only unique within a Thread partition. If two radios use the same number, the card hides both labels.

When the source reports only a destination number, Thread RSSI looks for a routing table that identifies both the first hop and the destination, or a verified LAN link between them from the exporter. This can identify a destination even if a different network uses the same number. If the evidence is missing or conflicting, the hint keeps the number.

For routers and leaders, the integration requests the optional Matter route table (`0/53/8`). The [reported next hop](https://github.com/openthread/openthread/blob/c6208dc00a098ebed300d79c96dee77f9a31c248/include/openthread/netdiag.h#L173-L200) can be an unused alternate. The estimate follows [OpenThread's cost comparison](https://github.com/openthread/openthread/blob/c6208dc00a098ebed300d79c96dee77f9a31c248/src/core/thread/router_table.cpp#L501-L520), adding first-link cost to the advertised remaining cost. An indirect path must cost less than the direct link. Actual packet paths can vary. Missing or incomplete tables may leave a neighbor without a hint. `Router N` identifies an unnamed destination by its current Thread router ID.

For automations, the **Thread link quality** sensor exposes `parent` and `next_hop_for`. Each destination in `next_hop_for` has a matching entry in `next_hop_ids` with its `thread_rssi_id` or `null` if unresolved. The **Thread status** sensor includes the same information in `links` and omits empty identifier lists. Border routers also report `weakest_peer_id` alongside `weakest_peer`.

## Coverage and behavior

Thread RSSI uses Home Assistant's existing Matter client to read the routing role and neighbor table (`0/53/1` and `0/53/7`) together. If the reply lacks a usable table, the integration keeps any live role and requests the table alone once. Each poll allows up to eight concurrent reads, 15 seconds per device and 45 seconds in total. A slow device does not invalidate other replies. A skipped device gets priority next time. Use **Home Assistant → Update entity** on `sensor.thread_rssi_links` for an occasional manual refresh.

- A device has status and role sensors. End devices also have a neighbor, two RSSI sensors, LQI, frame error rate and link quality. These follow the parent when it changes. Routers have separate sensors per peer. Missing links become unavailable, retaining their registry entries for reuse.
- Border routers also have observed radio neighbor count, TREL count, weakest RSSI and weakest peer sensors. **Peer reports** means only other devices supplied measurements. **LAN only** means the only observed links are TREL links.
- **No neighbour table** (`unsupported`) means the device excludes the neighbor table from its Matter capabilities or explicitly rejects that read as unsupported. Thread RSSI skips the read when the capability list rules it out. A single router listing the device as a child can still supply **At neighbour** even when the device's role is unknown. Without that report there is no current RSSI to display.
- If a device shows **Read failed**, turn on debug logging for Thread RSSI and refresh once. Look for its Matter node number and the failure reason. A successful overall scan can include failed reads.
- `offline` comes from Matter Server. `timeout` means a device didn't answer in time, `error` indicates a failed read, `empty` means no visible neighbor was reported, and `not_polled` means the poll budget ran out. `source_down` means the Matter integration was unavailable. The card marks cached roles. Old signal values are never used as fresh replies.
- When a sleepy device misses a poll, a single reporting parent can still supply the second number. For example, if **At device** shows a dash and **At neighbour** shows −70 dBm with **Timeout**, the parent heard the device at −70 dBm and the device missed the poll. The failure stays visible under **Issues**. A `partial` result indicates an incomplete router report or a device with an empty table whose parent supplied a reading.
- The [optional local exporter](tools/README.md) supplies a Docker-based OpenThread border router's own neighbor table and TREL flags. Enable `--meshdiag` to include additional compatible border routers connected over TREL. The integration matches these tables to configured OTBR entries and discards expired snapshots. The standard installation uses no shell commands or Docker access.
- The integration reads local data only. It relies on the built-in Matter and OTBR integrations' runtime interfaces, which may change between Home Assistant releases. Keep device names, network addresses and snapshots private when sharing diagnostics.

## Development

```sh
python3 -Im unittest discover -s tests -v
node --check custom_components/thread_rssi/thread-rssi-card.js
docker run --rm --network none -v "$PWD:/repo:ro" --entrypoint python \
  ghcr.io/home-assistant/home-assistant:2026.12.2 /repo/tests/ha_smoke.py
```

Open `tests/card.html` in a browser to preview the card. Append `?mode=mesh` for the mesh fixture, `?test` for interaction tests, or `?theme=dark&lang=de&filter=coordinators` to preview a localized dashboard. All fixtures and the screenshot use synthetic data.
