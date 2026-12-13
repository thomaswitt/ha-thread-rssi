/* Thread RSSI · Lovelace card. All strings from Home Assistant become text nodes. */
(() => {
  const tag = "thread-rssi-card";
  if (customElements.get(tag)) return;

  const en = {
    all: "All", border_routers: "Border routers", issues: "Issues", routers: "Routers",
    sleepy: "Sleepy", router: "Router", border_router: "Border router", leader: "Leader",
    end_device: "End device", reed: "REED", detached: "Detached", unknown: "No reading",
    partial: "Partial", children: "Child links", lanOnly: "LAN only", timeout: "Timeout", offline: "Offline", error: "Read failed", empty: "No neighbour",
    unmeasured: "No reports", reported: "Peer reports", not_polled: "Not polled", cached: "cached", stale: "Expired", unavailable: "Source unavailable",
    good: "Good", fair: "Fair", poor: "Weak", trel: "LAN · TREL",
    device: "Device", peer: "Neighbour", errorRate: "Errors", search: "Search", hint: "Find a device or neighbour",
    sort: "Sort by", weakest: "Weakest first", highest: "Most errors", name: "Name",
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
    all: "Alle", border_routers: "Border Router", issues: "Probleme", routers: "Router",
    sleepy: "Schlafend", router: "Router", border_router: "Border Router", leader: "Leader",
    end_device: "Endgerät", reed: "REED", detached: "Getrennt", unknown: "Kein Messwert",
    partial: "Unvollständig", children: "Endgeräte", lanOnly: "Nur LAN", timeout: "Zeitüberschreitung", offline: "Offline", error: "Lesefehler", empty: "Kein Nachbar",
    unmeasured: "Keine Meldungen", reported: "Nachbarmeldungen", not_polled: "Nicht abgefragt", cached: "gespeichert", stale: "Veraltet", unavailable: "Quelle nicht verfügbar",
    good: "Gut", fair: "Mäßig", poor: "Schwach", trel: "LAN · TREL",
    device: "Gerät", peer: "Nachbar", errorRate: "Fehler", search: "Suchen", hint: "Gerät oder Nachbar suchen",
    sort: "Sortieren nach", weakest: "Schwächste zuerst", highest: "Meiste Fehler", name: "Name",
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
    border_routers: row => [row.role, row.peer_role].includes("border_router"),
    issues: issue,
    routers: row => ["router", "leader"].includes(row.role),
    sleepy: row => row.role === "sleepy",
  };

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
      if (config.mode === "readings" && (config.entity || config.filter)) {
        throw new Error("Readings discovers devices automatically. Remove entity and filter.");
      }
      this.picker = null;
      this.graph = null;
      this.history = null;
      this.graphKey = null;
      this.config = config;
      this.aliases = new Map(Object.entries(config.aliases ?? {})
        .filter(([, label]) => typeof label === "string" && label.trim()));
      this.filter = config.filter ?? "all";
      this.sort = "name";
      this.query = "";
      this.table = null;
      this.sources = null;
      if (this.current) this.hass = this.current;
    }

    set hass(hass) {
      this.current = hass;
      if (!this.config) return;
      const t = (this.config.language ?? hass.language)?.startsWith("de") ? de : en;
      if (this.config.mode === "readings") {
        if (this.graph) this.graph.hass = hass;
        const states = Object.values(hass.states).filter(s =>
          isNode(s) || (s.attributes.thread_rssi === "signal" && !s.attributes.restored));
        if (this.t === t && this.sources?.length === states.length &&
            states.every((s, i) => s === this.sources[i])) return;
        this.sources = states;
        if (!this.picker || this.t !== t) this.buildReadings(t);
        this.t = t;
        return this.renderReadings();
      }
      const id = this.config.entity;
      let sources = id ? [hass.states[id]].filter(Boolean) : Object.values(hass.states).filter(isNode);
      if (this.filter === "coordinators") {
        sources = sources.filter(s => isNode(s) && filters.coordinators(s.attributes));
      }
      if (this.t === t && this.sources?.length === sources.length &&
          sources.every((s, i) => s === this.sources[i])) return;
      this.t = t;
      this.sources = sources;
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
      const rows = sources.flatMap(rowsOf);
      // A router seen only by its peers already has one row per incoming link.
      const incoming = new Set(rows.filter(r => r.peer_role === "border_router").map(r => r.peer));
      this.rows = rows.filter(r => !(["reported", "children"].includes(r.quality) && incoming.has(r.device)))
        .map(r => ({ ...r, device: this.alias(r.device), peer: this.alias(r.peer) }));
      // Keep focus and the user's search when a measurement changes.
      if (!this.table || this.language !== t) this.buildTable();
      this.renderRows();
    }

    alias(name) { return this.aliases.get(name) ?? name; }

    getCardSize() {
      if (this.config.mode === "readings") return this.graph ? 11 : 4;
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
        this.chosenPeer = null;
        this.renderReadings();
      };
      this.neighbours.onchange = () => {
        this.chosenPeer = this.neighbours.value;
        this.renderReadings();
      };
    }

    setOptions(select, options, value, placeholder) {
      const entries = options.length ? options.map(([id, name]) =>
        [id, options.some(([key, label]) => key !== id && label === name) ? name + " · " + id.slice(-6) : name])
        : [["", placeholder]];
      // Avoid interrupting an open dropdown during a background poll.
      if (entries.length !== select.length || entries.some(([id, name], i) =>
        select.options[i].value !== id || select.options[i].text !== name)) {
        select.replaceChildren(...entries.map(([id, name]) => new Option(name, id)));
      }
      select.disabled = !options.length;
      select.value = options.some(([id]) => id === value) ? value : entries[0][0];
      return select.value;
    }

    renderReadings() {
      const t = this.t;
      const nodes = this.sources.filter(isNode);
      const names = nodes.map(s => [s.entity_id, this.alias(s.attributes.device) || s.entity_id]);
      names.sort((a, b) => a[1].localeCompare(b[1]));
      const chosen = this.setOptions(this.picker, names, this.chosen, t.waiting);
      if (this.chosen !== chosen) this.chosenPeer = null;
      this.chosen = chosen;
      const source = nodes.find(s => s.entity_id === chosen);
      const links = source ? rowsOf(source).filter(row => row.peer) : [];
      if (source && !isDown(source) && source.state !== "offline" &&
          ["router", "border_router", "leader"].includes(source.attributes.role)) {
        this.addInbound(links, source, nodes);
      }
      links.sort((a, b) => Number(a.quality === "trel") - Number(b.quality === "trel"));
      this.chosenPeer = this.setOptions(this.neighbours, links.map(l => [l.peer_id ?? l.peer, this.alias(l.peer)]),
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

    addInbound(links, source, nodes) {
      // Some links exist only in the neighbour's table. Swap the two dBm
      // directions, but keep LQI, errors and history tied to that reporter.
      for (const node of nodes) {
        const peer = node.attributes;
        if (node === source || links.some(l => l.peer_id ?
          l.peer_id === peer.thread_rssi_id : l.peer === peer.device)) continue;
        const row = rowsOf(node).find(r => r.peer && (r.peer_id ?
          r.peer_id === source.attributes.thread_rssi_id : r.peer === source.attributes.device));
        if (!row) continue;
        links.push({ ...row, peer: peer.device, peer_id: row.peer_id ? peer.thread_rssi_id : null,
          reportedByPeer: true, child: row.parent, parent: false, next_hop_for: [],
          rssi: row.reverse_rssi, reverse_rssi: row.rssi });
      }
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

    buildTable() {
      const t = this.language = this.t;
      this.counts = el("span", "counts");
      this.counts.setAttribute("aria-live", "polite");
      const heading = el("header", "", el("h2", "", this.config.title ?? "Thread RSSI"), this.counts);
      this.tabs = el("div", "tabs");
      for (const key of new Set(["all", "border_routers", "issues", this.config.filter ?? "all"])) {
        const tab = el("button", "", t[key]);
        tab.dataset.filter = key;
        tab.onclick = () => { this.filter = key; this.renderRows(); };
        this.tabs.append(tab);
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
      for (const key of ["name", "weakest", "highest"]) sort.append(new Option(t[key], key));
      sort.value = this.sort;
      sort.onchange = () => { this.sort = sort.value; this.renderRows(); };
      const headings = [t.device, t.peer, "RSSI · dBm", "LQI", t.errorRate];
      this.table = el("table", "", el("thead", "", el("tr", "", ...headings.map(v => el("th", "", v)))));
      const range = (quality, limits) => el("span", "range", indicator(quality, t[quality]), limits);
      const legend = el("footer", "legend", el("span", "", t.direction),
        el("span", "scale", range("good", "≥ −75"), range("fair", "−85…−76"), range("poor", "< −85")),
        el("span", "", t.help), el("span", "missing", "– " + t.noValue));
      const controls = el("div", "tools", this.tabs, el("div", "fields", search, sort));
      this.mount(el("div", "toolbar", heading, controls), this.table, legend);
    }

    renderRows() {
      const t = this.t;
      for (const tab of this.tabs.children) {
        tab.setAttribute("aria-pressed", String(this.filter === tab.dataset.filter));
      }
      const query = this.query.trim().toLowerCase();
      const rows = this.rows.filter(filters[this.filter]).filter(r =>
        [r.device, r.peer, ...(r.next_hop_for ?? []).map(name => this.alias(name))]
          .some(name => name?.toLowerCase().includes(query)));
      const byName = (a, b) => a.device.localeCompare(b.device) || (b.rssi ?? -200) - (a.rssi ?? -200);
      rows.sort((a, b) => {
        if (this.sort === "weakest") return weakest(a) - weakest(b) || byName(a, b);
        if (this.sort === "highest") return (b.error_rate ?? -1) - (a.error_rate ?? -1) || byName(a, b);
        return byName(a, b);
      });
      // The first row of each group is its worst link in the two diagnostic sorts.
      // Map preserves that ordering even when several devices share a display name.
      const groups = new Map();
      for (const row of rows) {
        if (!groups.has(row.id)) groups.set(row.id, []);
        groups.get(row.id).push(row);
      }
      const devices = !query && this.filter === "all" ? this.sources.length : groups.size;
      this.counts.textContent = t.devices + " " + devices + "  ·  " + t.links + " " + rows.filter(r => r.peer).length;
      this.table.replaceChildren(this.table.tHead, ...Array.from(groups.values(), group => this.renderGroup(group)));
      if (!rows.length) {
        const message = el("td", "message", this.sources.length ? t.none : t.waiting);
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
      const source = el("th", "source", button, el("small", "", r.role_cached ? role + " · " + t.cached : role));
      source.scope = "rowgroup";
      source.rowSpan = group.length;
      if (r.warning) source.append(el("small", "warning " + r.warning, t[r.warning]));
      const body = el("tbody", "", ...group.map(link => this.renderRow(link)));
      body.firstChild.prepend(source);
      body.onclick = () => this.moreInfo(r.id);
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
    header, .tools, .tabs, .fields, .label, .scale { display:flex; align-items:center; gap:10px; }
    header, .tools { justify-content:space-between; flex-wrap:wrap; padding:12px 16px 0; }
    h2 { line-height:1.25; font-size:18px; font-weight:550; letter-spacing:-.4px; margin:0; overflow-wrap:anywhere; }
    .counts, small, th, .legend { color:var(--muted); font-size:12px; font-weight:400; }
    .tools { padding:8px 16px 10px; font-size:13px; }
    .tabs { gap:4px; flex-wrap:wrap; }
    .tabs button { border-radius:20px; padding:6px 11px; }
    .tabs button[aria-pressed=true] { color:color-mix(in srgb,var(--accent) 66%,currentColor);
      font-weight:600; background:color-mix(in srgb,var(--accent) 12%,transparent); }
    .fields { flex:1 1 270px; max-width:360px; gap:6px; }
    input, select { border-radius:9px; background:var(--wash); padding:6px 8px; height:32px; }
    input { flex:1; width:0; }
    input::placeholder { color:var(--muted); }
    select { max-width:46%; }
    option { color:var(--primary-text-color); background:var(--card-background-color); }
    @container (min-width:880px) {
      .toolbar { display:flex; align-items:center; padding:10px 16px; gap:24px; }
      .toolbar header { padding:0; display:block; max-width:32%; }
      .tools { padding:0; flex:1; }
    }
    table { line-height:19px; border-collapse:collapse; width:100%; table-layout:fixed; text-align:left; }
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
    tbody:hover .source { background:var(--wash); }
    .reading:hover, .reading:focus-within, .tabs button:hover, .metric:hover { background:var(--wash); }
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
    .legend { display:flex; flex-wrap:wrap; align-items:center; gap:5px 20px; padding:10px 18px; line-height:1.4; }
    .legend .scale { gap:6px 14px; flex-wrap:wrap; }
    .range, .missing { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .range .signal { transform:scale(.8); }
    .observed { color:var(--muted); font-size:12px; margin:4px 16px 10px; }
    .coordinator { width:100%; text-align:left; display:grid; grid-template-columns:3fr 2fr; align-items:center;
      padding:9px 16px; gap:10px; border-top:1px solid var(--line); overflow-wrap:anywhere; }
    .coordinator strong { font-weight:550; }
    .reading-value { text-align:right; font-variant-numeric:tabular-nums; }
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
      header, .tools { padding-left:12px; padding-right:12px; gap:5px; }
      .label { gap:6px; }
      .label .signal { margin-top:.5px; }
      .legend { padding:9px 12px; gap:5px 12px; font-size:11.5px; }
      .source small, .peer small { margin-left:6px; }
      .peer .route { margin-left:0; }
      .observed { margin-inline:12px; }
      .coordinator { padding:9px 12px; }
      .fields { max-width:none; flex-basis:100%; }
      .tabs button { padding:6px 8px; }
      table, tbody { display:block; font-size:13px; line-height:17px; }
      thead { display:none; }
      tbody { border-bottom:0; }
      tbody:last-child { border-bottom:1px solid var(--line); }
      tr { display:grid; grid-template-columns:2fr 1fr 1fr; gap:3px 4px; align-items:center;
        padding:0 12px 6px; }
      tr + tr { border-top:1px solid color-mix(in srgb,var(--line) 45%,transparent); }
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
      .tabs { gap:0; }
      .tabs button { padding:6px; }
    }
    @container (max-width:310px) {
      .value small { display:block; margin:0; }
    }
  `;

  customElements.define(tag, ThreadRssiCard);
  window.customCards ??= [];
  window.customCards.push({ type: tag, name: "Thread RSSI", description: "Thread links, signal strength and diagnostics" });
})();
