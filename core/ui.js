// Shared UI helpers for the views: DOM and HTML helpers, icons, time
// formatting and the status pill. Stateless - views keep their own state.
const ui = (() => {
  const byId = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const round = (n) => (n == null || isNaN(n) ? "–" : Math.round(n));

  function setStatus(text, isError) {
    const statusEl = byId("status");
    statusEl.textContent = text || "";
    statusEl.classList.toggle("show", !!text);
    statusEl.classList.toggle("error", !!isError);
  }

  /* ---------- Icons ---------- */
  // <i> for a short alias from ICONS (assets/icons.js) or any Material Design
  // Icons name: icon("bulb"), icon("mdi:lightbulb").
  function icon(name = "") {
    const mdiName = (ICONS[name] || name.replace(/^mdi:/, "")).replace(/[^a-z0-9-]/g, "");
    return `<i class="mdi mdi-${mdiName}" aria-hidden="true"></i>`;
  }

  // <img> for a Home Assistant weather condition ("partlycloudy"), see
  // WEATHER_ICON_KEYS in assets/icons.js.
  function weatherIcon(condition, night = false) {
    const key = WEATHER_ICON_KEYS[condition]?.[night ? "night" : "day"] || "not-available";
    return `<img class="wi" src="${WEATHER_ICONS[key] || WEATHER_ICONS["not-available"]}" alt="">`;
  }
  const weatherLabel = (condition) => i18n.conditions[condition] || condition || "";

  /* ---------- Time formatting ---------- */
  // "14:05" / "02:05 PM", per CONFIG.LOCALE.
  const timeOfDay = (date) => date.toLocaleTimeString(CONFIG.LOCALE, { hour: "2-digit", minute: "2-digit" });

  // "seit 5 Min." / "5 min ago"; `long` adds the remainder (e.g. "2h 15m").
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

  // "14:05", "gestern 14:05" or "Mo 14:05".
  function clockTime(time) {
    const date = new Date(time),
      now = new Date();
    const timeLabel = timeOfDay(date);
    if (date.toDateString() === now.toDateString()) return timeLabel;
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return i18n.yesterday(timeLabel);
    return `${date.toLocaleDateString(CONFIG.LOCALE, { weekday: "short" })} ${timeLabel}`;
  }

  return { byId, esc, round, setStatus, icon, weatherIcon, weatherLabel, timeOfDay, since, clockTime };
})();
