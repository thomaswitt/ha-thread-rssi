/* Thread RSSI · Lovelace card. All strings from Home Assistant become text nodes. */
(() => {
  const tag = "thread-rssi-card";
  if (customElements.get(tag)) return;

  const en = {
    all: "All", border_routers: "Border routers", issues: "Issues", routers: "Routers",
    sleepy: "Sleepy", router: "Router", border_router: "Border router", leader: "Leader",
    end_device: "End device", reed: "REED", detached: "Detached", unknown: "No reading",
    timeout: "Timeout", offline: "Offline", error: "Read failed", empty: "No neighbour",
    unmeasured: "Local table not measured", not_polled: "Not polled", cached: "cached", stale: "Expired", unavailable: "Source unavailable",
    good: "Good", fair: "Fair", poor: "Weak", trel: "LAN · TREL",
    device: "Device", peer: "Neighbour", errorRate: "Errors", search: "Search", hint: "Find a device or neighbour",
    sort: "Sort by", weakest: "Weakest first", highest: "Most errors", name: "Name",
    devices: "Devices", links: "Links", none: "No matches", waiting: "No Thread RSSI sensors found",
    direction: "dBm at device / at neighbour", more: "Show details",
    radio: "Radio neighbours", noRouters: "No border routers found",
    observed: "Weakest measured signal, including reports from neighbours. Some links are measured in only one direction.",
    help: "The weaker direction sets the colour. A dash means no value. TREL uses the LAN.",
  };
  const de = {
    all: "Alle", border_routers: "Border Router", issues: "Probleme", routers: "Router",
    sleepy: "Schlafend", router: "Router", border_router: "Border Router", leader: "Leader",
    end_device: "Endgerät", reed: "REED", detached: "Getrennt", unknown: "Kein Messwert",
    timeout: "Zeitüberschreitung", offline: "Offline", error: "Lesefehler", empty: "Kein Nachbar",
    unmeasured: "Lokale Tabelle nicht gemessen", not_polled: "Nicht abgefragt", cached: "gespeichert", stale: "Veraltet", unavailable: "Quelle nicht verfügbar",
    good: "Gut", fair: "Mäßig", poor: "Schwach", trel: "LAN · TREL",
    device: "Gerät", peer: "Nachbar", errorRate: "Fehler", search: "Suchen", hint: "Gerät oder Nachbar suchen",
    sort: "Sortieren nach", weakest: "Schwächste zuerst", highest: "Meiste Fehler", name: "Name",
    devices: "Geräte", links: "Verbindungen", none: "Keine Treffer", waiting: "Keine Thread-RSSI-Sensoren gefunden",
    direction: "dBm am Gerät / am Nachbarn", more: "Details anzeigen",
    radio: "Funknachbarn", noRouters: "Keine Border Router gefunden",
    observed: "Schwächstes gemessenes Signal einschließlich der Meldungen von Nachbarn. Einige Verbindungen sind nur einseitig messbar.",
    help: "Die schwächere Richtung bestimmt die Farbe. Ein Strich bedeutet, dass der Wert fehlt. TREL nutzt das LAN.",
  };

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  const isNode = state => state.attributes.thread_rssi === "node" && !state.attributes.restored;
  const isDown = state => ["unavailable", "source_down"].includes(state.state);
  const issue = row => ["fair", "poor", "timeout", "error", "offline", "stale", "unavailable", "not_polled"].includes(row.quality);
  const filters = {
    all: () => true,
    coordinators: row => row.role === "border_router",
    border_routers: row => [row.role, row.peer_role].includes("border_router"),
    issues: issue,
    routers: row => ["router", "leader"].includes(row.role),
    sleepy: row => row.role === "sleepy",
  };

  function rowsOf(state) {
    const { device, role, role_cached, links, status } = state.attributes;
    const base = { id: state.entity_id, device: device || state.attributes.friendly_name || state.entity_id, role, role_cached };
    if (isDown(state)) return [{ ...base, quality: "unavailable" }];
    if (!links?.length || status !== "ok") {
      return [{ ...base, quality: status === "ok" ? "empty" : status || "unknown" }];
    }
    return links.map(link => ({ ...base, ...link }));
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
      this.config = config;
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
      const t = hass.language?.startsWith("de") ? de : en;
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
        const value = state && state.state !== "unavailable"
          ? (hass.formatEntityState?.(state) ?? [state.state, state.attributes.unit_of_measurement].join(" "))
          : t.unavailable;
        const button = el("button", "metric",
          el("span", "", this.config.title ?? state?.attributes.friendly_name ?? id),
          el("strong", "", value));
        button.disabled = !state;
        button.onclick = () => this.moreInfo(id);
        this.table = null;
        this.mount(button);
        return;
      }
      this.rows = sources.flatMap(rowsOf);
      // Keep focus and the user's search when a measurement changes.
      if (!this.table || this.language !== t) this.buildTable();
      this.renderRows();
    }

    getCardSize() {
      if (this.filter === "coordinators") return 2 + (this.sources?.length ?? 0);
      return this.table ? 3 + this.body.childElementCount : 2;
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

    renderCoordinators() {
      const t = this.t;
      const title = el("header", "", el("h2", "", this.config.title ?? t.border_routers));
      if (!this.sources.length) return this.mount(title, el("div", "message", t.noRouters));
      const rows = this.sources.map(state => {
        const a = state.attributes;
        const down = isDown(state);
        const status = down ? "unavailable" : a.status;
        const name = el("span", "", el("strong", "", a.device));
        if (!down) {
          const trel = a.trel_count ? " · TREL " + a.trel_count : "";
          name.append(el("small", "", t.radio + " " + a.radio_neighbors + trel));
        }
        if (status !== "ok") name.append(el("small", status, t[status] || t.unknown));
        const value = el("span", "reading-value", t.unknown);
        if (!down && Number.isFinite(a.weakest_rssi)) {
          value.replaceChildren(el("strong", "", a.weakest_rssi + " dBm"), el("small", "", a.weakest_peer ?? "–"));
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
      this.body = el("tbody");
      this.table = el("table", "",
        el("thead", "", el("tr", "", ...[t.device, t.peer, "RSSI · dBm", "LQI", t.errorRate].map(v => el("th", "", v)))),
        this.body);
      const legend = el("details", "", el("summary", "", t.direction),
        el("div", "scale", indicator("good", t.good), "≥ −75", indicator("fair", t.fair), "−85…−76", indicator("poor", t.poor), "< −85"),
        t.help);
      this.mount(heading, el("div", "tools", this.tabs, el("div", "fields", search, sort)), this.table, legend);
    }

    renderRows() {
      const t = this.t;
      for (const tab of this.tabs.children) {
        tab.setAttribute("aria-pressed", String(this.filter === tab.dataset.filter));
      }
      const query = this.query.trim().toLowerCase();
      const rows = this.rows.filter(filters[this.filter]).filter(r =>
        [r.device, r.peer].some(name => name?.toLowerCase().includes(query)));
      const byName = (a, b) => a.device.localeCompare(b.device) || (b.rssi ?? -200) - (a.rssi ?? -200);
      rows.sort((a, b) => {
        if (this.sort === "weakest") return weakest(a) - weakest(b) || byName(a, b);
        if (this.sort === "highest") return (b.error_rate ?? -1) - (a.error_rate ?? -1) || byName(a, b);
        return byName(a, b);
      });
      const devices = new Set(rows.map(r => r.id)).size;
      this.counts.textContent = t.devices + " " + devices + "  ·  " + t.links + " " + rows.filter(r => r.peer).length;
      this.body.replaceChildren(...rows.map(row => this.renderRow(row)));
      if (!rows.length) {
        const message = el("td", "message", this.sources.length ? t.none : t.waiting);
        message.colSpan = 5;
        this.body.append(el("tr", "", message));
      }
    }

    renderRow(r) {
      const t = this.t;
      const button = el("button", "device", r.device);
      button.title = t.more;
      const role = r.role === "unknown" ? "–" : t[r.role] || r.role || "–";
      const row = el("tr", "reading",
        el("td", "source", el("div", "label", indicator(r.quality, t[r.quality] || t.unknown),
          el("div", "", button, el("small", "", r.role_cached ? role + " · " + t.cached : role)))));
      row.onclick = () => this.moreInfo(r.id);
      if (!r.peer) {
        const status = el("td", "status " + r.quality, t[r.quality] || t.unknown);
        status.colSpan = 4;
        row.append(status);
        return row;
      }
      const peer = el("td", "peer", r.peer);
      if (r.peer_role && r.peer_role !== "unknown") peer.append(el("small", "", t[r.peer_role] || r.peer_role));
      row.append(peer);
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
    button, summary, select, .reading { cursor:pointer; }
    button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible { outline:2px solid var(--accent); }
    header, .tools, .tabs, .fields, .label, .scale { display:flex; align-items:center; gap:10px; }
    header, .tools { justify-content:space-between; flex-wrap:wrap; padding:18px 18px 0; }
    h2 { font-size:20px; font-weight:550; letter-spacing:-.4px; margin:0; overflow-wrap:anywhere; }
    .counts, small, th, details { color:var(--muted); font-size:12px; font-weight:400; }
    .tools { padding:14px 18px; font-size:13px; }
    .tabs { gap:4px; flex-wrap:wrap; }
    .tabs button { border-radius:20px; padding:8px 11px; }
    .tabs button[aria-pressed=true] { color:color-mix(in srgb,var(--accent) 66%,currentColor);
      font-weight:600; background:color-mix(in srgb,var(--accent) 12%,transparent); }
    .fields { flex:1 1 270px; max-width:440px; gap:6px; }
    input, select { border-radius:9px; background:var(--wash); padding:8px; height:36px; }
    input { flex:1; width:0; }
    input::placeholder { color:var(--muted); }
    select { max-width:46%; }
    option { color:var(--primary-text-color); background:var(--card-background-color); }
    table { border-collapse:collapse; width:100%; table-layout:fixed; text-align:left; }
    th, td { padding:10px 6px; border-bottom:1px solid var(--line); overflow-wrap:anywhere; }
    th { background:var(--wash); border-top:1px solid var(--line); }
    th:first-child, td:first-child { padding-left:18px; }
    th:last-child, td:last-child { padding-right:18px; }
    th:nth-child(3) { width:116px; }
    th:nth-child(4) { width:48px; }
    th:nth-child(5) { width:72px; }
    th:nth-child(n+3), .value, .lan { text-align:right; font-variant-numeric:tabular-nums; }
    .reading:hover, .reading:focus-within, .tabs button:hover, .metric:hover { background:var(--wash); }
    .device { text-align:left; overflow-wrap:anywhere; font-weight:550; }
    small { display:block; margin-top:2px; }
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
    .poor, .timeout, .error, .stale { color:color-mix(in srgb,var(--error-color,#c63632) 76%,currentColor); }
    details { padding:14px 18px; line-height:1.55; }
    .scale { margin:10px 0; flex-wrap:wrap; }
    .observed { color:var(--muted); font-size:12px; margin:6px 18px 14px; }
    .coordinator { width:100%; text-align:left; display:grid; grid-template-columns:3fr 2fr; align-items:center;
      padding:12px 18px; gap:10px; border-top:1px solid var(--line); overflow-wrap:anywhere; }
    .coordinator strong { font-weight:550; }
    .reading-value { text-align:right; font-variant-numeric:tabular-nums; }
    .metric { display:block; width:100%; text-align:left; padding:18px; overflow-wrap:anywhere; }
    .metric span { color:var(--muted); }
    .metric strong { display:block; font-size:30px; font-weight:500; margin-top:6px; }
    @container (max-width:620px) {
      header, .tools { padding-left:14px; padding-right:14px; gap:8px; }
      .fields { max-width:none; flex-basis:100%; }
      .tabs button { padding:8px; }
      table, tbody { display:block; }
      thead { display:none; }
      tr { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px 6px;
        padding:14px; border-bottom:1px solid var(--line); align-items:center; }
      tr:first-child { border-top:1px solid var(--line); }
      tr td, tr td:first-child, tr td:last-child { border:0; padding:0; }
      .source, .peer, .status, .value:nth-child(3) { grid-column:span 2; }
      .peer, .status { text-align:right; }
      .message, .lan { grid-column:1/-1; text-align:center; }
      .value { font-size:13px; }
      .value small { display:inline; margin-right:4px; font-size:11px; }
      .value:nth-child(3) { text-align:left; }
    }
    @container (max-width:420px) {
      .value small { display:block; margin:0 0 2px; }
      .tabs { gap:0; }
      .tabs button { padding:8px 6px; }
    }
  `;

  customElements.define(tag, ThreadRssiCard);
  window.customCards ??= [];
  window.customCards.push({ type: tag, name: "Thread RSSI", description: "Thread links, signal strength and diagnostics" });
})();
