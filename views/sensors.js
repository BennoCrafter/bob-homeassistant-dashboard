// Sensors view: door/window list, plus a detail panel per sensor with its
// 24h timeline and recent changes.
(() => {
  const { byId, esc, icon } = ui;

  let detailId = null; // sensor shown in the detail panel, null = list shown

  const view = dash.addView({
    name: "sensors",

    template: {
      view: `
        <div class="panel glass" id="sensorList">
          <h2 id="sensorsTitle"></h2>
          <div class="summary" id="summary"></div>
          <div class="grid" id="grid"></div>
        </div>
        <div class="panel glass detail" id="detail" hidden></div>`,
    },

    strings: {
      en: {
        title: "Doors & Windows",
        backLabel: "Back",
        noSensorsFound: "No door or window sensors found. Add their entity IDs under SENSORS in the config.",
        summaryOpen: (open, total) => `${open} of ${total} open`,
        summaryClosed: (total) => `All ${total} closed`,
        at: (hm) => `(${hm})`,
        last24h: "Last 24 hours",
        lastChanges: "Recent changes",
        members: "Contacts",
        noChanges24h: "No change in the last 24 hours",
        historyLoading: "Loading history …",
        eventOpened: "Opened",
        eventClosed: "Closed",
      },
      de: {
        title: "Türen & Fenster",
        backLabel: "Zurück",
        noSensorsFound:
          "Keine Tür- oder Fenstersensoren gefunden. Trag die Entity-IDs unter SENSORS in der Konfiguration ein.",
        summaryOpen: (open, total) => `${open} von ${total} offen`,
        summaryClosed: (total) => `Alle ${total} geschlossen`,
        at: (hm) => `(${hm} Uhr)`,
        last24h: "Letzte 24 Stunden",
        lastChanges: "Letzte Änderungen",
        members: "Kontakte",
        noChanges24h: "Keine Änderung in den letzten 24 Stunden",
        historyLoading: "Verlauf wird geladen …",
        eventOpened: "Geöffnet",
        eventClosed: "Geschlossen",
      },
    },

    init() {
      byId("sensorsTitle").textContent = this.t.title;
      byId("grid").dataset.layout = CONFIG.SENSOR_LAYOUT || "wide";
      byId("grid").addEventListener("click", (e) => {
        const tile = e.target.closest(".sensor[data-id]");
        if (tile) openDetail(tile.dataset.id);
      });
      byId("detail").addEventListener("click", (e) => {
        if (e.target.closest(".back")) closeDetail();
        const tile = e.target.closest(".sensor[data-id]");
        if (tile) openDetail(tile.dataset.id);
      });
    },

    render() {
      renderSensorList();
      if (detailId) renderDetail();
    },

    openDetail, // the home view's open-sensor cards jump straight to one
    reset: closeDetail,
    onConnected: loadDetailHistory, // history may have gaps after a disconnect
  });

  function renderSensorList() {
    const ids = entities.sensorIds().sort(entities.compareSensors);
    const openIds = ids.filter((id) => entities.isOpen(ha.states[id]));
    const grid = byId("grid");
    if (!ids.length) {
      byId("summary").textContent = "";
      grid.innerHTML = `<div class="empty">${esc(view.t.noSensorsFound)}</div>`;
      return;
    }
    byId("summary").textContent = openIds.length
      ? view.t.summaryOpen(openIds.length, ids.length)
      : view.t.summaryClosed(ids.length);

    // "wide" layout: open sensors share one content-sized row above the columns.
    const openRow = CONFIG.SENSOR_LAYOUT === "wide" || !CONFIG.SENSOR_LAYOUT;
    if (!openRow) {
      grid.innerHTML = ids.map(sensorTile).join("");
      return;
    }
    const closedIds = ids.filter((id) => !openIds.includes(id));
    grid.innerHTML =
      (openIds.length ? `<div class="open-row">${openIds.map(sensorTile).join("")}</div>` : "") +
      closedIds.map(sensorTile).join("");
  }

  function sensorTile(id) {
    const state = ha.states[id];
    return `<button type="button" class="sensor tile ${entities.isOpen(state) ? "is-open" : ""}" data-id="${esc(id)}">
      <span class="s-icon">${icon(entities.sensorIcon(id))}</span>
      <span class="meta"><span class="name">${esc(entities.nameOf(id))}</span><span class="since">${esc(ui.since(state.last_changed))}</span></span>
      <span class="state">${esc(entities.stateText(id, state.state))}</span></button>`;
  }

  /* ---------- Detail panel ---------- */
  function openDetail(id) {
    detailId = id;
    byId("sensorList").hidden = true;
    byId("detail").hidden = false;
    renderDetail();
    loadDetailHistory();
  }
  function closeDetail() {
    detailId = null;
    byId("detail").hidden = true;
    byId("sensorList").hidden = false;
  }

  // (Re)fetch the open detail's history, redrawing if it's still open by then.
  function loadDetailHistory() {
    const id = detailId;
    if (id)
      ha.loadHistory(id).then(() => {
        if (detailId === id) renderDetail();
      });
  }

  // Each open stretch in `history` as { leftPct, widthPct } of the window
  // [start, end]. A stretch runs until the next recorded change, or `end` if
  // it's still ongoing (i.e. it's the last entry).
  function openStretches(history, start, end) {
    const span = end - start;
    return history.flatMap((entry, i) => {
      if (entities.stateStatus(entry.s) !== "open") return [];
      const isLastEntry = i + 1 === history.length;
      const segStart = Math.max(entry.t, start);
      const segEnd = isLastEntry ? end : history[i + 1].t;
      if (segEnd <= segStart) return [];
      return [
        {
          leftPct: ((segStart - start) / span) * 100,
          widthPct: Math.max(0.5, ((segEnd - segStart) / span) * 100), // floor so short blips stay visible
        },
      ];
    });
  }

  function renderDetail() {
    const state = ha.states[detailId];
    if (!state) return closeDetail();
    const open = entities.isOpen(state);
    const changedAt = Date.parse(state.last_changed);
    const kind = i18n.kinds[state.attributes?.device_class] || "";

    // Undefined while ha.loadHistory()'s request is in flight.
    const history = ha.history[detailId];
    let timeline = `<div class="d-label">${esc(view.t.historyLoading)}</div>`;
    let events = "";
    if (history) {
      const end = Date.now(),
        start = end - ha.HISTORY_MS;
      const bars = openStretches(history, start, end)
        .map(({ leftPct, widthPct }) => `<span style="left:${leftPct}%;width:${widthPct}%"></span>`)
        .join("");
      // Label every quarter of the window, plus "now" at the end.
      const ticks = [0, 1, 2, 3]
        .map((quarter) => ui.clockTime(start + (quarter * ha.HISTORY_MS) / 4).replace(i18n.yesterday(""), ""))
        .concat(i18n.now);
      timeline = `<div class="d-label">${esc(view.t.last24h)}</div><div class="bar">${bars}</div>
        <div class="ticks">${ticks.map((tick) => `<span>${esc(tick)}</span>`).join("")}</div>`;

      // Most recent 6 open/close events, newest first (skip the first entry,
      // which is just the state the sensor happened to be in 24h ago).
      const changes = history
        .slice(1)
        .filter((entry) => entities.stateStatus(entry.s) !== "unavailable")
        .reverse()
        .slice(0, 6);
      events = changes.length
        ? `<div><div class="d-label">${esc(view.t.lastChanges)}</div><div class="events">${changes.map(eventTile).join("")}</div></div>`
        : `<div class="d-label">${esc(view.t.noChanges24h)}</div>`;
    }

    // A group (e.g. "Kellerfenster") lists its contacts, each opening its own detail.
    const members = entities.membersOf(detailId).sort(entities.compareSensors);
    const memberList = members.length
      ? `<div><div class="d-label">${esc(view.t.members)}</div><div class="grid">${members.map(sensorTile).join("")}</div></div>`
      : "";

    byId("detail").innerHTML = `
      <div class="d-head">
        <button type="button" class="back" aria-label="${esc(view.t.backLabel)}">${icon("back")}</button>
        <div><h2>${esc(entities.nameOf(detailId))}</h2>${kind ? `<div class="kind">${esc(kind)}</div>` : ""}</div>
      </div>
      <div class="d-now ${open ? "is-open" : ""}">
        <span class="icon">${icon(entities.sensorIcon(detailId))}</span>
        <div><div class="d-state">${esc(entities.stateText(detailId, state.state, true))}</div>
          <div class="d-since">${esc(ui.since(state.last_changed, true))}${isNaN(changedAt) ? "" : ` ${esc(view.t.at(ui.clockTime(changedAt)))}`}</div></div>
      </div>
      ${memberList}
      <div>${timeline}</div>
      ${events}`;
  }
  // One "Opened 14:05" entry in the detail's recent changes.
  function eventTile(change) {
    const opened = entities.stateStatus(change.s) === "open";
    const text = entities.stateText(detailId, change.s);
    // A sensor's own open value (e.g. "zwischendrinnen") is shown as-is.
    const label = text === change.s ? text : opened ? view.t.eventOpened : view.t.eventClosed;
    return `<div class="ev tile"><span class="dot ${opened ? "on" : ""}"></span><span>${esc(label)}</span><span class="t">${esc(ui.clockTime(change.t))}</span></div>`;
  }
})();
