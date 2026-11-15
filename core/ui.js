// Shared UI plumbing for the views in views/: DOM/formatting helpers, the
// status pill, and the view registry. Each views/*.js file calls addView()
// with its own init/render, so adding a view never means editing this file.
const byId = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const round = (n) => (n == null || isNaN(n) ? "–" : Math.round(n));

function setStatus(text, isError) {
  const statusEl = byId("status");
  statusEl.textContent = text || "";
  statusEl.classList.toggle("show", !!text);
  statusEl.classList.toggle("error", !!isError);
}

/* ---------- View registry ---------- */
// A view is { name, init, render, reset?, onConnected? }:
//   name         - matches its <section class="view" data-view="..."> in index.html
//   init()       - optional, once at startup: static texts, event listeners, timers
//   render()     - redraw from the data in ha-client.js; called on every change
//   reset()      - optional, called on every view switch (e.g. close a sub-panel)
//   onConnected()- optional, called after every (re)connect to Home Assistant
const views = [];
const addView = (view) => views.push(view);

// Redraws every view. Called on every data change and every 30s.
function render() {
  views.forEach((view) => view.render());
}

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
  const date = new Date(time), now = new Date();
  const timeLabel = timeOfDay(date);
  if (date.toDateString() === now.toDateString()) return timeLabel;
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return i18n.yesterday(timeLabel);
  return `${date.toLocaleDateString(CONFIG.LOCALE, { weekday: "short" })} ${timeLabel}`;
}
