// Bootstrap: wires up the static markup (nav, buttons, swipe, idle timer)
// and starts the data layer. Everything here runs once, in order, after
// i18n.js/icons.js/ha-client.js/render.js have defined their pieces.
document.documentElement.lang = LANG;
document.title = i18n.pageTitle;

initViews();

/* ---------- Nav & home-screen buttons ---------- */
byId("nav").setAttribute("aria-label", i18n.viewsLabel);
byId("nav").innerHTML = CONFIG.NAV.map((n) => n.view
  ? `<a href="#" class="glass" data-view="${esc(n.view)}" aria-label="${esc(n.label)}">${svg(n.icon)}</a>`
  : `<a href="${esc(n.url)}" class="glass" aria-label="${esc(n.label)}">${svg(n.icon)}</a>`
).join("");
byId("nav").addEventListener("click", (e) => {
  const link = e.target.closest("a[data-view]");
  if (link) { e.preventDefault(); showView(link.dataset.view); }
});

byId("weatherBtn").setAttribute("aria-label", i18n.weatherLabel);
byId("weatherBtn").addEventListener("click", () => showView("weather"));
byId("badge").addEventListener("click", () => {
  if (VIEWS.includes(CONFIG.BADGE_TARGET)) showView(CONFIG.BADGE_TARGET);
  else location.href = CONFIG.BADGE_TARGET;
});

/* ---------- Sensors tab ---------- */
byId("sensorsTitle").textContent = i18n.doorsWindowsTitle;
byId("grid").addEventListener("click", (e) => {
  const tile = e.target.closest(".sensor[data-id]");
  if (tile) openDetail(tile.dataset.id);
});
byId("detail").addEventListener("click", (e) => { if (e.target.closest(".back")) closeDetail(); });

/* ---------- Actions tab ---------- */
byId("actionsTitle").textContent = i18n.actionsTitle;
byId("actionsGrid").addEventListener("click", (e) => {
  const tile = e.target.closest(".action[data-id]");
  if (!tile) return;
  callAction(tile.dataset.id);
  if (MOMENTARY_DOMAINS.includes(tile.dataset.id.split(".")[0])) {
    tile.classList.add("is-pressed");
    setTimeout(() => tile.classList.remove("is-pressed"), 400);
  }
});

/* ---------- Swipe between views ---------- */
let startX = null, startY = 0;
const viewport = byId("viewport");
viewport.addEventListener("pointerdown", (e) => { startX = e.clientX; startY = e.clientY; });
viewport.addEventListener("pointerup", (e) => {
  if (startX === null) return;
  const dx = e.clientX - startX, dy = e.clientY - startY;
  startX = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)) return;
  const nextIndex = Math.min(VIEWS.length - 1, Math.max(0, currentIndex + (dx < 0 ? 1 : -1)));
  showView(VIEWS[nextIndex]);
});

/* ---------- Return to home view when idle ---------- */
let idleTimer;
function resetIdle() {
  clearTimeout(idleTimer);
  if (CONFIG.RETURN_HOME_AFTER > 0)
    idleTimer = setTimeout(() => showView("home"), CONFIG.RETURN_HOME_AFTER * 1000);
}
["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, resetIdle));

showView("home");
tick();
setInterval(tick, 1000);
setInterval(render, 30000); // keep "since …" texts fresh

CONFIG.TOKEN ? connect() : demo();
