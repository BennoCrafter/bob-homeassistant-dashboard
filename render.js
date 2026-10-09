// Everything that touches the DOM: the clock, view switching, and rendering
// weather/sensor state into HTML. Reads data from ha-client.js's `states` /
// `forecast` / `sensorHistory`, never writes it. To add a new view, add a
// `.view[data-view]` section in index.html, a render function here, and
// call it from render() (or on its own schedule, like renderWeather()).
const byId = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const round = (n) => (n == null || isNaN(n) ? "–" : Math.round(n));

function setStatus(text, isError) {
  const statusEl = byId("status");
  statusEl.textContent = text || "";
  statusEl.classList.toggle("show", !!text);
  statusEl.classList.toggle("error", !!isError);
}

/* ---------- Clock ---------- */
function tick() {
  const now = new Date();
  byId("clock").textContent = now.toLocaleTimeString(CONFIG.LOCALE, { hour: "2-digit", minute: "2-digit" });
  byId("date").textContent = now.toLocaleDateString(CONFIG.LOCALE, { weekday: "long", day: "numeric", month: "long" });
}

/* ---------- Views, navigation, swipe ---------- */
let VIEWS = [];
let currentIndex = 0;
let detailId = null;

// Swipe order follows CONFIG.NAV, so reorder the actual track nodes to match
// (showView()'s transform math assumes DOM order == swipe order). Only views
// wired into NAV are swipeable, so an unconfigured view (e.g. "actions" with
// no ACTIONS set up) doesn't show up as a blank screen.
function initViews() {
  const navViews = new Set(CONFIG.NAV.filter((n) => n.view).map((n) => n.view));
  navViews.forEach((view) => {
    const el = byId("track").querySelector(`.view[data-view="${view}"]`);
    if (el) byId("track").appendChild(el);
  });
  VIEWS = [...document.querySelectorAll(".view")].map((v) => v.dataset.view).filter((v) => navViews.has(v));
}

function showView(name) {
  const index = VIEWS.indexOf(name);
  if (index < 0) return;
  currentIndex = index;
  closeDetail();
  byId("track").style.transform = `translateX(calc(${-100 * index}% - ${8 * index}vw))`;
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.dataset.view === name));
}

/* ---------- Sensor naming & selection ---------- */
const OPENING_CLASSES = ["door", "window", "garage_door", "opening"];

// Strip the configured regex (e.g. "sensor"), then collapse adjacent duplicate
// words - HA often yields "Tür Tür" when the device and entity share a name.
const cleanName = (name) => {
  if (CONFIG.NAME_CLEAN_REGEX) name = name.replace(CONFIG.NAME_CLEAN_REGEX, "");
  const words = name.replace(/\s+/g, " ").trim().split(" ");
  return words.filter((w, i) => i === 0 || w.toLowerCase() !== words[i - 1].toLowerCase()).join(" ");
};
const nameOf = (id) => cleanName(states[id]?.attributes?.friendly_name || id.split(".")[1]);

function sensorIds() {
  if (CONFIG.SENSORS.length) return CONFIG.SENSORS.filter((id) => states[id]);
  return Object.keys(states).filter((id) =>
    id.startsWith("binary_sensor.") && OPENING_CLASSES.includes(states[id].attributes?.device_class));
}

/* ---------- Weather ---------- */
function renderWeather() {
  const weather = states[CONFIG.WEATHER];
  if (!weather) return;
  const attrs = weather.attributes;
  const unit = attrs.temperature_unit || "°C";
  const label = wxLabel(weather.state);
  const icon = wxIcon(weather.state, isNight());
  const place = CONFIG.LOCATION || attrs.friendly_name || "";

  byId("weatherBtn").innerHTML =
    `${icon}${round(attrs.temperature)} ${esc(unit)}<span class="cond">${esc(label)}</span>` +
    (place ? `<span class="loc">${esc(place)}</span>` : "");

  byId("wxLoc").innerHTML = place ? `${svg("pin")}${esc(place)}` : "";

  const details = [];
  if (attrs.apparent_temperature != null) details.push([svg("thermo"), i18n.feelsLike(round(attrs.apparent_temperature), unit)]);
  if (attrs.humidity != null) details.push([svg("drop"), i18n.humidity(round(attrs.humidity))]);
  if (attrs.wind_speed != null) details.push([svg("wind"), i18n.wind(round(attrs.wind_speed), attrs.wind_speed_unit || "km/h")]);
  byId("wxNow").innerHTML = `
    ${icon}
    <span class="temp">${round(attrs.temperature)}°</span>
    <span class="info"><div class="cond">${esc(label)}</div>
      ${details.map(([rowIcon, rowText]) => `<div class="row">${rowIcon}${esc(rowText)}</div>`).join("")}</span>`;

  const today = new Date().toDateString();
  byId("wxDays").innerHTML = forecast.slice(0, CONFIG.FORECAST_DAYS).map((day) => {
    const date = new Date(day.datetime);
    const weekday = date.toDateString() === today ? i18n.now : date.toLocaleDateString(CONFIG.LOCALE, { weekday: "short" });
    const rain = day.precipitation_probability != null ? `${svg("drop")}${round(day.precipitation_probability)} %` : "";
    return `<div class="day tile"><span class="wd">${esc(weekday)}</span>${wxIcon(day.condition)}
      <span>${round(day.temperature)}°</span><span class="lo">${round(day.templow)}°</span><span class="rain">${rain}</span></div>`;
  }).join("");
}

