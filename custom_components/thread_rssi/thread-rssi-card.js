/* Thread RSSI · Lovelace card. All strings from Home Assistant become text nodes. */
(() => {
  const tag = "thread-rssi-card";
  if (customElements.get(tag)) return;

  const en = {
    border_routers: "Border routers", issues: "Issues", issuesHint: "Show only devices with issues",
    noIssues: "No issues found", routerDirection: "dBm at router / at neighbour",
    connected: "Child devices", otherRadio: "Other radio neighbours", online: "Online", minimum: "Weakest",
    sleepy: "Sleepy", router: "Router", border_router: "Border router", leader: "Leader",
    end_device: "End device", reed: "REED", detached: "Detached", unknown: "No reading",
    partial: "Partial", children: "Child links", lanOnly: "LAN only", timeout: "Timeout", offline: "Offline", error: "Read failed", empty: "No neighbour",
    unmeasured: "No reports", reported: "Peer reports", not_polled: "Not polled", cached: "cached", stale: "Expired", unavailable: "Source unavailable",
    good: "Good", fair: "Fair", poor: "Weak", trel: "LAN · TREL",
    device: "Device", peer: "Neighbour", errorRate: "Errors", search: "Search", hint: "Find a device or neighbour",
    sort: "Sort by", type: "Type", weakest: "Weakest first", highest: "Most errors", name: "Name",
    types: { border_router: "Border routers", repeater: "Repeaters", blind: "Blinds",
      smoke_detector: "Smoke detectors", other: "Other devices" },
    devices: "Devices", links: "Links", none: "No matches", waiting: "No Thread RSSI sensors found",
    direction: "dBm at device / at neighbour", more: "Show details",
    parent: "Parent", nextHop: "Likely hop to",
    routeHint: "Estimated from the routing table. Actual packet paths can vary.",
    radio: "Radio neighbours", noRouters: "No border routers found",
    observed: "Weakest measured signal, including reports from neighbours. Some links are measured in only one direction.",
    help: "Weaker direction sets the colour", noValue: "No value",
    readings: "Readings", atDevice: "RSSI at device", atPeer: "RSSI at neighbour",
    child: "Child", atChild: "at child", atNeighbour: "at neighbour", history: "Signal history · 24 h",
    follows: "History follows the end device across parent changes.",
    noHistory: "Signal history unavailable", noRadio: "LAN connection without radio readings",
  };
  const de = {
    border_routers: "Border Router", issues: "Probleme", issuesHint: "Nur Geräte mit Problemen anzeigen",
    noIssues: "Keine Probleme gefunden", routerDirection: "dBm am Router / am Nachbarn",
    connected: "Endgeräte", otherRadio: "Weitere Funknachbarn", online: "Online", minimum: "Schwächstes Signal",
    sleepy: "Schlafend", router: "Router", border_router: "Border Router", leader: "Leader",
    end_device: "Endgerät", reed: "REED", detached: "Getrennt", unknown: "Kein Messwert",
    partial: "Unvollständig", children: "Endgeräte", lanOnly: "Nur LAN", timeout: "Zeitüberschreitung", offline: "Offline", error: "Lesefehler", empty: "Kein Nachbar",
    unmeasured: "Keine Meldungen", reported: "Nachbarmeldungen", not_polled: "Nicht abgefragt", cached: "gespeichert", stale: "Veraltet", unavailable: "Quelle nicht verfügbar",
    good: "Gut", fair: "Mäßig", poor: "Schwach", trel: "LAN · TREL",
    device: "Gerät", peer: "Nachbar", errorRate: "Fehler", search: "Suchen", hint: "Gerät oder Nachbar suchen",
    sort: "Sortieren nach", type: "Typ", weakest: "Schwächste zuerst", highest: "Meiste Fehler", name: "Name",
    types: { border_router: "Border Router", repeater: "Repeater", blind: "Jalousien",
      smoke_detector: "Rauchmelder", other: "Weitere Geräte" },
    devices: "Geräte", links: "Verbindungen", none: "Keine Treffer", waiting: "Keine Thread-RSSI-Sensoren gefunden",
    direction: "dBm am Gerät / am Nachbarn", more: "Details anzeigen",
    parent: "Parent", nextHop: "Vermutlicher Hop zu",
    routeHint: "Aus der Routingtabelle abgeleitet. Einzelne Pakete können andere Wege nehmen.",
    radio: "Funknachbarn", noRouters: "Keine Border Router gefunden",
    observed: "Schwächstes gemessenes Signal einschließlich der Meldungen von Nachbarn. Einige Verbindungen sind nur einseitig messbar.",
    help: "Die schwächere Richtung bestimmt die Farbe", noValue: "Kein Wert",
    readings: "Messwerte", atDevice: "RSSI am Gerät", atPeer: "RSSI am Nachbarn",
    child: "Endgerät", atChild: "am Endgerät", atNeighbour: "am Nachbarn", history: "Signalverlauf · 24 h",
    follows: "Der Verlauf folgt dem Endgerät bei einem Wechsel des Parents.",
    noHistory: "Signalverlauf nicht verfügbar", noRadio: "LAN-Verbindung ohne Funkwerte",
  };

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  const isNode = state => state.attributes.thread_rssi === "node" && !state.attributes.restored;
  const isDown = state => ["unavailable", "source_down"].includes(state.state);
  const failedReads = ["timeout", "error", "offline", "not_polled"];
  const issue = row => Boolean(row.warning) ||
    [...failedReads, "fair", "poor", "partial", "stale", "unavailable"].includes(row.quality);
  const filters = {
    all: () => true,
    coordinators: row => row.role === "border_router",
    border_routers: row => Boolean(row.peer) && [row.role, row.peer_role].includes("border_router"),
    issues: issue,
    routers: row => ["router", "leader"].includes(row.role),
    sleepy: row => row.role === "sleepy",
  };

  const typeIcons = {
    border_router: "mdi:access-point-network", repeater: "mdi:repeat", blind: "mdi:blinds",
    smoke_detector: "mdi:smoke-detector", other: "mdi:devices",
  };
  const typeOrder = Object.keys(typeIcons);
  const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;

  function deviceName({ device, type }) {
    if (type !== "blind") return device;
    return device.replace(/\b(left|center|centre|right)(?=\s+blinds?\b)/i,
      side => ({ left: "1", center: "2", centre: "2", right: "3" })[side.toLowerCase()]);
  }

  function compareDevices(a, b, sort) {
    const rank = type => {
      const index = typeOrder.indexOf(type);
      // Only infrastructure stays grouped in the three flat sorts.
      return sort === "type" ? index : Math.min(index, 2);
    };
    const category = rank(a.type) - rank(b.type);
    if (category) return category;
    if (sort === "weakest" && weakest(a) !== weakest(b)) return weakest(a) - weakest(b);
    if (sort === "highest" && (a.error_rate ?? -1) !== (b.error_rate ?? -1)) {
      return (b.error_rate ?? -1) - (a.error_rate ?? -1);
    }
    return (sort === "type" && compare(deviceName(a), deviceName(b))) ||
      compare(a.device, b.device) || compare(a.id, b.id);
  }

  function comparePeers(a, b) {
    return Number(a.quality === "trel") - Number(b.quality === "trel") ||
      compare(a.peer ?? "", b.peer ?? "") || compare(a.peer_id ?? "", b.peer_id ?? "");
  }

  function statusOf(state) {
    if (isDown(state)) return "unavailable";
    const a = state.attributes;
    if (a.role === "border_router" && a.status === "unmeasured") {
      return a.radio_neighbors || a.trel_count ? "reported" : "unmeasured";
    }
    return a.status;
  }

  function rowsOf(state) {
    const { device, role, role_cached, links } = state.attributes;
    const status = statusOf(state);
    const base = { id: state.entity_id, device: device || state.attributes.friendly_name || state.entity_id, role, role_cached };
    if (links?.length && status === "ok") return links.map(link => ({ ...base, ...link }));
    if (links?.length && (status === "partial" || failedReads.includes(status))) {
      // A failed child read can still have a current reading from its parent.
      const current = status === "partial" ? links :
        links.filter(link => link.rssi == null && Number.isFinite(link.reverse_rssi));
      if (current.length) return current.map(link => ({ ...base, ...link, warning: status }));
    }
    if (role === "border_router" && status === "ok" && state.attributes.radio_neighbors) {
      return [{ ...base, quality: "children" }];
    }
    return [{ ...base, quality: status === "ok" ? "empty" : status || "unknown" }];
  }

  function weakest(row) {
    return Math.min(row.rssi ?? Infinity, row.reverse_rssi ?? Infinity);
  }

  function indicator(quality, label) {
    const bars = { good: 3, fair: 2, poor: 1 }[quality];
    const icon = el("span", "signal " + quality);
    icon.title = label;
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", label);
    if (bars) {
      for (let n = 1; n <= 3; n++) icon.append(el("i", n <= bars ? "on" : ""));
    } else {
      icon.append(quality === "trel" ? "↔" : issue({ quality }) ? "!" : "–");
    }
    return icon;
  }

  class ThreadRssiCard extends HTMLElement {
    static getStubConfig() { return {}; }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
    }

    setConfig(config) {
      if (!Object.hasOwn(filters, config.filter ?? "all")) throw new Error("Invalid Thread RSSI filter");
      if (["readings", "border_routers"].includes(config.mode) && (config.entity || config.filter)) {
        throw new Error("This mode discovers devices automatically. Remove entity and filter.");
      }
      this.picker = null;
      this.graph = null;
      this.history = null;
      this.graphKey = null;
      this.config = config;
      this.aliases = new Map(Object.entries(config.aliases ?? {})
        .filter(([, label]) => typeof label === "string" && label.trim()));
      this.deviceTypes = new Map(Object.entries(config.device_types ?? {}));
      for (const type of this.deviceTypes.values()) {
        if (!typeOrder.includes(type)) throw new Error("Invalid Thread RSSI device type");
      }
      this.filter = config.filter ?? "all";
      this.issuesOnly = false;
      this.sort = "type";
      this.query = "";
      this.table = null;
      this.sources = null;
      if (this.current) this.hass = this.current;
    }

    set hass(hass) {
      const registryChanged = this.current?.entities !== hass.entities;
      this.current = hass;
      if (!this.config) return;
      const t = (this.config.language ?? hass.language)?.startsWith("de") ? de : en;
      if (this.config.mode === "readings") {
        if (this.graph) this.graph.hass = hass;
        const states = Object.values(hass.states).filter(s =>
          isNode(s) || (s.attributes.thread_rssi === "signal" && !s.attributes.restored));
        if (!registryChanged && this.t === t && this.sources?.length === states.length &&
            states.every((s, i) => s === this.sources[i])) return;
        this.sources = states;
        this.devices = this.deviceList(states.filter(isNode));
        if (!this.picker || this.t !== t) this.buildReadings(t);
        this.t = t;
        return this.renderReadings();
      }
      const id = this.config.entity;
      let sources = id ? [hass.states[id]].filter(Boolean) : Object.values(hass.states).filter(isNode);
      if (this.filter === "coordinators") {
        sources = sources.filter(s => isNode(s) && filters.coordinators(s.attributes));
      }
      if (!registryChanged && this.t === t && this.sources?.length === sources.length &&
          sources.every((s, i) => s === this.sources[i])) return;
      this.t = t;
      this.sources = sources;
      if (this.config.mode === "border_routers") return this.renderRouters();
      if (this.filter === "coordinators") return this.renderCoordinators();
      const state = sources[0];
      if (id && (!state || !isNode(state))) {
        let value = t.unavailable;
        if (state && !isDown(state)) {
          value = state.state === "unknown" ? t.unknown :
            (hass.formatEntityState?.(state) ?? [state.state, state.attributes.unit_of_measurement].join(" "));
        }
        const button = el("button", "metric",
          el("span", "", this.config.title ?? this.alias(state?.attributes.friendly_name ?? id)),
          el("strong", "", value));
        button.disabled = !state;
        button.onclick = () => this.moreInfo(id);
        this.table = null;
        this.mount(button);
        return;
      }
      this.rows = this.deviceList(sources).flatMap((device, i) =>
        rowsOf(sources[i]).map(r => ({ ...r, ...device, peer: this.alias(r.peer) })));
      // Keep focus and the user's search when a measurement changes.
      if (!this.table || this.language !== t) this.buildTable();
      this.renderRows();
    }

    alias(name) { return this.aliases.get(name) ?? name; }

    deviceList(nodes) {
      const { entities, states } = this.current;
      const detected = new Map();
      // Match HA entities on the same physical device, never on a name substring.
      if (entities) {
        for (const [id, entry] of Object.entries(entities)) {
          if (!entry.device_id) continue;
          const kind = states[id]?.attributes.device_class;
          if (id.startsWith("binary_sensor.") && kind === "smoke") detected.set(entry.device_id, "smoke_detector");
          if (id.startsWith("cover.") && ["blind", "shade", "shutter"].includes(kind)) detected.set(entry.device_id, "blind");
        }
      }
      return nodes.map(({ entity_id: id, attributes: a }) => {
        const type = a.role === "border_router" ? "border_router" :
          this.deviceTypes.get(id) ?? this.deviceTypes.get(a.device) ??
          detected.get(entities?.[id]?.device_id) ?? "other";
        return { id, device: this.alias(a.device || a.friendly_name || id), type };
      });
    }

    getCardSize() {
      if (this.config.mode === "readings") return this.graph ? 11 : 4;
      if (this.config.mode === "border_routers") return Math.ceil(this.offsetHeight / 50) || 8;
      if (this.filter === "coordinators") return 2 + (this.sources?.length ?? 0);
      return this.table ? 3 + Math.ceil((this.table.rows.length - 1) * 0.62) : 2;
    }
    getGridOptions() { return { columns: 12, rows: "auto" }; }

    moreInfo(entityId) {
      this.dispatchEvent(new CustomEvent("hass-more-info", {
        detail: { entityId }, bubbles: true, composed: true,
      }));
    }

    mount(...children) {
      this.shadowRoot.replaceChildren(el("style", "", css), el("ha-card", "", ...children));
    }

    buildReadings(t) {
      this.picker = el("select", "devices");
      this.neighbours = el("select", "neighbours");
      this.readingStatus = el("div", "readings-status");
      this.readingStatus.setAttribute("aria-live", "polite");
      this.measurements = el("div", "measurements");
      this.graphKey = this.graph = null;
      this.history = el("div", "history");
      this.mount(el("header", "", el("h2", "", this.config.title ?? t.readings), this.readingStatus),
        el("div", "selectors", el("label", "", t.device, this.picker), el("label", "", t.peer, this.neighbours)),
        this.measurements);
      this.shadowRoot.append(this.history);
      this.picker.onchange = () => {
        this.chosen = this.picker.value;
        this.renderReadings();
      };
      this.neighbours.onchange = () => {
        this.chosenPeer = this.neighbours.value;
        this.renderReadings();
      };
    }

    setOptions(select, options, value, placeholder) {
      const entries = options.length ? options.map(([id, name, group]) =>
        [id, options.some(([key, label]) => key !== id && label === name) ? name + " · " + id.slice(-6) : name, group])
        : [["", placeholder]];
      // Avoid interrupting an open dropdown during a background poll.
      if (entries.length !== select.length || entries.some(([id, name, group], i) =>
        select.options[i].value !== id || select.options[i].text !== name ||
        select.options[i].parentElement.label !== group)) {
        const items = document.createDocumentFragment();
        let container = items;
        for (const [id, name, group] of entries) {
          if (group && group !== container.label) {
            container = el("optgroup");
            container.label = group;
            items.append(container);
          }
          container.append(new Option(name, id));
        }
        select.replaceChildren(items);
      }
      select.disabled = !options.length;
      select.value = options.some(([id]) => id === value) ? value : entries[0][0];
      return select.value;
    }

    renderReadings() {
      const t = this.t;
      const nodes = this.sources.filter(isNode);
      const names = this.devices.sort((a, b) => compareDevices(a, b, "type"))
        .map(({ id, device, type }) => [id, device, t.types[type]]);
      this.chosen = this.setOptions(this.picker, names, this.chosen, t.waiting);
      const source = nodes.find(s => s.entity_id === this.chosen);
      const links = source ? this.linksFor(source, nodes) : [];
      const peers = links.map(l => ({ ...l, peer_id: l.peer_id ?? l.peer, peer: this.alias(l.peer) }));
      this.chosenPeer = this.setOptions(this.neighbours, peers.sort(comparePeers).map(l => [l.peer_id, l.peer]),
        this.chosenPeer, t.empty);
      const link = links.find(l => (l.peer_id ?? l.peer) === this.chosenPeer);
      const status = source ? statusOf(source) : null;
      const tags = [];
      if (source) tags.push(t[source.attributes.role] || source.attributes.role);
      if (status && status !== "ok") tags.push(t[status]);
      if (link?.parent) tags.push(t.parent);
      if (link?.child) tags.push(t.child);
      if (link?.reportedByPeer && link.warning) tags.push(t[link.warning]);
      if (link?.next_hop_for?.length) tags.push(t.nextHop + " " + link.next_hop_for.map(n => this.alias(n)).join(", "));
      this.readingStatus.replaceChildren(tags.filter(Boolean).join(" · "));
      if (link) this.readingStatus.append(indicator(link.quality, t[link.quality]), t[link.quality]);
      this.measurements.replaceChildren();
      if (!link || link.quality === "trel") {
        this.measurements.hidden = true;
        return this.renderHistory([], link ? t.noRadio : "");
      }
      this.measurements.hidden = false;
      const reporter = this.current.states[link.id].attributes;
      const directed = ["router", "border_router", "leader"].includes(reporter.role) || reporter.links.length > 1;
      const target = link.reportedByPeer ? source.attributes : {thread_rssi_id:link.peer_id, device:link.peer};
      const signal = metric => this.sources.find(s => {
        const a = s.attributes;
        if (a.thread_rssi !== "signal" || !reporter.thread_rssi_id ||
            a.thread_rssi_id !== reporter.thread_rssi_id || a.metric !== metric) return false;
        if (!directed) return a.peer == null;
        return a.peer_id ? a.peer_id === target.thread_rssi_id : a.peer === target.device;
      })?.entity_id;
      const deviceId = signal(link.reportedByPeer ? "reverse_rssi" : "rssi");
      const peerId = signal(link.reportedByPeer ? "rssi" : "reverse_rssi");
      const tile = (name, value, unit, id) => {
        const item = el(id ? "button" : "div", "reading-tile", el("small", "", name),
          el("strong", "", value == null ? "–" : String(value), value == null ? "" : el("span", "", unit)));
        if (id) item.onclick = () => this.moreInfo(id);
        return item;
      };
      const at = link.reportedByPeer ? " " + (link.child ? t.atChild : t.atNeighbour) : "";
      this.measurements.append(tile(t.atDevice, link.rssi, "dBm", deviceId),
        tile(t.atPeer, link.reverse_rssi, "dBm", peerId),
        tile("LQI" + at, link.lqi, ""), tile(t.errorRate + at, link.error_rate, "%"));
      const entities = [{ entity: deviceId, name: t.atDevice }, { entity: peerId, name: t.atPeer }]
        .filter(item => item.entity);
      this.renderHistory(entities, !entities.length ? t.noHistory : directed ? "" : t.follows);
    }

    linksFor(source, nodes) {
      const links = rowsOf(source).filter(row => row.peer);
      if (isDown(source) || source.state === "offline" ||
          !["router", "border_router", "leader"].includes(source.attributes.role)) return links;
      // Some links exist only in the neighbour's table. Swap the two dBm
      // directions, but keep LQI, errors and history tied to that reporter.
      for (const node of nodes) {
        const peer = node.attributes;
        if (node === source || links.some(l => l.peer_id ?
          l.peer_id === peer.thread_rssi_id : l.peer === peer.device)) continue;
        const row = rowsOf(node).find(r => r.peer && (r.peer_id ?
          r.peer_id === source.attributes.thread_rssi_id : r.peer === source.attributes.device));
        if (!row) continue;
        links.push({ ...row, peer: peer.device, peer_role: peer.role, peer_id: row.peer_id ? peer.thread_rssi_id : null,
          reportedByPeer: true, child: row.parent, parent: false, next_hop_for: [],
          rssi: row.reverse_rssi, reverse_rssi: row.rssi });
      }
      return links;
    }

    async renderHistory(entities, note) {
      const t = this.t;
      const key = JSON.stringify([entities, note, t.history]);
      if (key === this.graphKey) return;
      this.graphKey = key;
      this.graph = null;
      const plot = el("div", "plot");
      this.history.replaceChildren(plot);
      if (note) this.history.append(el("small", "history-note", note));
      if (!entities.length) return;
      try {
        const helpers = await window.loadCardHelpers();
        // A new selection can arrive before HA has loaded its card helpers.
        if (this.history?.firstChild !== plot) return;
        const graph = helpers.createCardElement({type: "history-graph", title: t.history, hours_to_show: 24, entities});
        graph.hass = this.current;
        plot.append(graph);
        this.graph = graph;
      } catch {
        plot.replaceChildren(el("small", "history-note", t.noHistory));
      }
    }

    renderCoordinators() {
      const t = this.t;
      const title = el("header", "", el("h2", "", this.config.title ?? t.border_routers));
      if (!this.sources.length) return this.mount(title, el("div", "message", t.noRouters));
      const rows = this.sources.map(state => {
        const a = state.attributes;
        const down = isDown(state);
        const status = statusOf(state);
        const name = el("span", "", el("strong", "", this.alias(a.device)));
        if (!down) {
          const trel = a.trel_count ? " · TREL " + a.trel_count : "";
          name.append(el("small", "", t.radio + " " + a.radio_neighbors + trel));
        }
        if (status !== "ok") name.append(el("small", status, t[status] || t.unknown));
        const lanOnly = !down && a.trel_count > 0 && a.radio_neighbors === 0;
        const value = el("span", "reading-value", lanOnly ? t.lanOnly : t.unknown);
        if (!down && Number.isFinite(a.weakest_rssi)) {
          value.replaceChildren(el("strong", "", a.weakest_rssi + " dBm"), el("small", "", this.alias(a.weakest_peer) ?? "–"));
        }
        const row = el("button", "coordinator reading", name, value);
        row.onclick = () => this.moreInfo(state.entity_id);
        return row;
      });
      this.mount(title, el("p", "observed", t.observed), ...rows);
    }

    renderRouters() {
      const t = this.t;
      const routers = this.sources.filter(s => filters.coordinators(s.attributes))
        .sort((a, b) => this.alias(a.attributes.device ?? a.entity_id).localeCompare(this.alias(b.attributes.device ?? b.entity_id)));
      const heading = el("header", "", el("h2", "", this.config.title ?? t.border_routers));
      if (!routers.length) return this.mount(heading, el("div", "message", t.noRouters));
      const grid = el("div", "router-grid", ...routers.map(s => this.routerGroup(s)));
      this.mount(heading, this.legend(t.routerDirection), grid);
    }

    routerGroup(state) {
      const t = this.t;
      const a = state.attributes;
      const status = statusOf(state);
      const links = this.linksFor(state, this.sources)
        .sort((a, b) => this.alias(a.peer).localeCompare(this.alias(b.peer)));
      const name = el("strong", "", this.alias(a.device ?? state.entity_id));
      const badge = el("span", "router-status " + status, status === "ok" ? t.online : t[status] || t.unknown);
      const summary = el("button", "router-summary", el("span", "router-title", name, badge));
      summary.onclick = () => this.moreInfo(state.entity_id);
      if (!isDown(state) && Number.isFinite(a.weakest_rssi)) {
        summary.append(el("small", "router-min", t.minimum + " ",
          el("b", "", a.weakest_rssi + " dBm"), a.weakest_peer ? " · " + this.alias(a.weakest_peer) : ""));
      }
      const group = el("section", "router-group", summary);
      const children = links.filter(l => l.child);
      const radio = links.filter(l => !l.child && l.quality !== "trel");
      const lan = links.filter(l => l.quality === "trel");
      for (const [label, rows] of [[t.connected, children], [children.length ? t.otherRadio : t.radio, radio], [t.trel, lan]]) {
        if (!rows.length) continue;
        group.append(el("h3", "", label, el("span", "", String(rows.length))));
        for (const link of rows) {
          const label = el("span", "", this.alias(link.peer));
          if (link.warning) label.append(el("small", "warning", t[link.warning]));
          const value = link.quality === "trel" ? t.trel :
            (link.rssi ?? "–") + " / " + (link.reverse_rssi ?? "–");
          const row = el("button", "router-link", indicator(link.quality, t[link.quality] || t.unknown),
            label, el("span", link.quality === "trel" ? "sr-only" : "", value));
          row.onclick = () => {
            const neighbour = this.sources.find(s => link.peer_id ?
              s.attributes.thread_rssi_id === link.peer_id : s.attributes.device === link.peer);
            this.moreInfo(neighbour?.entity_id ?? link.id);
          };
          group.append(row);
        }
      }
      if (!links.length && status === "ok") {
        // The router can count children without a matching device status sensor.
        const observed = a.radio_neighbors ? t.radio + " " + a.radio_neighbors : t.empty;
        group.append(el("div", "message", observed));
      }
      return group;
    }

    legend(direction) {
      const t = this.t;
      const range = (quality, limits) => el("span", "range", indicator(quality, t[quality]), limits);
      return el("div", "legend", el("span", "", direction),
        el("span", "scale", range("good", "≥ −75"), range("fair", "−85…−76"), range("poor", "< −85")),
        el("span", "help", t.help), el("span", "missing", "– " + t.noValue));
    }

    buildTable() {
      const t = this.language = this.t;
      this.counts = el("span", "counts");
      this.counts.setAttribute("aria-live", "polite");
      const heading = el("header", "", el("h2", "", this.config.title ?? "Thread RSSI"), this.counts);
      this.issueToggle = null;
      if (this.filter !== "issues") {
        this.issueCount = el("span", "issue-count");
        this.issueToggle = el("button", "issue-toggle", t.issues, this.issueCount);
        this.issueToggle.title = t.issuesHint;
        this.issueToggle.onclick = () => { this.issuesOnly = !this.issuesOnly; this.renderRows(); };
      }
      const search = el("input");
      search.type = "search";
      search.placeholder = t.search;
      search.setAttribute("aria-label", t.hint);
      search.title = t.hint;
      search.value = this.query;
      search.oninput = () => { this.query = search.value; this.renderRows(); };
      const sort = el("select");
      sort.setAttribute("aria-label", t.sort);
      for (const key of ["type", "name", "weakest", "highest"]) sort.append(new Option(t[key], key));
      sort.value = this.sort;
      sort.onchange = () => { this.sort = sort.value; this.renderRows(); };
      const headings = [t.device, t.peer, "RSSI · dBm", "LQI", t.errorRate];
      this.table = el("table", "", el("thead", "", el("tr", "", ...headings.map(v => el("th", "", v)))));
      const toolbar = el("div", "toolbar", heading);
      if (this.issueToggle) toolbar.append(this.issueToggle);
      toolbar.append(el("div", "fields", search, sort));
      this.mount(toolbar, this.legend(t.direction), this.table);
    }

    renderRows() {
      const t = this.t;
      const query = this.query.trim().toLowerCase();
      const matches = this.rows.filter(filters[this.filter]).filter(r =>
        [r.device, r.peer, ...(r.next_hop_for ?? []).map(name => this.alias(name))]
          .some(name => name?.toLowerCase().includes(query)));
      const affected = matches.filter(issue);
      if (this.issueToggle) {
        this.issueCount.textContent = String(new Set(affected.map(r => r.id)).size);
        this.issueToggle.setAttribute("aria-pressed", String(this.issuesOnly));
      }
      const rows = this.issuesOnly ? affected : matches;
      rows.sort((a, b) => compareDevices(a, b, this.sort) || comparePeers(a, b));
      // The first row of each group is its worst link in the two diagnostic sorts.
      // Map preserves that ordering even when several devices share a display name.
      const groups = new Map();
      for (const row of rows) {
        if (!groups.has(row.id)) groups.set(row.id, []);
        groups.get(row.id).push(row);
      }
      this.counts.textContent = t.devices + " " + groups.size + "  ·  " + t.links + " " + rows.filter(r => r.peer).length;
      const counts = new Map();
      if (this.sort === "type" && !this.config.entity) {
        for (const [{ type }] of groups.values()) counts.set(type, (counts.get(type) ?? 0) + 1);
      }
      const bodies = Array.from(groups.values(), group => {
        const body = this.renderGroup(group);
        const type = group[0].type;
        if (counts.has(type)) {
          const icon = el("ha-icon");
          icon.setAttribute("icon", typeIcons[type]);
          icon.setAttribute("aria-hidden", "true");
          const title = el("th", "", el("div", "", icon, t.types[type], el("span", "", String(counts.get(type)))));
          title.colSpan = 5;
          body.prepend(el("tr", "type-heading", title));
          counts.delete(type);
        }
        return body;
      });
      this.table.replaceChildren(this.table.tHead, ...bodies);
      if (!rows.length) {
        const message = el("td", "message", !this.sources.length ? t.waiting :
          !query && (this.issuesOnly || this.filter === "issues") ? t.noIssues : t.none);
        message.colSpan = 5;
        this.table.append(el("tbody", "", el("tr", "", message)));
      }
    }

    renderGroup(group) {
      const t = this.t;
      const r = group[0];
      const button = el("button", "device", r.device);
      button.title = t.more;
      const role = r.role === "unknown" ? "–" : t[r.role] || r.role || "–";
      const source = el("th", "source", button);
      if (this.sort === "type" && !this.config.entity && r.role === "border_router" && !r.role_cached) {
        button.title = role + " · " + t.more;
      } else {
        source.append(el("small", "", r.role_cached ? role + " · " + t.cached : role));
      }
      source.scope = "rowgroup";
      source.rowSpan = group.length;
      if (r.warning) source.append(el("small", "warning " + r.warning, t[r.warning]));
      const body = el("tbody", "", ...group.map(link => this.renderRow(link)));
      body.firstChild.prepend(source);
      body.onclick = event => {
        if (event.target.closest(".reading")) this.moreInfo(r.id);
      };
      return body;
    }

    renderRow(r) {
      const t = this.t;
      const row = el("tr", "reading");
      const signal = indicator(r.quality, t[r.quality] || t.unknown);
      if (!r.peer) {
        const status = el("td", "status " + r.quality, el("div", "label", signal, t[r.quality] || t.unknown));
        status.colSpan = 4;
        row.append(status);
        return row;
      }
      const name = el("span", "peer-name", r.peer);
      if (r.peer_role && r.peer_role !== "unknown") {
        name.title = t[r.peer_role] || r.peer_role;
        name.append(el("span", "sr-only", " (" + name.title + ")"));
      }
      const peer = el("div", "", name);
      if (r.parent === true) peer.append(el("small", "parent", t.parent));
      if (Array.isArray(r.next_hop_for) && r.next_hop_for.length) {
        const destinations = r.next_hop_for.map(name => this.alias(name)).join(", ");
        const hint = el("small", "route", t.nextHop + " " + destinations);
        hint.title = t.routeHint;
        peer.append(hint);
      }
      row.append(el("td", "peer", el("div", "label", signal, peer)));
      if (r.quality === "trel") {
        const lan = el("td", "lan", t.trel);
        lan.colSpan = 3;
        row.append(lan);
      } else {
        const value = (label, text) => el("td", "value", el("small", "", label), text);
        row.append(value("dBm", (r.rssi ?? "–") + " / " + (r.reverse_rssi ?? "–")),
          value("LQI", r.lqi ?? "–"), value(t.errorRate, r.error_rate == null ? "–" : r.error_rate + "%"));
      }
      return row;
    }
  }

  const css = `
    :host { display:block; min-width:0; color:var(--primary-text-color,#202933); }
    ha-card { display:block; container-type:inline-size; overflow:hidden; font-size:14px;
      --muted:var(--secondary-text-color,#586879); --line:var(--divider-color,#dce2e7);
      --accent:var(--primary-color,#007899); --wash:color-mix(in srgb,currentColor 5%,transparent); }
    * { box-sizing:border-box; }
    button, input, select { font:inherit; color:inherit; background:none; border:none; padding:0; min-width:0; }
    button, select, .reading { cursor:pointer; }
    button:focus-visible, input:focus-visible, select:focus-visible { outline:2px solid var(--accent); }
    .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
    header, .toolbar, .fields, .issue-toggle, .label, .scale { display:flex; align-items:center; gap:10px; }
    header { justify-content:space-between; flex-wrap:wrap; padding:14px 16px 0; }
    h2 { line-height:1.25; font-size:18px; font-weight:550; letter-spacing:-.4px; margin:0; overflow-wrap:anywhere; }
    .counts, small, th, .legend { color:var(--muted); font-size:12px; font-weight:400; }
    .toolbar { flex-wrap:wrap; padding:14px 16px 0; font-size:13px; }
    .toolbar header { padding:0; justify-content:start; gap:3px 14px; flex:1 1 190px; }
    .issue-toggle { border:1px solid var(--line); border-radius:9px; padding:5px 9px; gap:7px; height:32px; }
    .issue-count { font-weight:600; background:var(--wash); min-width:19px; line-height:19px; padding:0 4px;
      border-radius:10px; font-variant-numeric:tabular-nums; }
    .issue-toggle[aria-pressed=true] { color:color-mix(in srgb,var(--accent) 66%,currentColor);
      border-color:currentColor; background:color-mix(in srgb,var(--accent) 12%,transparent); }
    .issue-toggle[aria-pressed=true]::before { content:"✓"; }
    .fields { flex:1 1 260px; max-width:360px; gap:6px; }
    input, select { border-radius:9px; background:var(--wash); padding:6px 8px; height:32px; }
    input { flex:1; width:0; }
    input::placeholder { color:var(--muted); }
    select { max-width:46%; }
    option, optgroup { color:var(--primary-text-color); background:var(--card-background-color); }
    table { color:inherit; font-size:inherit; line-height:19px; border-collapse:collapse; width:100%; table-layout:fixed; text-align:left; }
    th, td { padding:5px 8px; overflow-wrap:anywhere; }
    tbody :is(th,td) { vertical-align:top; }
    .label { align-items:flex-start; }
    .label .signal { margin-top:1.5px; }
    thead, tbody { border-block:1px solid var(--line); }
    tbody tr + tr td { border-top:1px solid color-mix(in srgb,var(--line) 45%,transparent); }
    thead { background:var(--wash); }
    th:first-child { padding-left:18px; }
    th:last-child, td:last-child { padding-right:18px; }
    th:nth-child(3) { width:120px; }
    th:nth-child(4) { width:48px; }
    th:nth-child(5) { width:72px; }
    th:nth-child(n+3), .value, .lan { text-align:right; font-variant-numeric:tabular-nums; }
    .source { color:inherit; font-size:inherit; text-align:left; }
    tbody:has(.reading:hover) .source { background:var(--wash); }
    .type-heading { background:color-mix(in srgb,currentColor 4%,transparent); }
    .type-heading th { padding-block:5px; border-bottom:1px solid var(--line);
      color:color-mix(in srgb,var(--muted) 72%,var(--primary-text-color,#202933)); }
    .type-heading div { display:flex; gap:7px; align-items:center; font-weight:550; letter-spacing:.2px; }
    .type-heading ha-icon { --mdc-icon-size:15px; width:15px; height:15px; display:inline-flex; }
    .type-heading span { margin-left:auto; font-variant-numeric:tabular-nums; }
    .reading:hover, .reading:focus-within, .issue-toggle:hover, .metric:hover,
    .router-summary:hover, .router-link:hover { background:var(--wash); }
    .device { text-align:left; overflow-wrap:anywhere; font-weight:550; }
    small { display:block; margin-top:2px; }
    .source small, .peer small { display:inline-block; margin:0 0 0 8px; font-size:11.5px; line-height:15px; }
    .peer .parent::before { content:"·"; margin-right:6px; }
    .peer .route { cursor:help; }
    @container (max-width:879px) {
      .peer .route { display:block; margin:1px 0 0; }
    }
    .value small { display:none; }
    .status, .lan, .message { color:var(--muted); }
    .message { padding:22px; text-align:center; }
    .signal { display:inline-flex; flex:none; width:17px; height:16px; gap:2px; align-items:end;
      justify-content:center; font-weight:bold; line-height:16px; color:var(--muted); }
    .signal i { height:7px; width:4px; background:currentColor; opacity:.2; border-radius:1px; }
    .signal i:nth-child(2) { height:11px; }
    .signal i:last-child { height:16px; }
    .signal .on { opacity:1; }
    .good { color:var(--success-color,#16805a); }
    .fair { color:var(--warning-color,#ba7207); }
    .poor, .timeout, .error, .stale, .partial, .source .warning { color:color-mix(in srgb,var(--error-color,#c63632) 76%,currentColor); }
    .legend { display:flex; flex-wrap:wrap; align-items:center; gap:5px 20px; padding:10px 16px 12px; line-height:1.4; }
    .legend .scale { gap:6px 14px; flex-wrap:wrap; }
    .range, .missing { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .range .signal { transform:scale(.8); }
    .observed { color:var(--muted); font-size:12px; margin:4px 16px 10px; }
    .coordinator { width:100%; text-align:left; display:grid; grid-template-columns:3fr 2fr; align-items:center;
      padding:9px 16px; gap:10px; border-top:1px solid var(--line); overflow-wrap:anywhere; }
    .coordinator strong { font-weight:550; }
    .reading-value { text-align:right; font-variant-numeric:tabular-nums; }
    .router-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,324px),1fr));
      align-items:start; gap:12px; padding:0 16px 16px; }
    .router-group { border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    .router-group button { width:100%; text-align:left; overflow-wrap:anywhere; }
    .router-group button:focus-visible { outline-offset:-2px; }
    .router-title, .router-group h3 { display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .router-summary { display:block; padding:14px 12px; background:var(--wash); }
    .router-title strong { font-size:17px; font-weight:550; }
    .router-status { font-size:12px; text-align:right; }
    .router-status.ok::before { content:""; display:inline-block; width:7px; height:7px; border-radius:50%;
      background:var(--success-color,#16805a); margin-right:6px; }
    .router-min { margin-top:6px; line-height:1.45; }
    .router-min b { font-weight:600; white-space:nowrap; color:var(--primary-text-color,inherit); }
    .router-group h3 { color:var(--muted); font-size:12px; padding:10px 12px 5px;
      font-weight:550; margin:0; border-top:1px solid var(--line); }
    .router-link { font-size:13px; display:grid; grid-template-columns:17px 1fr auto;
      align-items:center; gap:9px; padding:8px 12px; line-height:1.35; }
    .router-link + .router-link { border-top:1px solid color-mix(in srgb,var(--line) 45%,transparent); }
    .router-link span:last-child { white-space:nowrap; font-variant-numeric:tabular-nums; }
    .router-link .warning { color:var(--error-color,#c63632); }
    .metric { display:block; width:100%; text-align:left; padding:18px; overflow-wrap:anywhere; }
    .metric span { color:var(--muted); }
    .metric strong { display:block; font-size:30px; font-weight:500; margin-top:6px; }
    .selectors, .measurements { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; padding:16px; }
    .selectors label, .readings-status, .history-note { color:var(--secondary-text-color,#657483); font-size:13px; }
    .selectors select { display:block; width:100%; max-width:none; height:40px; margin-top:5px;
      color:var(--primary-text-color,#202933); font-size:15px; }
    .readings-status { display:flex; align-items:center; gap:7px; flex-wrap:wrap; }
    .measurements { grid-template-columns:repeat(4,minmax(0,1fr)); padding:0; gap:0; }
    .measurements[hidden] { display:none; }
    .reading-tile { text-align:left; border-top:1px solid var(--line); padding:14px 16px; }
    .reading-tile + .reading-tile { border-left:1px solid var(--line); }
    button.reading-tile:hover { background:var(--wash); }
    .reading-tile strong { display:block; font-size:26px; font-variant-numeric:tabular-nums; margin-top:5px; }
    .reading-tile strong span { font-size:14px; font-weight:400; margin-left:5px; }
    .history { margin-top:12px; }
    .history-note { display:block; margin:8px 12px; }
    @container (max-width:620px) {
      .selectors { grid-template-columns:1fr; padding:12px; gap:8px; }
      .measurements { grid-template-columns:repeat(2,minmax(0,1fr)); }
      .reading-tile { padding:10px 12px; }
      .reading-tile:nth-child(odd) { border-left:0; }
      .reading-tile strong { font-size:22px; }
    }
    @container (max-width:620px) {
      header, .toolbar { padding:12px 12px 0; gap:8px; }
      .toolbar header { display:block; flex-basis:130px; }
      .router-grid { padding:0 10px 10px; }
      .router-link { min-height:40px; }
      .label { gap:6px; }
      .label .signal { margin-top:.5px; }
      .legend { padding:9px 12px; gap:5px 12px; font-size:11.5px; }
      .source small, .peer small { margin-left:6px; }
      .peer .route { margin-left:0; }
      .observed { margin-inline:12px; }
      .coordinator { padding:9px 12px; }
      .fields { max-width:none; flex-basis:100%; }
      .issue-toggle, input, select { height:38px; }
      table, tbody { display:block; font-size:13px; line-height:17px; }
      thead { display:none; }
      tbody { border-bottom:0; }
      tbody:last-child { border-bottom:1px solid var(--line); }
      tr { display:grid; grid-template-columns:2fr 1fr 1fr; gap:3px 4px; align-items:center;
        padding:0 12px 6px; }
      tr + tr { border-top:1px solid color-mix(in srgb,var(--line) 45%,transparent); }
      tr.type-heading { display:block; padding:0; }
      tr.type-heading th { display:block; padding:8px 12px; }
      tr td, tr td:last-child, tbody tr + tr td { border:0; padding:0; }
      .source, .peer, .status, .message { grid-column:1/-1; }
      th.source:first-child { padding:6px 12px; background:var(--wash); margin:0 -12px; }
      .peer, .status { padding-top:3px; }
      .lan { grid-column:1/-1; text-align:left; padding-left:23px; }
      .value { font-size:13px; }
      .value small { display:inline; margin-right:4px; font-size:11px; }
      .peer + .value { text-align:left; }
    }
    @container (max-width:420px) {
      .value { font-size:12px; }
      .value small { font-size:11px; }
    }
    @container (max-width:310px) {
      .value small { display:block; margin:0; }
    }
  `;

  customElements.define(tag, ThreadRssiCard);
  window.customCards ??= [];
  window.customCards.push({ type: tag, name: "Thread RSSI", description: "Thread links, signal strength and diagnostics" });
})();
