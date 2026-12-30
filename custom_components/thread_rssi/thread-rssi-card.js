/* Thread RSSI · Lovelace card. All strings from Home Assistant become text nodes. */
(() => {
  const tag = "thread-rssi-card";
  if (customElements.get(tag)) return;

  const en = {
    border_routers: "Border routers", issues: "Issues", issuesHint: "Show only devices with issues",
    noIssues: "No issues found", routerRx: "At router",
    connected: "Child devices", otherRadio: "Other radio neighbours", online: "Online", minimum: "Weakest",
    sleepy: "Sleepy", router: "Router", border_router: "Border router", leader: "Leader",
    end_device: "End device", reed: "Router-capable end device", detached: "Detached", unknown: "No reading",
    partial: "Partial", children: "Child links", lanOnly: "Local network only", timeout: "Timeout", offline: "Offline", error: "Read failed", empty: "No neighbour",
    unmeasured: "No reports", reported: "Peer reports", not_polled: "Not polled", cached: "cached", stale: "Expired", unavailable: "Source unavailable",
    unsupported: "No neighbour table",
    good: "Good", fair: "Fair", poor: "Weak", trel: "Local network", signal: "Signal", linkQuality: "Link quality",
    device: "Device", peer: "Neighbour", errorRate: "Errors", search: "Search", hint: "Find a device or neighbour",
    sort: "Sort by", type: "Type", weakest: "Weakest first", highest: "Most errors", name: "Name",
    types: { border_router: "Border routers", repeater: "Repeaters", blind: "Blinds",
      smoke_detector: "Smoke detectors", other: "Other devices" },
    devices: "Devices", links: "Links", none: "No matches", waiting: "No Thread RSSI sensors found",
    received: "Signal received (dBm)", deviceRx: "At device", peerRx: "At neighbour", more: "Show details",
    parent: "Parent", nextHop: "Likely hop to",
    routeHint: "Estimated from the routing table. Actual packet paths can vary. Router numbers can change and are unique only within a Thread partition.",
    radio: "Radio neighbours",
    noRouters: "No border routers found. If your OTBR runs separately, add its REST API URL in Home Assistant’s OpenThread Border Router integration. Check again after the next poll.",
    observed: "Weakest measured signal, including reports from neighbours. Some links are measured in only one direction.",
    help: "Bars show the lower reading (−79 is weaker than −58).", noValue: "No value",
    readings: "Readings", atDevice: "Signal at device", atPeer: "Signal at neighbour",
    child: "Child", atChild: "at child", atNeighbour: "at neighbour", history: "Signal history · 24 h",
    follows: "History follows the end device across parent changes.",
    mesh: "Mesh", unknownNeighbour: "Unknown neighbour", unnamed: "Device", unassigned: "Unassigned",
    unknownRole: "Unknown role", threadRouter: "Thread router", ambiguous: "ambiguous",
    devicePage: "Open device", statusPage: "Open status sensor", original: "Home Assistant name",
    unconfirmed: "Unconfirmed", parentOnly: "Reported by router only", oneSided: "One-sided",
    conflict: "Reports disagree", lost: "Link no longer reported", switchSide: "Switch endpoint",
    focusIssues: "Highlight issues", close: "Close", showHistory: "View signal history",
    receiver: "Receiver", atEnd: "Each colour shows the signal at the receiver", reports: "Reports",
    coverage: "Only reported links are shown. Spacing does not indicate distance.",
    likely: "Likely first hop towards", offlineCount: "offline", deviceCount: "devices", singleDevice: "device", linkCount: "links", singleLink: "link", singleChild: "child device",
    noHistory: "Signal history unavailable", noRadio: "Local network connection without radio readings",
  };
  const de = {
    border_routers: "Border Router", issues: "Probleme", issuesHint: "Nur Geräte mit Problemen anzeigen",
    noIssues: "Keine Probleme gefunden", routerRx: "Am Router",
    connected: "Endgeräte", otherRadio: "Weitere Funknachbarn", online: "Online", minimum: "Schwächstes Signal",
    sleepy: "Schlafend", router: "Router", border_router: "Border Router", leader: "Leader",
    end_device: "Endgerät", reed: "Routerfähiges Endgerät", detached: "Getrennt", unknown: "Kein Messwert",
    partial: "Unvollständig", children: "Endgeräte", lanOnly: "Nur lokales Netzwerk", timeout: "Zeitüberschreitung", offline: "Offline", error: "Lesefehler", empty: "Kein Nachbar",
    unmeasured: "Keine Meldungen", reported: "Nachbarmeldungen", not_polled: "Nicht abgefragt", cached: "gespeichert", stale: "Veraltet", unavailable: "Quelle nicht verfügbar",
    unsupported: "Keine Nachbartabelle",
    good: "Gut", fair: "Mäßig", poor: "Schwach", trel: "Lokales Netzwerk", signal: "Signal", linkQuality: "Verbindungsqualität",
    device: "Gerät", peer: "Nachbar", errorRate: "Fehler", search: "Suchen", hint: "Gerät oder Nachbar suchen",
    sort: "Sortieren nach", type: "Typ", weakest: "Schwächste zuerst", highest: "Meiste Fehler", name: "Name",
    types: { border_router: "Border Router", repeater: "Repeater", blind: "Jalousien",
      smoke_detector: "Rauchmelder", other: "Weitere Geräte" },
    devices: "Geräte", links: "Verbindungen", none: "Keine Treffer", waiting: "Keine Thread-RSSI-Sensoren gefunden",
    received: "Empfangssignal (dBm)", deviceRx: "Am Gerät", peerRx: "Am Nachbarn", more: "Details anzeigen",
    parent: "Parent", nextHop: "Vermutlicher Hop zu",
    routeHint: "Aus der Routingtabelle abgeleitet. Einzelne Pakete können andere Wege nehmen. Router-Nummern können sich ändern und sind nur innerhalb einer Thread-Partition eindeutig.",
    radio: "Funknachbarn",
    noRouters: "Keine Border Router gefunden. Läuft dein OTBR separat, trage seine REST-API-URL in der Home-Assistant-Integration „OpenThread Border Router“ ein. Prüfe die Anzeige nach der nächsten Abfrage.",
    observed: "Schwächstes gemessenes Signal einschließlich der Meldungen von Nachbarn. Einige Verbindungen sind nur einseitig messbar.",
    help: "Die Balken zeigen den niedrigeren Wert (−79 ist schwächer als −58).", noValue: "Kein Wert",
    readings: "Messwerte", atDevice: "Signal am Gerät", atPeer: "Signal am Nachbarn",
    child: "Endgerät", atChild: "am Endgerät", atNeighbour: "am Nachbarn", history: "Signalverlauf · 24 h",
    follows: "Der Verlauf folgt dem Endgerät bei einem Wechsel des Parents.",
    mesh: "Mesh", unknownNeighbour: "Unbekannter Nachbar", unnamed: "Gerät", unassigned: "Nicht zugeordnet",
    unknownRole: "Unbekannte Rolle", threadRouter: "Thread-Router", ambiguous: "mehrdeutig",
    devicePage: "Gerät öffnen", statusPage: "Statussensor öffnen", original: "Name in Home Assistant",
    unconfirmed: "Unbestätigt", parentOnly: "Nur vom Router gemeldet", oneSided: "Einseitig",
    conflict: "Abweichende Messungen", lost: "Verbindung nicht mehr gemeldet", switchSide: "Seite wechseln",
    focusIssues: "Probleme hervorheben", close: "Schließen", showHistory: "Signalverlauf anzeigen",
    receiver: "Empfänger", atEnd: "Die Farbe zeigt die Signalstärke beim Empfänger", reports: "Meldungen",
    coverage: "Nur gemeldete Verbindungen. Abstände entsprechen keiner Entfernung.",
    likely: "Vermutlicher erster Hop zu", offlineCount: "offline", deviceCount: "Geräte", singleDevice: "Gerät", linkCount: "Verbindungen", singleLink: "Verbindung", singleChild: "Endgerät",
    noHistory: "Signalverlauf nicht verfügbar", noRadio: "Lokales Netzwerk ohne Funkwerte",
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
    const { device, role, role_cached, links, router_id } = state.attributes;
    const status = statusOf(state);
    const base = { id: state.entity_id, device: device || state.attributes.friendly_name || state.entity_id, role, role_cached };
    if (!isDown(state) && Number.isInteger(router_id) && router_id >= 0 && router_id <= 62) {
      base.routerLabel = "Router " + router_id;
    }
    if (links?.length && (status === "ok" || status === "unsupported")) {
      return links.map(link => ({ ...base, ...link }));
    }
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

  function signalQuality(dbm) {
    if (!Number.isFinite(dbm)) return "unknown";
    return dbm >= -75 ? "good" : dbm >= -85 ? "fair" : "poor";
  }

  const validId = id => typeof id === "string" && id.trim().length > 0;
  const publicName = value => validId(value) && !/^\? [0-9a-f]{16}$/i.test(value) ? value : null;

  // Use one display name per identity across views, including neighbours without a status sensor.
  function displayNames(sources, aliases, t, hass) {
    const labels = new Map(), counts = new Map(), rawNames = new Map();
    const label = name => publicName(aliases.get(name) ?? name) ?? t.unknownNeighbour;
    const full = (name, area) => area ? name + " · " + area : name;
    function add(id, raw, entityId) {
      if (!validId(id) || labels.has(id)) return;
      const entity = hass.entities?.[entityId];
      const device = hass.devices?.[entity?.device_id];
      const areaId = entity?.area_id ?? device?.area_id ?? hass.devices?.[device?.parent_device_id]?.area_id;
      const area = hass.areas?.[areaId]?.name;
      const registered = device?.name_by_user || device?.name;
      // Only remove the integration's duplicate suffix when the registry confirms the original.
      const suffix = raw?.match(/ · #\d+$/)?.[0];
      const numbered = suffix && registered && raw === registered + suffix;
      const original = numbered ? registered : raw;
      const name = aliases.has(raw) ? label(raw) : label(original);
      const base = full(name, area);
      labels.set(id, { name, area, base, original: publicName(original), suffix: numbered ? suffix : "" });
      counts.set(base, (counts.get(base) ?? 0) + 1);
      const key = label(raw);
      rawNames.set(key, rawNames.has(key) ? null : id);
    }
    for (const { entity_id, attributes: a } of sources) {
      add(a.thread_rssi_id, a.device || a.friendly_name || t.unnamed, entity_id);
    }
    for (const source of sources) {
      for (const { peer, peer_id } of rowsOf(source)) add(peer_id, peer);
    }
    const reserved = new Set(counts.keys()), numbers = new Map();
    for (const id of [...labels.keys()].sort()) {
      const item = labels.get(id);
      const { name, base, area, suffix } = item;
      const duplicate = counts.get(base) > 1;
      const keepNumber = suffix && (!area || duplicate);
      if (keepNumber && !reserved.has(full(name + suffix, area))) {
        item.name += suffix;
      } else if (duplicate || name === t.unknownNeighbour) {
        let n = numbers.get(base) ?? 0;
        do { item.name = name + " · " + ++n; } while (reserved.has(full(item.name, area)));
        numbers.set(base, n);
      }
      item.display = full(item.name, area);
      reserved.add(item.display);
    }
    function get(id, name) {
      if (labels.has(id)) return labels.get(id).display;
      if (!name) return name;
      const base = label(name);
      // Older reports have names only. A missing ID cannot refer to an existing namesake.
      if (!rawNames.has(base)) return base;
      const match = rawNames.get(base);
      return !validId(id) && match ? labels.get(match).display : base + " (" + t.ambiguous + ")";
    }
    return {
      get, labels,
      targets: link => (link.next_hop_for ?? []).map((name, i) => get(link.next_hop_ids?.[i], name)),
    };
  }

  const roleName = (role, t) => role && role !== "unknown" && Object.hasOwn(t, role) ? t[role] : t.unknownRole;

  function buildMeshModel(sources, devices, names, t) {
    const nodes = new Map(), edges = new Map();
    let sourceDown = false, reports = 0;
    sources.forEach((state, index) => {
      const { thread_rssi_id: id, role, role_cached } = state.attributes;
      if (!isNode(state) || !validId(id) || nodes.has(id)) return;
      const { device, type } = devices[index];
      const status = statusOf(state);
      sourceDown ||= state.state === "source_down" || status === "source_down";
      nodes.set(id, {
        id, entityId: state.entity_id, type, role, role_cached, status,
        device, label: names.labels.get(id),
        issue: issue({ quality: status }), edges: [],
      });
    });
    sourceDown ||= nodes.size > 0 && [...nodes.values()].every(n => n.status === "unavailable");

    // Collect real observations only. Readings also creates rows for the opposite endpoint.
    for (const state of sources) {
      const id = state.attributes.thread_rssi_id;
      if (!nodes.has(id) || nodes.get(id).entityId !== state.entity_id || !isNode(state)) continue;
      for (const row of rowsOf(state)) {
        const peer = row.peer_id;
        if (!validId(peer) || peer === id) continue;
        if (!nodes.has(peer)) nodes.set(peer, {
          id: peer, entityId: null, device: names.get(peer, row.peer) || t.unknownNeighbour,
          label: names.labels.get(peer), role: row.peer_role || "unknown",
          type: row.peer_role === "border_router" ? "border_router" : "other",
          role_cached: false, status: null, issue: false, edges: [],
        });
        const [a, b] = [id, peer].sort();
        const key = JSON.stringify([a, b]);
        if (!edges.has(key)) edges.set(key, {
          key, a, b, reports: new Map(), rssi: new Map(), hints: new Map(),
          child: null, parentOnly: false, conflict: false,
        });
        edges.get(key).reports.set(id, row);
      }
    }

    for (const edge of edges.values()) {
      const { a, b } = edge;
      const rows = [...edge.reports.values()];
      reports += rows.length;
      const lan = rows.some(row => row.quality === "trel");
      let minimum = Infinity;
      for (const [id, peer] of [[a, b], [b, a]]) {
        const own = edge.reports.get(id);
        const local = own?.rssi, remote = edge.reports.get(peer)?.reverse_rssi;
        // RSSI belongs to the receiver. LQI and errors stay on their original report.
        const signal = lan ? null : [local, remote].find(Number.isFinite) ?? null;
        edge.rssi.set(id, signal);
        if (signal != null) minimum = Math.min(minimum, signal);
        if (!lan && Number.isFinite(local) && Number.isFinite(remote) && local !== remote) edge.conflict = true;
        if (!lan && Array.isArray(own?.next_hop_for) && own.next_hop_for.length) {
          edge.hints.set(id, names.targets(own));
        }
      }
      edge.quality = lan ? "trel" : signalQuality(minimum);
      // A missed poll belongs to its device. Only signal problems affect both endpoints.
      edge.issue = edge.conflict || issue(edge);
      for (const id of [a, b]) {
        const node = nodes.get(id);
        node.edges.push(edge);
        node.issue ||= edge.issue;
      }
    }

    for (const [id, node] of nodes) {
      if (!["sleepy", "end_device", "reed", "unknown"].includes(node.role)) continue;
      const parents = node.edges.filter(e => e.quality !== "trel" && e.reports.get(id)?.parent === true);
      if (parents.length !== 1) continue;
      const edge = parents[0], row = edge.reports.get(id);
      if (edge.reports.get(row.peer_id)?.parent) continue;
      edge.child = id;
      edge.parentOnly = Boolean((row.warning || node.status === "unsupported") &&
        row.rssi == null && Number.isFinite(row.reverse_rssi));
    }
    return { nodes, edges, reports, sourceDown };
  }

  const otherEnd = (edge, id) => edge.a === id ? edge.b : edge.a;
  const isRouter = node => ["border_router", "router", "leader"].includes(node.role) || (!node.entityId && node.role === "unknown");
  const meshOrder = (a, b) => compareDevices(a, b, "type") || compare(a.id, b.id);

  function layoutMesh({ nodes, edges }, previous, width) {
    const all = [...nodes.values()];
    const routers = all.filter(isRouter).sort(meshOrder);
    const groups = new Map(routers.map(n => [n.id, []]));
    const attachments = new Map(), slots = new Map(), loose = [];
    for (const node of all.filter(n => !isRouter(n)).sort(meshOrder)) {
      const confirmed = node.edges.find(e => e.child === node.id);
      const only = node.edges.length === 1 && node.edges[0].quality !== "trel" &&
        ["sleepy", "end_device", "reed"].includes(node.role) ? node.edges[0] : null;
      const link = confirmed || only;
      const parent = link ? otherEnd(link, node.id) : !node.edges.length && previous.get(node.id);
      if (!groups.has(parent)) {
        loose.push(node);
        continue;
      }
      // A missed poll may retain a slot, never a measurement or a parent claim.
      slots.set(node.id, parent);
      groups.get(parent).push(node);
      if (link) attachments.set(node.id, link);
    }

    const order = new Map(routers.map((node, i) => [node.id, i]));
    const arcs = [], extra = [];
    for (const edge of edges.values()) {
      if (attachments.get(edge.a) === edge || attachments.get(edge.b) === edge) continue;
      const a = order.get(edge.a), b = order.get(edge.b);
      if (a == null || b == null) extra.push(edge);
      else arcs.push({ edge, start: Math.min(a, b), end: Math.max(a, b) });
    }
    // Equal intervals share neither a track nor an anchor. Signal changes cannot reorder them.
    const lanes = [];
    arcs.sort((a, b) => (a.end - a.start) - (b.end - b.start) || a.start - b.start);
    for (const arc of arcs) {
      let lane = lanes.findIndex(items => items.every(o => o.end < arc.start || o.start > arc.end));
      if (lane < 0) lane = lanes.push([]) - 1;
      lanes[lane].push(arc);
      arc.lane = lane;
    }
    const compact = width < Math.max(600, routers.length * 144);
    const gap = compact ? 15 : 25;
    const gutter = lanes.length ? 18 + lanes.length * gap : 0;
    const dense = compact && width - gutter < 200;
    return { routers, groups, slots, attachments, loose, arcs, extra, compact, dense, gap,
      gutter: dense ? Math.max(24, width - 200) : gutter };
  }

  function reconcile(parent, children) {
    const keep = new Set(children);
    for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
    children.forEach((child, i) => {
      if (parent.children[i] !== child) parent.insertBefore(child, parent.children[i] ?? null);
    });
  }

  function svg(tag, attrs = {}) {
    const item = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value);
    return item;
  }

  function meshIcon(icon) {
    const item = el("ha-icon");
    item.setAttribute("icon", "mdi:" + icon);
    item.setAttribute("aria-hidden", "true");
    return item;
  }

  function meshAction(name, title, action, ...content) {
    const button = el("button", name, ...content);
    button.title = title;
    button.setAttribute("aria-label", title);
    button.onclick = action;
    return button;
  }

  class MeshView {
    constructor(card) {
      this.card = card;
      const t = this.t = card.t;
      this.buttons = new Map();
      this.groups = new Map();
      this.expanded = new Map();
      this.lines = new Map();
      this.peers = new Map();
      this.summary = el("span", "counts mesh-summary");
      this.issues = meshAction("mesh-issues issue-toggle", t.focusIssues, () => {
        if (this.selected) this.close(false);
        this.onlyIssues = !this.onlyIssues;
        this.highlight();
      }, t.issues, el("span", "issue-count"));
      const toolbar = el("div", "toolbar",
        el("header", "", el("h2", "", card.config.title ?? t.mesh), this.summary), this.issues);
      const legend = card.legend(t.atEnd);
      legend.querySelector(".help").remove();
      legend.querySelector(".missing").replaceChildren(el("i"), t.unknown);
      legend.append(el("span", "mesh-lan", el("i"), t.trel));
      this.notice = el("div", "message");
      this.notice.setAttribute("role", "status");
      this.grid = el("div", "mesh-grid");
      this.orphans = el("div", "mesh-loose");
      this.wires = svg("svg", { class: "mesh-wires", "aria-hidden": true });
      this.canvas = el("div", "mesh-canvas", this.grid, el("div", "mesh-unassigned",
        el("strong", "", t.unassigned), this.orphans), this.wires);
      this.makeInspector();
      this.root = el("div", "mesh", toolbar, legend, this.notice, el("div", "mesh-frame", this.canvas, this.inspector), el("div", "mesh-note", t.coverage));
      this.tip = el("div", "mesh-tip");
      this.tip.setAttribute("role", "tooltip");
      this.tip.hidden = true;
      this.root.append(this.tip);
      this.root.onkeydown = event => {
        if (event.key !== "Escape") return;
        if (!this.tip.hidden) this.hideTip();
        else if (this.selected) this.close();
      };
      card.mount(this.root);
      this.observer = new ResizeObserver(() => {
        if (this.width !== this.canvas.clientWidth) this.schedule();
      });
    }

    connect() {
      this.observer.observe(this.canvas);
      this.schedule();
    }

    disconnect() {
      this.hideTip();
      this.observer.disconnect();
      cancelAnimationFrame(this.frame);
      this.frame = null;
      this.resetHistory();
    }

    update(nodes) {
      this.pending = nodes;
      this.schedule();
    }

    schedule() {
      if (this.frame == null && this.card.isConnected) this.frame = requestAnimationFrame(() => {
        this.frame = null;
        if (this.pending) {
          const nodes = this.pending;
          this.pending = null;
          this.model = buildMeshModel(nodes, this.card.deviceList(nodes), this.card.names, this.t);
        }
        if (this.model) this.render();
      });
    }

    render() {
      this.hideTip();
      const t = this.t, { nodes, edges, sourceDown, reports } = this.model;
      const known = [...nodes.values()].filter(n => n.entityId);
      const offline = known.filter(n => n.status === "offline").length;
      this.summary.textContent = [known.length + " " + (known.length === 1 ? t.singleDevice : t.deviceCount),
        edges.size + " " + (edges.size === 1 ? t.singleLink : t.linkCount),
        offline ? offline + " " + t.offlineCount : ""].filter(Boolean).join(" · ");
      this.summary.title = t.reports + " " + reports;
      this.notice.textContent = sourceDown ? t.unavailable : !nodes.size ? t.waiting : "";
      this.notice.hidden = !this.notice.textContent;
      this.issues.lastChild.textContent = known.filter(n => n.issue).length;
      this.issues.hidden = !nodes.size || sourceDown;
      this.width = this.canvas.clientWidth;
      const plan = this.plan = layoutMesh(this.model, this.plan?.slots ?? new Map(), this.width);
      const { routers, groups, compact, gutter, loose, attachments } = plan;
      this.canvas.classList.toggle("compact", compact);
      this.grid.style.setProperty("--columns", Math.max(1, routers.length));
      this.grid.style.setProperty("--gutter", gutter + "px");
      const active = this.card.shadowRoot.activeElement;
      for (const id of this.groups.keys()) if (!groups.has(id)) this.groups.delete(id);
      for (const id of this.buttons.keys()) if (!nodes.has(id)) this.buttons.delete(id);
      reconcile(this.grid, routers.map(router => {
        const id = router.id, children = groups.get(id);
        const button = this.nodeButton(router);
        const open = this.expanded.get(id) ?? !compact;
        if (!this.groups.has(id)) {
          const toggle = el("button", "mesh-toggle");
          const list = el("div", "mesh-children");
          toggle.onclick = () => {
            this.expanded.set(id, list.hidden);
            this.render();
          };
          const column = el("div", "mesh-group", button, toggle, list);
          this.groups.set(id, { column, toggle, list });
        }
        const { column, toggle, list } = this.groups.get(id);
        toggle.hidden = !children.length;
        toggle.setAttribute("aria-expanded", String(open));
        const values = children.flatMap(n => [...(attachments.get(n.id)?.rssi.values() ?? [])]).filter(Number.isFinite);
        const missing = children.filter(n => n.status === "offline").length;
        const label = children.length + " " + (children.length === 1 ? t.singleChild : t.connected) + (missing ? " · " + missing + " " + t.offlineCount : "");
        toggle.setAttribute("aria-label", router.device + " · " + label);
        const quality = signalQuality(Math.min(...values));
        toggle.replaceChildren(indicator(quality, t[quality]), el("span", "", label),
          meshIcon(open ? "chevron-up" : "chevron-down"));
        toggle.classList.toggle("flag", children.some(n => n.issue));
        list.hidden = !open || !children.length;
        reconcile(list, children.map(n => this.nodeButton(n)));
        return column;
      }));
      // Dock details beside the children when adjacent columns are free.
      let free = 0, span = 0, end = 0;
      routers.forEach((router, index) => {
        free = groups.get(router.id).length ? 0 : free + 1;
        if (free > span) { span = free; end = index + 1; }
      });
      const dock = !compact && !loose.length && span < routers.length && span * this.width / routers.length >= 440;
      this.canvas.parentElement.classList.toggle("docked", dock);
      this.canvas.parentElement.style.setProperty("--columns", Math.max(1, routers.length));
      this.inspector.style.gridColumn = dock ? (end - span + 1) + " / span " + span : "";
      this.inspector.style.marginTop = dock ? (gutter + 90) + "px" : "";
      this.orphans.parentElement.hidden = !loose.length;
      reconcile(this.orphans, loose.map(n => this.nodeButton(n)));
      if (active?.isConnected && this.card.shadowRoot.activeElement !== active) active.focus({preventScroll:true});
      if (!nodes.has(this.selected)) this.selected = this.pair = null;
      this.inspect();
      this.draw();
      this.highlight();
    }

    nodeButton(node) {
      const { id, device, role, type, status } = node, t = this.t;
      let button = this.buttons.get(id);
      if (!button) {
        button = el("button", "mesh-node", meshIcon("devices"),
          el("span", "mesh-label", el("span", "node-name"), el("small", "node-area"), el("small", "node-detail")));
        button.onclick = () => this.select(id);
        button.onmouseenter = () => this.highlight(id);
        button.onmouseleave = () => this.highlight();
        this.bindTip(button, () => this.plan.attachments.get(id));
        this.buttons.set(id, button);
      }
      const router = isRouter(node);
      const icon = role === "border_router" ? "access-point-network" : role === "leader" ? "crown-outline" :
        role === "router" ? (type === "repeater" ? "repeat" : "router-wireless") :
        role === "unknown" ? "help-circle-outline" : (typeIcons[type] ?? typeIcons.other).slice(4);
      button.firstChild.setAttribute("icon", "mdi:" + icon);
      button.querySelector(".node-name").textContent = node.label.name;
      button.querySelector(".node-area").textContent = node.label.area ?? "";
      const link = this.plan.attachments.get(id);
      const note = !router && !link ? t.unassigned : link?.parentOnly ? t.parentOnly :
        link && !link.child ? t.unconfirmed : "";
      const state = ["ok", "unknown"].includes(status) || (status === "empty" && node.edges.length) ||
        (status === "unavailable" && this.model.sourceDown) ? "" : t[status];
      const detail = [state, note, node.role_cached && t.cached].filter(Boolean).join(" · ");
      const kind = role === "router" ? t.threadRouter : roleName(role, t);
      button.querySelector(".node-detail").textContent = detail || (router ? kind : "");
      const title = [device, kind, detail].filter(Boolean).join(" · ");
      if (link) button.removeAttribute("title");
      else button.title = title;
      button.setAttribute("aria-label", link ? title + ". " + this.describe(link) : title);
      button.classList.toggle("hub", router);
      button.classList.toggle("border", role === "border_router");
      button.classList.toggle("offline", status === "offline");
      button.classList.toggle("flag", node.issue && (router || !!state));
      button.classList.toggle("uncertain", !!link && !link.child);
      return button;
    }

    highlight(hover) {
      const focus = hover || this.selected;
      const active = this.model.nodes.get(focus);
      const near = new Set(active?.edges.map(e => otherEnd(e, focus)));
      this.issues.setAttribute("aria-pressed", String(!!this.onlyIssues));
      for (const node of this.model.nodes.values()) {
        const button = this.buttons.get(node.id);
        button.setAttribute("aria-pressed", String(node.id === this.selected));
        const childIssue = this.plan.groups.get(node.id)?.some(n => n.issue);
        const dim = focus ? node.id !== focus && !near.has(node.id) : this.onlyIssues && !node.issue && !childIssue;
        button.classList.toggle("muted", !!dim);
      }
      for (const [key, line] of this.lines) {
        const edge = this.model.edges.get(key);
        const selected = edge.a === focus || edge.b === focus;
        line.classList.toggle("muted", focus ? !selected : !!this.onlyIssues && !edge.issue);
        line.classList.toggle("lit", selected && (hover || !this.pair || key === this.pair));
      }
    }

    makeInspector() {
      const t = this.t;
      this.heading = el("strong");
      this.subtitle = el("small");
      this.devicePage = el("a", "mesh-open", meshIcon("open-in-new"), t.devicePage);
      this.statusPage = meshAction("mesh-open", t.statusPage, () => {
        const entity = this.model.nodes.get(this.selected)?.entityId;
        if (entity) this.card.moreInfo(entity);
      }, meshIcon("information-outline"), t.statusPage);
      this.closeButton = meshAction("mesh-close", t.close, () => this.close(), meshIcon("close"));
      this.peerList = el("div", "mesh-peers");
      this.detail = el("div", "mesh-detail");
      this.actions = el("div", "mesh-actions");
      this.swap = meshAction("mesh-switch", t.switchSide, () => {
        const edge = this.model.edges.get(this.pair);
        this.select(otherEnd(edge, this.selected), edge);
      }, meshIcon("swap-horizontal"), t.switchSide);
      this.historyButton = meshAction("mesh-history", t.showHistory, () => {
        this.showHistory = true;
        this.inspect();
      }, meshIcon("chart-line"), t.showHistory);
      this.card.history = el("div", "history");
      this.resetHistory();
      this.inspector = el("section", "mesh-inspector", el("div", "mesh-heading",
        el("div", "", this.heading, this.subtitle), this.devicePage, this.statusPage, this.closeButton),
        this.peerList, this.detail, this.actions, this.card.history);
      this.inspector.hidden = true;
    }

    resetHistory() {
      this.showHistory = false;
      this.card.history.replaceChildren();
      this.card.graph = this.card.graphKey = null;
    }

    select(id, edge, fromPeer = false) {
      this.hideTip();
      const node = this.model.nodes.get(id);
      if (!edge && node.edges.length === 1) edge = node.edges[0];
      if (!fromPeer) this.trigger = this.buttons.get(id);
      this.onlyIssues = false;
      this.selected = id;
      this.pair = edge?.key;
      this.resetHistory();
      this.inspect();
      this.draw();
      this.highlight();
      if (!fromPeer) {
        this.closeButton.focus({ preventScroll: true });
        this.inspector.scrollIntoView({ block: "nearest" });
      }
    }

    close(restore = true) {
      this.hideTip();
      this.selected = this.pair = null;
      this.inspect();
      this.draw();
      this.highlight();
      if (!restore) return;
      if (this.trigger?.getClientRects().length) this.trigger.focus();
      else this.issues.focus();
    }

    inspect() {
      const { nodes, edges } = this.model, t = this.t;
      const node = nodes.get(this.selected);
      this.inspector.hidden = !node;
      const hass = this.card.current;
      const deviceId = hass.user?.is_admin && node?.entityId && hass.entities?.[node.entityId]?.device_id;
      this.devicePage.hidden = !deviceId;
      this.statusPage.hidden = !!deviceId || !node?.entityId;
      if (deviceId) this.devicePage.href = "/config/devices/device/" + encodeURIComponent(deviceId);
      else this.devicePage.removeAttribute("href");
      if (!node) {
        this.peers.clear();
        this.peerList.replaceChildren();
        this.detail.replaceChildren();
        this.actions.replaceChildren();
        this.heading.textContent = this.subtitle.textContent = "";
        return this.resetHistory();
      }
      this.heading.textContent = node.device;
      this.subtitle.textContent = [
        node.label.original && node.label.original !== node.label.name && t.original + " · " + node.label.original,
        node.role === "router" ? t.threadRouter : roleName(node.role, t),
        node.status && !["ok", "unknown"].includes(node.status) &&
          !(node.status === "empty" && node.edges.length) && t[node.status],
        node.role_cached && t.cached,
      ].filter(Boolean).join(" · ");
      const peerOf = edge => nodes.get(otherEnd(edge, node.id));
      for (const key of this.peers.keys()) if (!edges.has(key)) this.peers.delete(key);
      const ordered = [...node.edges].sort((a, b) => meshOrder(peerOf(a), peerOf(b)));
      reconcile(this.peerList, ordered.map(edge => {
        const peer = peerOf(edge);
        let button = this.peers.get(edge.key);
        if (!button) {
          button = el("button", "mesh-peer");
          button.onclick = () => this.select(this.selected, this.model.edges.get(edge.key), true);
          this.bindTip(button, () => this.model.edges.get(edge.key));
          this.peers.set(edge.key, button);
        }
        button.setAttribute("aria-pressed", String(this.pair === edge.key));
        button.replaceChildren(indicator(edge.quality, t[edge.quality]), peer.device);
        button.setAttribute("aria-label", this.describe(edge));
        return button;
      }));
      const edge = edges.get(this.pair);
      const focusedIndex = [...this.detail.querySelectorAll("button")].indexOf(this.card.shadowRoot.activeElement);
      this.detail.replaceChildren();
      if (!edge) {
        if (this.pair) this.detail.textContent = t.lost;
        this.actions.replaceChildren();
        return this.resetHistory();
      }
      const peer = peerOf(edge);
      if (edge.quality === "trel") {
        this.detail.append(t.noRadio);
        reconcile(this.actions, [this.swap]);
        return this.resetHistory();
      }

      const signals = id => {
        const report = edge.reports.get(id);
        return report ? this.card.signalIds(report) : {};
      };
      const primary = signals(node.id), secondary = signals(peer.id);
      const metrics = el("div", "mesh-metrics");
      const header = [t.receiver, t.signal + " · dBm", t.linkQuality, t.errorRate];
      metrics.append(...header.map(label => el("small", "", label)));
      const entities = [];
      for (const receiver of [node, peer]) {
        const value = edge.rssi.get(receiver.id), row = edge.reports.get(receiver.id);
        const other = edge.reports.get(otherEnd(edge, receiver.id));
        const [own, mirrored] = receiver === node ? [primary, secondary] : [secondary, primary];
        // Use the sensor that supplied this receiver's displayed value, even during a poll.
        const local = Number.isFinite(row?.rssi);
        const entity = local ? own.deviceId ?? (value === other?.reverse_rssi ? mirrored.peerId : null) :
          Number.isFinite(other?.reverse_rssi) ? mirrored.peerId : own.deviceId ?? mirrored.peerId;
        const text = value == null ? "–" : String(value);
        let reading = el("span", signalQuality(value), text);
        if (entity) {
          entities.push({ entity, name: receiver.device });
          reading = meshAction(signalQuality(value), receiver.device + " · " + text + " dBm",
            () => this.card.moreInfo(entity), text);
        }
        metrics.append(el("span", "", receiver.device), reading, el("span", "", row?.lqi ?? "–"),
          el("span", "", row?.error_rate == null ? "–" : row.error_rate + "%"));
      }
      this.detail.append(metrics);
      if (focusedIndex >= 0) metrics.querySelectorAll("button")[focusedIndex]?.focus({ preventScroll: true });
      const tags = [t[edge.quality]];
      if (edge.child) tags.push(t.parent + " · " + nodes.get(otherEnd(edge, edge.child)).device);
      else if (this.plan.attachments.get(node.id) === edge || this.plan.attachments.get(peer.id) === edge)
        tags.push(t.unconfirmed);
      if (edge.parentOnly) tags.push(t.parentOnly);
      if ([...edge.rssi.values()].filter(Number.isFinite).length === 1) tags.push(t.oneSided);
      if (edge.conflict) tags.push(t.conflict);
      this.detail.append(el("div", "mesh-caption", tags.join(" · ")));
      const hints = edge.hints.get(node.id);
      if (hints) {
        const note = el("div", "mesh-hint", meshIcon("routes"), t.likely + " " + hints.join(", "));
        note.title = t.routeHint;
        this.detail.append(note);
      }
      reconcile(this.actions, entities.length ? [this.swap, this.historyButton] : [this.swap]);
      if (!entities.length) this.resetHistory();
      if (this.showHistory) this.card.renderHistory(entities, (primary.directed ?? secondary.directed) ? "" : t.follows);
    }

    directions(edge) {
      // Each half of a radio link is coloured by the value at the receiving end.
      const first = edge.child ?? edge.a;
      return [first, otherEnd(edge, first)].map(id => {
        const from = this.model.nodes.get(otherEnd(edge, id)).device;
        const to = this.model.nodes.get(id).device;
        const value = edge.rssi.get(id);
        const reading = Number.isFinite(value) ? String(value).replace("-", "−") + " dBm" : this.t.unknown;
        return { path: from + " → " + to, reading, quality: signalQuality(value) };
      });
    }

    describe(edge) {
      if (edge.quality === "trel") {
        const { nodes } = this.model;
        return nodes.get(edge.a).device + " ↔ " + nodes.get(edge.b).device + " · " + this.t.noRadio;
      }
      return this.directions(edge).map(row => row.path + ": " + row.reading + " (" + this.t[row.quality] + ")").join(". ");
    }

    bindTip(target, resolve) {
      target.onpointerenter = event => {
        if (event.pointerType !== "touch") this.showTip(resolve(), target, event);
      };
      target.onfocus = () => {
        if (target.matches(":focus-visible")) this.showTip(resolve(), target);
      };
      target.onpointerleave = target.onblur = () => this.hideTip();
    }

    hideTip() {
      this.tip.hidden = true;
      this.tip.replaceChildren();
    }

    showTip(edge, target, event) {
      if (!edge) return;
      const tip = this.tip;
      if (edge.quality === "trel") {
        tip.replaceChildren(this.describe(edge));
      } else {
        const rows = this.directions(edge).map(({ path, reading, quality }) =>
          el("div", "tip-row", el("i", quality), el("span", "", path), el("b", "", reading)));
        tip.replaceChildren(el("small", "", this.t.atEnd), ...rows);
      }
      tip.hidden = false;
      const bounds = this.root.getBoundingClientRect();
      const anchor = target.getBoundingClientRect();
      const x = event?.clientX ?? anchor.left + anchor.width / 2;
      const y = event?.clientY ?? anchor.top;
      const above = y - tip.offsetHeight - 18;
      const top = above >= Math.max(0, bounds.top) ? above : (event?.clientY ?? anchor.bottom) + 18;
      tip.style.left = Math.max(8, Math.min(x - bounds.left - tip.offsetWidth / 2, bounds.width - tip.offsetWidth - 8)) + "px";
      tip.style.top = Math.max(4, Math.min(top - bounds.top, bounds.height - tip.offsetHeight - 4)) + "px";
    }

    draw() {
      const { arcs, attachments, compact, dense, extra, routers, gap, gutter } = this.plan;
      const { nodes } = this.model;
      const focused = this.selected || routers.reduce((best, n) =>
        !best || n.edges.filter(e => e.issue).length > best.edges.filter(e => e.issue).length ? n : best, null)?.id;
      const visible = dense ? arcs.filter(({ edge }) => [edge.a, edge.b].includes(focused)) : arcs;
      const bounds = this.canvas.getBoundingClientRect();
      const rects = new Map();
      for (const [id, button] of this.buttons) {
        const rect = button.getBoundingClientRect();
        if (rect.height) rects.set(id, { x: rect.x - bounds.x, y: rect.y - bounds.y, w: rect.width, h: rect.height });
      }
      const paths = [];
      // Offset the anchors on busy routers so each direction remains visible.
      const pins = new Map(routers.map(n => [n.id, []]));
      for (const arc of visible) for (const index of [arc.start, arc.end]) pins.get(routers[index].id).push(arc);
      for (const ends of pins.values()) {
        ends.sort((a, b) => a.start + a.end - b.start - b.end);
      }
      const anchor = (id, arc) => {
        const box = rects.get(id), ends = pins.get(id);
        const size = compact ? box.h : box.w;
        const offset = (ends.indexOf(arc) - (ends.length - 1) / 2) * Math.min(12, (size - 16) / ends.length);
        return (compact ? box.y : box.x) + size / 2 + offset;
      };
      const xy = (along, out) => compact ? out + " " + along : along + " " + out;
      visible.forEach((arc, i) => {
        const { edge, start, end, lane } = arc;
        const left = routers[start].id, right = routers[end].id;
        if (!rects.has(left) || !rects.has(right)) return;
        const u = anchor(left, arc), v = anchor(right, arc), mid = (u + v) / 2;
        const level = dense ? 7 + (gutter - 16) * (i + 1) / (visible.length + 1) : gutter - (lane + 1) * gap - 5;
        const r = Math.min(15, (v - u) / 4, gutter - level);
        const half = (pos, sign) => "M" + xy(pos, gutter) + " L" + xy(pos, level + r) +
          " Q" + xy(pos, level) + " " + xy(pos + sign * r, level) + " L" + xy(mid, level);
        paths.push([edge, left, half(u, 1), half(v, -1)]);
      });
      for (const [id, edge] of attachments) {
        const box = rects.get(id);
        if (!box) continue;
        const y = box.y + box.h / 2;
        paths.push([edge, id, "M" + box.x + " " + y + " h-12", "M" + (box.x - 24) + " " + y + " h12"]);
      }
      for (const edge of extra) {
        if (![edge.a, edge.b].includes(this.selected)) continue;
        const a = rects.get(edge.a), b = rects.get(edge.b);
        if (!a || !b) continue;
        const x = (a.x + b.x) / 2, y = (a.y + b.y + (a.h + b.h) / 2) / 2;
        const half = p => "M" + p.x + " " + (p.y + p.h / 2) + " L" + x + " " + y;
        paths.push([edge, edge.a, half(a), half(b)]);
      }
      const next = new Map();
      for (const [edge, first, d1, d2] of paths) {
        let line = this.lines.get(edge.key);
        if (!line) {
          line = svg("g");
          this.bindTip(line, () => this.model.edges.get(edge.key));
          line.onclick = () => {
            const current = this.model.edges.get(edge.key);
            const id = [current.a, current.b].includes(this.selected) ? this.selected : current.child ?? first;
            this.select(id, current);
          };
        }
        next.set(edge.key, line);
        const lan = edge.quality === "trel";
        const q1 = signalQuality(edge.rssi.get(first)), q2 = signalQuality(edge.rssi.get(otherEnd(edge, first)));
        const description = this.describe(edge);
        const signature = [d1, d2, q1, q2, description].join("|");
        if (line.signature === signature) continue;
        line.signature = signature;
        line.setAttribute("class", "mesh-edge " + edge.quality);
        line.setAttribute("aria-label", description);
        const both = d1 + " " + d2;
        line.replaceChildren(svg("path", { d: both, class: "mesh-outline" }));
        if (lan) {
          line.append(svg("path", { d: both, class: "rail" }), svg("path", { d: both, class: "gap" }));
        } else {
          line.append(svg("path", { d: d1, class: q1 }), svg("path", { d: d2, class: q2 }));
        }
        line.append(svg("path", { d: both, class: "hit" }));
      }
      this.lines = next;
      reconcile(this.wires, [...next.values()]);
    }
  }

  class ThreadRssiCard extends HTMLElement {
    static getStubConfig() { return {}; }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
    }

    setConfig(config) {
      if (!Object.hasOwn(filters, config.filter ?? "all")) throw new Error("Invalid Thread RSSI filter");
      if (["readings", "border_routers", "mesh"].includes(config.mode) && (config.entity || config.filter)) {
        throw new Error("This mode discovers devices automatically. Remove entity and filter.");
      }
      this.mesh?.disconnect();
      this.mesh = null;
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
      this.sources = this.inputs = null;
      if (this.current) this.hass = this.current;
    }

    connectedCallback() { this.mesh?.connect(); }

    disconnectedCallback() { this.mesh?.disconnect(); }

    set hass(hass) {
      const registryChanged = this.current?.entities !== hass.entities ||
        this.current?.devices !== hass.devices || this.current?.areas !== hass.areas ||
        this.current?.user?.is_admin !== hass.user?.is_admin;
      this.current = hass;
      if (!this.config) return;
      const t = (this.config.language ?? hass.language)?.startsWith("de") ? de : en;
      if (["mesh", "readings"].includes(this.config.mode)) {
        if (this.graph) this.graph.hass = hass;
        const states = Object.values(hass.states).filter(s =>
          isNode(s) || (s.attributes.thread_rssi === "signal" && !s.attributes.restored));
        if (!registryChanged && this.t === t && this.sources?.length === states.length &&
            states.every((s, i) => s === this.sources[i])) return;
        this.sources = states;
        const nodes = states.filter(isNode);
        this.names = displayNames(nodes, this.aliases, t, hass);
        if (this.config.mode === "mesh") {
          if (!this.mesh || this.t !== t) {
            this.mesh?.disconnect();
            this.t = t;
            this.mesh = new MeshView(this);
            if (this.isConnected) this.mesh.connect();
          }
          this.mesh.update(nodes);
          return;
        }
        if (!this.picker || this.t !== t) this.buildReadings(t);
        this.t = t;
        this.devices = this.deviceList(nodes);
        return this.renderReadings();
      }
      const id = this.config.entity;
      // Resolve names against the whole mesh, even in a single-device table.
      const selected = id && hass.states[id];
      const scalar = id && (!selected || !isNode(selected));
      const nodes = scalar ? [] : Object.values(hass.states).filter(isNode);
      const inputs = scalar ? [selected] : nodes;
      if (!registryChanged && this.t === t && this.inputs?.length === inputs.length &&
          inputs.every((s, i) => s === this.inputs[i])) return;
      this.inputs = inputs;
      this.t = t;
      this.names = displayNames(nodes, this.aliases, t, hass);
      let sources = id ? [selected].filter(Boolean) : nodes;
      if (this.filter === "coordinators") {
        sources = sources.filter(s => isNode(s) && filters.coordinators(s.attributes));
      }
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
        rowsOf(sources[i]).map(r => ({ ...r, ...device, peer: this.names.get(r.peer_id, r.peer) })));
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
        return { id, device: this.names.get(a.thread_rssi_id, a.device || a.friendly_name || this.t.unnamed), type };
      });
    }

    getCardSize() {
      if (this.config.mode === "readings") return this.graph ? 11 : 4;
      if (["border_routers", "mesh"].includes(this.config.mode)) return Math.ceil(this.offsetHeight / 50) || 8;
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
      const entries = options.length ? options : [["", placeholder]];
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
      const peers = links.map(l => ({ ...l, peer_id: l.peer_id ?? l.peer, peer: this.names.get(l.peer_id, l.peer) }));
      this.chosenPeer = this.setOptions(this.neighbours, peers.sort(comparePeers).map(l => [l.peer_id, l.peer]),
        this.chosenPeer, t.empty);
      const link = links.find(l => (l.peer_id ?? l.peer) === this.chosenPeer);
      const status = source ? statusOf(source) : null;
      const tags = [];
      if (source) tags.push(roleName(source.attributes.role, t));
      if (status && status !== "ok") tags.push(t[status]);
      if (link?.parent) tags.push(t.parent);
      if (link?.child) tags.push(t.child);
      if (link?.reportedByPeer && link.warning) tags.push(t[link.warning]);
      if (link?.next_hop_for?.length) tags.push(t.nextHop + " " + this.names.targets(link).join(", "));
      this.readingStatus.replaceChildren(tags.filter(Boolean).join(" · "));
      if (link) this.readingStatus.append(indicator(link.quality, t[link.quality]), t[link.quality]);
      this.measurements.replaceChildren();
      if (!link || link.quality === "trel") {
        this.measurements.hidden = true;
        return this.renderHistory([], link ? t.noRadio : "");
      }
      this.measurements.hidden = false;
      const { deviceId, peerId, directed } = this.signalIds(link, source.attributes);
      const tile = (name, value, unit, id) => {
        const item = el(id ? "button" : "div", "reading-tile", el("small", "", name),
          el("strong", "", value == null ? "–" : String(value), value == null ? "" : el("span", "", unit)));
        if (id) item.onclick = () => this.moreInfo(id);
        return item;
      };
      const at = link.reportedByPeer ? " " + (link.child ? t.atChild : t.atNeighbour) : "";
      this.measurements.append(tile(t.atDevice, link.rssi, "dBm", deviceId),
        tile(t.atPeer, link.reverse_rssi, "dBm", peerId),
        tile(t.linkQuality + at, link.lqi, ""), tile(t.errorRate + at, link.error_rate, "%"));
      const entities = [{ entity: deviceId, name: t.atDevice }, { entity: peerId, name: t.atPeer }]
        .filter(item => item.entity);
      this.renderHistory(entities, !entities.length ? t.noHistory : directed ? "" : t.follows);
    }

    signalIds(link, source) {
      const reporter = this.current.states[link.id]?.attributes;
      if (!reporter) return {};
      const directed = ["router", "border_router", "leader"].includes(reporter.role) || reporter.links?.length > 1;
      const target = link.reportedByPeer ? source : { thread_rssi_id: link.peer_id, device: link.peer };
      const signal = metric => this.sources.find(s => {
        const a = s.attributes;
        if (a.thread_rssi !== "signal" || !reporter.thread_rssi_id ||
            a.thread_rssi_id !== reporter.thread_rssi_id || a.metric !== metric) return false;
        if (!directed) return a.peer == null;
        return a.peer_id ? a.peer_id === target.thread_rssi_id : !!source && a.peer === target.device;
      })?.entity_id;
      const deviceId = signal(link.reportedByPeer ? "reverse_rssi" : "rssi");
      const peerId = signal(link.reportedByPeer ? "rssi" : "reverse_rssi");
      return { deviceId, peerId, directed };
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
        const name = el("span", "", el("strong", "", this.names.get(a.thread_rssi_id, a.device)));
        if (!down) {
          const trel = a.trel_count ? " · " + t.trel + " " + a.trel_count : "";
          name.append(el("small", "", t.radio + " " + a.radio_neighbors + trel));
        }
        if (status !== "ok") name.append(el("small", status, t[status] || t.unknown));
        const lanOnly = !down && a.trel_count > 0 && a.radio_neighbors === 0;
        const value = el("span", "reading-value", lanOnly ? t.lanOnly : t.unknown);
        if (!down && Number.isFinite(a.weakest_rssi)) {
          value.replaceChildren(el("strong", "", a.weakest_rssi + " dBm"), el("small", "", this.names.get(a.weakest_peer_id, a.weakest_peer) ?? "–"));
        }
        const row = el("button", "coordinator reading", name, value);
        row.onclick = () => this.moreInfo(state.entity_id);
        return row;
      });
      this.mount(title, el("p", "observed", t.observed), ...rows);
    }

    signalPair(link, device, neighbour) {
      const reading = (value, from, to) => {
        const measured = Number.isFinite(value);
        const cell = el("span", "rx " + signalQuality(value), measured ? String(value) : "–");
        const direction = from + " → " + to;
        cell.title = direction + ": " + (measured ? value + " dBm" : this.t.unknown);
        cell.setAttribute("aria-label", cell.title);
        return cell;
      };
      return [reading(link.rssi, neighbour, device), reading(link.reverse_rssi, device, neighbour)];
    }

    renderRouters() {
      const t = this.t;
      const routers = this.sources.filter(s => filters.coordinators(s.attributes))
        .sort((a, b) => this.alias(a.attributes.device ?? a.entity_id).localeCompare(this.alias(b.attributes.device ?? b.entity_id)));
      const heading = el("header", "", el("h2", "", this.config.title ?? t.border_routers));
      if (!routers.length) return this.mount(heading, el("div", "message", t.noRouters));
      const grid = el("div", "router-grid", ...routers.map(s => this.routerGroup(s)));
      this.mount(heading, this.legend(t.received), grid);
    }

    routerGroup(state) {
      const t = this.t;
      const a = state.attributes;
      const status = statusOf(state);
      const links = this.linksFor(state, this.sources)
        .sort((a, b) => this.alias(a.peer).localeCompare(this.alias(b.peer)));
      const name = el("strong", "", this.names.get(a.thread_rssi_id, a.device ?? state.entity_id));
      const badge = el("span", "router-status " + status, status === "ok" ? t.online : t[status] || t.unknown);
      const summary = el("button", "router-summary", el("span", "router-title", name, badge));
      summary.onclick = () => this.moreInfo(state.entity_id);
      if (!isDown(state) && Number.isFinite(a.weakest_rssi)) {
        summary.append(el("small", "router-min", t.minimum + " ",
          el("b", "", a.weakest_rssi + " dBm"), a.weakest_peer ? " · " + this.names.get(a.weakest_peer_id, a.weakest_peer) : ""));
      }
      const group = el("section", "router-group", summary);
      const children = links.filter(l => l.child);
      const radio = links.filter(l => !l.child && l.quality !== "trel");
      const lan = links.filter(l => l.quality === "trel");
      for (const [label, rows] of [[t.connected, children], [children.length ? t.otherRadio : t.radio, radio], [t.trel, lan]]) {
        if (!rows.length) continue;
        const heading = el("h3", "", el("span", "", label + " (" + rows.length + ")"));
        if (rows !== lan) {
          heading.className = "radio";
          heading.append(el("span", "", t.routerRx), el("span", "", t.peerRx));
        }
        group.append(heading);
        for (const link of rows) {
          const peer = this.names.get(link.peer_id, link.peer);
          const label = el("span", "", peer);
          if (link.warning) label.append(el("small", "warning", t[link.warning]));
          const row = el("button", "router-link", indicator(link.quality, t[link.quality] || t.unknown), label);
          if (rows !== lan) {
            row.classList.add("radio");
            row.append(...this.signalPair(link, name.textContent, peer));
          } else {
            row.append(el("span", "sr-only", t.trel));
          }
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
      const headings = [t.device, t.peer, t.deviceRx, t.peerRx, t.linkQuality, t.errorRate];
      this.table = el("table", "", el("thead", "", el("tr", "", ...headings.map(v => el("th", "", v)))));
      const toolbar = el("div", "toolbar", heading);
      if (this.issueToggle) toolbar.append(this.issueToggle);
      toolbar.append(el("div", "fields", search, sort));
      this.mount(toolbar, this.legend(t.received), this.table);
    }

    renderRows() {
      const t = this.t;
      const query = this.query.trim().toLowerCase();
      const matches = this.rows.filter(filters[this.filter]).filter(r =>
        [r.device, r.routerLabel, r.peer, ...this.names.targets(r)]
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
          title.colSpan = 6;
          body.prepend(el("tr", "type-heading", title));
          counts.delete(type);
        }
        return body;
      });
      this.table.replaceChildren(this.table.tHead, ...bodies);
      if (!rows.length) {
        const message = el("td", "message", !this.sources.length ? t.waiting :
          !query && (this.issuesOnly || this.filter === "issues") ? t.noIssues : t.none);
        message.colSpan = 6;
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
      } else if (r.role !== "router" || !r.routerLabel || r.role_cached) {
        source.append(el("small", "", r.role_cached ? role + " · " + t.cached : role));
      }
      if (r.routerLabel) source.append(el("small", "router-id", r.routerLabel));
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
        status.colSpan = 5;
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
        const destinations = this.names.targets(r).join(", ");
        const hint = el("small", "route", t.nextHop + " " + destinations);
        hint.title = t.routeHint;
        peer.append(hint);
      }
      row.append(el("td", "peer", el("div", "label", signal, peer)));
      if (r.quality === "trel") {
        const lan = el("td", "lan", t.trel);
        lan.colSpan = 4;
        row.append(lan);
      } else {
        const value = (label, text) => el("td", "value", el("small", "", label), text);
        const [device, neighbour] = this.signalPair(r, r.device, r.peer);
        row.append(value(t.deviceRx, device), value(t.peerRx, neighbour),
          value(t.linkQuality, r.lqi ?? "–"), value(t.errorRate, r.error_rate == null ? "–" : r.error_rate + "%"));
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
    th:nth-child(3) { width:80px; }
    th:nth-child(4), th:nth-child(5) { width:100px; }
    th:nth-child(6) { width:72px; }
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
    .mesh { position:relative; --paper:var(--ha-card-background,var(--card-background-color,#fff));
      --lan:var(--info-color,#399adb); line-height:1.35; }
    .mesh [hidden] { display:none !important; }
    .mesh-tip { position:absolute; z-index:5; pointer-events:none; width:max-content; max-width:min(500px,100% - 16px);
      background:var(--paper); color:var(--primary-text-color,#202933); box-shadow:0 4px 18px #0003;
      padding:10px 14px; border:1px solid var(--line); border-radius:12px; font-size:13px; overflow-wrap:anywhere; }
    .tip-row { display:grid; grid-template-columns:9px 1fr auto; align-items:center; gap:9px; margin-top:5px; }
    .tip-row i { width:9px; height:9px; border-radius:50%; background:currentColor; }
    .tip-row i.unknown { color:var(--muted); background:none; border:1px dashed; }
    .tip-row b { margin-left:6px; font-weight:600; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .mesh small:empty, .mesh .history:empty { display:none; }
    .mesh button { min-height:44px; }
    .mesh .toolbar { padding-top:10px; }
    .mesh .legend { padding-top:7px; border-bottom:1px solid var(--line); gap:6px 16px; }
    .mesh-lan { display:inline-flex; gap:5px; align-items:center; }
    .mesh-lan i, .mesh .missing i { width:20px; border-top:2px dashed var(--muted); }
    .mesh-lan i { border-top:5px double var(--lan); }
    .mesh-canvas { position:relative; }
    .mesh-frame { margin:16px; }
    .mesh-frame.docked { display:grid; gap:12px; grid-template-columns:repeat(var(--columns), minmax(0,1fr)); }
    .docked .mesh-canvas { grid-area:1 / 1 / 2 / -1; align-self:start; }
    .docked .mesh-inspector { grid-row:1; border:1px solid var(--line); border-radius:12px; align-self:start; position:relative; }
    .mesh-frame:not(.docked) .mesh-inspector { margin:16px -16px -12px; }
    .mesh-grid { display:grid; grid-template-columns:repeat(var(--columns),minmax(0,1fr));
      padding-top:var(--gutter); gap:12px; }
    .mesh-group { min-width:0; }
    .mesh-node { display:flex; align-items:center; text-align:left; width:100%; gap:7px;
      height:54px; padding:6px 8px; border-radius:10px; background:var(--wash); position:relative; }
    .mesh-node.hub { height:74px; gap:9px; border:1px solid var(--line); background:var(--paper); }
    .mesh-node.border { background:color-mix(in srgb,var(--accent) 6%,var(--paper));
      border-color:color-mix(in srgb,var(--accent) 38%,var(--line)); }
    .mesh-node.offline { border:1px dashed var(--muted); color:var(--muted); }
    .mesh-node.flag::after, .mesh-toggle.flag[aria-expanded=false]::before { content:""; position:absolute;
      top:5px; right:6px; width:6px; height:6px; border-radius:50%; background:var(--warning-color,#ba7207); }
    .mesh-node.offline::after { background:var(--muted); }
    .mesh-node.uncertain::before { content:""; position:absolute; left:-6px; width:7px; height:7px;
      background:var(--paper); border:2px solid var(--muted); border-radius:50%; z-index:2; }
    .mesh-node ha-icon, .mesh-toggle ha-icon, .mesh-inspector ha-icon {
      display:inline-flex; --mdc-icon-size:17px; width:17px; height:17px; flex:none; }
    .mesh-node ha-icon { color:var(--muted); }
    .hub ha-icon { --mdc-icon-size:22px; width:22px; height:22px; color:inherit; }
    .border ha-icon { color:var(--accent); }
    .mesh-label { min-width:0; width:100%; }
    .node-name { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;
      font-size:12px; font-weight:500; overflow-wrap:anywhere; }
    .hub .node-name { font-size:14px; font-weight:600; }
    .mesh-label small { display:block; font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .mesh-label:has(.node-detail:not(:empty)) .node-name { -webkit-line-clamp:1; }
    .mesh-node:has(.node-area:not(:empty)) { height:auto; min-height:61px; }
    .mesh-grid:has(.hub .node-area:not(:empty)) .hub { min-height:84px; }
    .node-area { margin-top:1px; }
    .hub .mesh-label:has(small:not(:empty)) .node-name { -webkit-line-clamp:2; }
    .mesh-node[aria-pressed=true], .mesh-peer[aria-pressed=true] {
      background:color-mix(in srgb,var(--accent) 13%,var(--paper)); box-shadow:inset 0 0 0 2px var(--accent); }
    .mesh-node:hover, .mesh-toggle:hover, .mesh-inspector button:hover { background:color-mix(in srgb,var(--accent) 9%,var(--paper)); }
    .mesh-toggle { position:relative; display:flex; align-items:center; gap:4px; padding:0 6px;
      font-size:12px; width:100%; border-radius:8px; color:var(--muted); }
    .mesh-toggle .signal { transform:scale(.8); }
    .mesh-toggle ha-icon { margin-left:auto; }
    .mesh-children { display:grid; gap:6px; padding-left:31px; position:relative; }
    .mesh-children::before { content:""; position:absolute; left:6px; border-left:2px solid var(--line); top:-4px; bottom:26px; }
    .mesh-children:has(> :last-child .node-area:not(:empty))::before { bottom:30px; }
    .mesh-unassigned { border-top:1px solid var(--line); margin-top:16px; padding-top:14px; color:var(--muted); }
    .mesh-loose { margin-top:10px; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(158px,100%),1fr)); gap:8px; }
    .compact .mesh-grid { padding:0 0 0 var(--gutter); grid-template-columns:minmax(0,1fr); gap:8px; }
    .compact .mesh-node.hub { height:64px; }
    .compact .mesh-toggle { min-height:44px; }
    .mesh-wires { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; overflow:visible; }
    .mesh-edge { cursor:pointer; }
    .mesh-edge path { stroke:currentColor; stroke-width:3; fill:none; }
    .mesh-edge .unknown { stroke:var(--muted); stroke-dasharray:4 3; }
    .mesh-edge .mesh-outline { stroke:var(--paper); stroke-width:8; }
    .mesh-edge.trel { color:var(--lan); }
    .mesh-edge .rail { stroke-width:5; }
    .mesh-edge .gap { stroke:var(--paper); stroke-width:1.5; }
    .mesh-edge .hit { stroke:transparent; stroke-width:15; pointer-events:stroke; }
    .mesh-edge.lit path:not(.hit,.gap,.mesh-outline), .mesh-edge:hover path:not(.hit,.gap,.mesh-outline) { stroke-width:5; }
    .mesh-node.muted { opacity:.48; }
    .mesh-edge.muted { opacity:.20; }
    .mesh-edge:hover { opacity:1; }
    .mesh-note { font-size:12px; color:var(--muted); padding:0 16px 14px; }
    .mesh-inspector { padding:12px 16px; border-top:1px solid var(--line); overflow-wrap:anywhere; }
    .mesh-heading, .mesh-peers, .mesh-actions, .mesh-inspector button, .mesh-hint {
      display:flex; align-items:center; gap:8px; }
    .mesh-heading { font-size:16px; }
    .mesh-heading > div { flex:1; min-width:0; }
    .mesh-heading .mesh-open { display:flex; align-items:center; justify-content:center; gap:6px; min-height:44px;
      color:var(--accent); text-decoration:none; padding:6px; border-radius:9px; font-size:13px; max-width:42%; }
    .mesh-heading a:hover { background:var(--wash); }
    .mesh-heading a:focus-visible { outline:2px solid var(--accent); }
    .mesh-peers, .mesh-actions { flex-wrap:wrap; gap:6px; }
    .mesh-peers:not(:empty), .mesh-actions:not(:empty) { margin-top:10px; }
    .mesh-inspector button { font-size:13px; border-radius:9px; padding:6px 10px; text-align:left; }
    .mesh-close { width:44px; flex:none; justify-content:center; }
    .mesh-peer { border:1px solid var(--line); }
    .mesh-actions button { color:var(--accent); background:var(--wash); }
    .mesh-detail:not(:empty) { margin-top:12px; }
    .mesh-metrics { display:grid; grid-template-columns:minmax(0,1fr) max-content max-content max-content;
      align-items:center; gap:0 18px; text-align:right; font-variant-numeric:tabular-nums; max-width:620px; }
    .mesh-metrics > :nth-child(4n+1) { text-align:left; }
    .mesh-metrics > span { padding:7px 0; }
    .mesh-metrics button { justify-content:end; padding:0; font-size:14px; text-decoration:underline dotted; }
    .mesh-caption, .mesh-hint { color:var(--muted); font-size:13px; margin-top:6px; }
    @container (max-width:500px) {
      .mesh-frame { margin:12px; }
      .mesh-frame:not(.docked) .mesh-inspector { margin-inline:-12px; }
      .mesh-metrics { column-gap:9px; font-size:13px; }
      .mesh-metrics small { font-size:11px; max-width:60px; justify-self:end; }
      .mesh-metrics small:first-child { justify-self:start; }
    }
    .router-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,324px),1fr));
      align-items:start; gap:12px; padding:0 16px 16px; }
    .router-group { border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    .router-group button { width:100%; text-align:left; overflow-wrap:anywhere; }
    .router-group button:focus-visible { outline-offset:-2px; }
    .router-title { display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .router-summary { display:block; padding:14px 12px; background:var(--wash); }
    .router-title strong { font-size:17px; font-weight:550; }
    .router-status { font-size:12px; text-align:right; }
    .router-status.ok::before { content:""; display:inline-block; width:7px; height:7px; border-radius:50%;
      background:var(--success-color,#16805a); margin-right:6px; }
    .router-min { margin-top:6px; line-height:1.45; }
    .router-min b { font-weight:600; white-space:nowrap; color:var(--primary-text-color,inherit); }
    .router-group h3 { color:var(--muted); font-size:12px; padding:10px 12px 5px;
      font-weight:550; margin:0; border-top:1px solid var(--line); }
    .router-link { font-size:13px; display:grid; grid-template-columns:17px minmax(0,1fr);
      align-items:center; gap:8px; padding:8px 12px; line-height:1.35; }
    .router-group .radio { display:grid; grid-template-columns:17px minmax(0,1fr) 60px 78px; gap:8px; align-items:center; }
    .router-group h3.radio span:first-child { grid-column:span 2; overflow-wrap:anywhere; }
    .router-group h3.radio span:not(:first-child) { font-size:11.5px; }
    .router-group h3.radio span:not(:first-child), .rx { text-align:right; }
    .rx { white-space:nowrap; font-weight:500; font-variant-numeric:tabular-nums; }
    .rx.good { color:light-dark(#14723b,#60cc80); }
    .rx.fair { color:light-dark(#935500,#ffb339); }
    .rx.poor { color:light-dark(#b32929,#ff7875); }
    .rx.unknown { color:var(--muted); }
    .router-link + .router-link { border-top:1px solid color-mix(in srgb,var(--line) 45%,transparent); }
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
      tr { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:3px 4px; align-items:center;
        padding:0 12px 6px; }
      tr + tr { border-top:1px solid color-mix(in srgb,var(--line) 45%,transparent); }
      tr.type-heading { display:block; padding:0; }
      tr.type-heading th { display:block; padding:8px 12px; }
      tr td, tr td:last-child, tbody tr + tr td { border:0; padding:0; }
      .source, .peer, .status, .message { grid-column:1/-1; }
      th.source:first-child { padding:6px 12px; background:var(--wash); margin:0 -12px; }
      .peer, .status { padding-top:3px; }
      .lan { grid-column:1/-1; text-align:left; padding-left:23px; }
      .value { font-size:13px; text-align:left; }
      .value small { display:block; font-size:11px; }
    }
    @container (max-width:420px) {
      .value { font-size:12px; }
      .value small { font-size:11px; }
    }
    @container (max-width:340px) {
      tr { grid-template-columns:repeat(2,minmax(0,1fr)); }
      .router-group .radio { grid-template-columns:17px minmax(0,1fr) 48px 66px; gap:5px; }
    }
  `;

  customElements.define(tag, ThreadRssiCard);
  window.customCards ??= [];
  window.customCards.push({ type: tag, name: "Thread RSSI", description: "Thread links, signal strength and diagnostics" });
})();