/* ---------- Render orchestrator ---------- */
// Called on every state change (and every 30s) to refresh everything on
// screen. Each view has its own render function; add a call here for a new one.
function render() {
  renderWeather();
  renderActions();
  renderSensors();
  if (detailId) renderDetail();
}

/* ---------- Sensors overview ---------- */
function renderSensors() {
  const ids = sensorIds().sort((a, b) =>
    (states[b].state === "on") - (states[a].state === "on") || nameOf(a).localeCompare(nameOf(b), CONFIG.LOCALE));
  const openIds = ids.filter((id) => states[id].state === "on");
  const anyOpen = openIds.length > 0;

  byId("badge").classList.toggle("is-open", anyOpen);
  byId("badgeIcon").innerHTML = svg(anyOpen ? "unlock" : "lock");
  byId("badgeCount").hidden = true;
  if (!ids.length) {
    byId("badgeTitle").textContent = i18n.noSensors;
    byId("badgeSub").textContent = i18n.noSensorsHint;
  } else if (anyOpen) {
    if (CONFIG.BADGE_STYLE === "list") {
      byId("badgeTitle").textContent = i18n.openCount(openIds.length);
      byId("badgeSub").textContent = openIds.map(nameOf).join(", ");
    } else {
      byId("badgeTitle").textContent = nameOf(openIds[0]);
      byId("badgeSub").textContent = "";
      if (openIds.length > 1) {
        byId("badgeCount").textContent = `${openIds.length}`;
        byId("badgeCount").hidden = false;
      }
    }
  }
  // Nothing to report when everything is closed: hide the badge entirely
  byId("badge").hidden = ids.length > 0 && !anyOpen;

  byId("summary").textContent = ids.length
    ? (anyOpen ? i18n.summaryOpen(openIds.length, ids.length) : i18n.summaryClosed(ids.length)) : "";
  byId("grid").innerHTML = ids.length
    ? ids.map((id) => {
        const state = states[id];
        const label = state.state === "on" ? i18n.open : state.state === "off" ? i18n.closed : i18n.unavailable;
        return `<button type="button" class="sensor tile ${state.state === "on" ? "is-open" : ""}" data-id="${esc(id)}">
          <span class="dot"></span>
          <span class="meta"><span class="name">${esc(nameOf(id))}</span><span class="since">${esc(since(state.last_changed))}</span></span>
          <span class="state">${esc(label)}</span></button>`;
      }).join("")
    : `<div class="empty">${esc(i18n.noSensorsFound)}</div>`;
}

/* ---------- Actions ---------- */
// Icon shown when an action entry doesn't set its own `icon`.
function defaultActionIcon(domain, state) {
  if (domain === "lock") return state === "locked" ? "lock" : "unlock";
  if (domain === "light") return "bulb";
  if (MOMENTARY_DOMAINS.includes(domain)) return "bolt";
  return "toggle";
}

function renderActions() {
  const actions = CONFIG.ACTIONS || [];
  byId("actionsGrid").innerHTML = actions.length
    ? actions.map((action) => {
        const state = states[action.entity];
        const domain = action.entity.split(".")[0];
        const on = !MOMENTARY_DOMAINS.includes(domain) && state?.state === "on";
        const icon = action.icon || defaultActionIcon(domain, state?.state);
        return `<button type="button" class="action tile ${on ? "is-on" : ""} ${state ? "" : "is-unavailable"}" data-id="${esc(action.entity)}">
          <span class="icon">${svg(icon)}</span>
          <span class="label">${esc(action.label || nameOf(action.entity))}</span></button>`;
      }).join("")
    : `<div class="empty">${esc(i18n.noActions)}</div>`;
}

/* ---------- Time helpers ---------- */
function since(iso, long = false) {
  const time = Date.parse(iso);
  if (isNaN(time)) return "";
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return i18n.justNow;
  if (minutes < 60) return i18n.minsAgo(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return i18n.hoursAgo(hours, long ? minutes % 60 : 0);
  const days = Math.floor(hours / 24);
  return i18n.daysAgo(days, long ? hours % 24 : 0);
}
function clockTime(time) {
  const date = new Date(time), now = new Date();
  const timeLabel = date.toLocaleTimeString(CONFIG.LOCALE, { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === now.toDateString()) return timeLabel;
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return i18n.yesterday(timeLabel);
  return `${date.toLocaleDateString(CONFIG.LOCALE, { weekday: "short" })} ${timeLabel}`;
}

/* ---------- Sensor detail ---------- */
function openDetail(id) {
  detailId = id;
  byId("sensorList").hidden = true;
  byId("detail").hidden = false;
  renderDetail();
  loadHistory(id);
}
function closeDetail() {
  detailId = null;
  byId("detail").hidden = true;
  byId("sensorList").hidden = false;
}

function renderDetail() {
  const state = states[detailId];
  if (!state) return closeDetail();
  const open = state.state === "on";
  const label = open ? i18n.stateOpen : state.state === "off" ? i18n.stateClosed : i18n.stateUnavailable;
  const changedAt = Date.parse(state.last_changed);
  const kind = i18n.kinds[state.attributes?.device_class] || "";

  const DAY = 864e5, end = Date.now(), start = end - DAY;
  const history = sensorHistory[detailId];
  let timeline = `<div class="d-label">${esc(i18n.historyLoading)}</div>`;
  let events = "";
  if (history) {
    const segments = history.map((entry, i) => {
      if (entry.s !== "on") return "";
      const segStart = Math.max(entry.t, start), segEnd = i + 1 < history.length ? history[i + 1].t : end;
      if (segEnd <= segStart) return "";
      return `<span style="left:${((segStart - start) / DAY) * 100}%;width:${Math.max(0.5, ((segEnd - segStart) / DAY) * 100)}%"></span>`;
    }).join("");
    const ticks = [0, 1, 2, 3].map((i) => clockTime(start + i * DAY / 4).replace(i18n.yesterday(""), "")).concat(i18n.now);
    timeline = `<div class="d-label">${esc(i18n.last24h)}</div><div class="bar">${segments}</div>
      <div class="ticks">${ticks.map((tick) => `<span>${esc(tick)}</span>`).join("")}</div>`;

    const changes = history.slice(1).filter((entry) => entry.s === "on" || entry.s === "off").reverse().slice(0, 6);
    events = changes.length
      ? `<div><div class="d-label">${esc(i18n.lastChanges)}</div><div class="events">${changes.map((change) =>
          `<div class="ev tile"><span class="dot ${change.s === "on" ? "on" : ""}"></span><span>${change.s === "on" ? esc(i18n.eventOpened) : esc(i18n.eventClosed)}</span><span class="t">${esc(clockTime(change.t))}</span></div>`
        ).join("")}</div></div>`
      : `<div class="d-label">${esc(i18n.noChanges24h)}</div>`;
  }

  byId("detail").innerHTML = `
    <div class="d-head">
      <button type="button" class="back" aria-label="${esc(i18n.backLabel)}">${svg("back")}</button>
      <div><h2>${esc(nameOf(detailId))}</h2>${kind ? `<div class="kind">${esc(kind)}</div>` : ""}</div>
    </div>
    <div class="d-now ${open ? "is-open" : ""}">
      <span class="icon">${svg(open ? "unlock" : "lock")}</span>
      <div><div class="d-state">${esc(label)}</div>
        <div class="d-since">${esc(since(state.last_changed, true))}${isNaN(changedAt) ? "" : ` ${esc(i18n.at(clockTime(changedAt)))}`}</div></div>
    </div>
    <div>${timeline}</div>
    ${events}`;
}
