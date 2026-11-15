// View registry and navigation. Each views/*.js file registers itself with
// dash.addView(); dash.start() - run once by index.html after every script
// has loaded - builds the nav, wires swiping and the idle timer, initializes
// every view and connects the data layer to them.
const dash = (() => {
  const { byId, esc, icon } = ui;

  /* ---------- View registry ---------- */
  // A view is { name, init?, render, reset?, onConnected? }:
  //   name          - matches its <section class="view" data-view="..."> in index.html
  //   init()        - optional, once at startup: static texts, event listeners, timers
  //   render()      - redraw from ha.states etc.; called on every change and every 30s
  //   reset()       - optional, called on every view switch (e.g. close a sub-panel)
  //   onConnected() - optional, called after every (re)connect to Home Assistant
  const views = [];

  function addView(view) {
    views.push(view);
    return view;
  }

  // Redraws every view.
  function render() {
    views.forEach((view) => view.render());
  }

  /* ---------- Navigation ---------- */
  let viewOrder = [];   // swipeable view names, in swipe order
  let currentIndex = 0; // index into viewOrder of the visible view

  // Whether `name` is a swipeable view (i.e. listed in CONFIG.NAV).
  const hasView = (name) => viewOrder.includes(name);

  function showView(name) {
    const index = viewOrder.indexOf(name);
    if (index < 0) return;
    currentIndex = index;
    views.forEach((view) => view.reset?.());
    byId("track").style.transform = `translateX(calc(${-100 * index}% - ${8 * index}vw))`;
    document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.dataset.view === name));
  }

  // Swipe order follows CONFIG.NAV, so reorder the actual track nodes to match
  // (showView()'s transform math assumes DOM order == swipe order). Only views
  // wired into NAV are swipeable, so an unconfigured view (e.g. "actions" with
  // no ACTIONS set up) doesn't show up as a blank screen.
  function initViewOrder() {
    const navViews = new Set(CONFIG.NAV.filter((n) => n.view).map((n) => n.view));
    navViews.forEach((view) => {
      const el = byId("track").querySelector(`.view[data-view="${view}"]`);
      if (el) byId("track").appendChild(el);
    });
    viewOrder = [...document.querySelectorAll(".view")].map((v) => v.dataset.view).filter((v) => navViews.has(v));
  }

  // Each CONFIG.NAV entry is either an in-page view (swipeable) or a plain
  // link to another URL - render whichever kind it is.
  function navItemHtml(entry) {
    if (entry.view) return `<a href="#" class="glass" data-view="${esc(entry.view)}" aria-label="${esc(entry.label)}">${icon(entry.icon)}</a>`;
    return `<a href="${esc(entry.url)}" class="glass" aria-label="${esc(entry.label)}">${icon(entry.icon)}</a>`;
  }

  function initNav() {
    const nav = byId("nav");
    nav.setAttribute("aria-label", i18n.viewsLabel);
    nav.innerHTML = CONFIG.NAV.map(navItemHtml).join("");
    nav.addEventListener("click", (e) => {
      const link = e.target.closest("a[data-view]");
      if (link) {
        e.preventDefault();
        showView(link.dataset.view);
      }
    });
  }

  function initSwipe() {
    let startX = null, startY = 0;
    const viewport = byId("viewport");
    viewport.addEventListener("pointerdown", (e) => {
      startX = e.clientX;
      startY = e.clientY;
    });
    viewport.addEventListener("pointerup", (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      startX = null;
      const isHorizontalEnough = Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy);
      if (!isHorizontalEnough) return;
      const direction = dx < 0 ? 1 : -1; // swipe left -> next view, swipe right -> previous
      const nextIndex = Math.min(viewOrder.length - 1, Math.max(0, currentIndex + direction));
      showView(viewOrder[nextIndex]);
    });
  }

  // Return to the home view after CONFIG.RETURN_HOME_AFTER seconds without input.
  function initIdleReturn() {
    let idleTimer;
    const resetIdle = () => {
      clearTimeout(idleTimer);
      if (CONFIG.RETURN_HOME_AFTER > 0) idleTimer = setTimeout(() => showView("home"), CONFIG.RETURN_HOME_AFTER * 1000);
    };
    ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, resetIdle));
  }

  /* ---------- Start ---------- */
  function start() {
    document.documentElement.lang = LANG;
    document.title = i18n.pageTitle;
    initViewOrder();
    initNav();
    initSwipe();
    initIdleReturn();

    views.forEach((view) => view.init?.());
    showView("home");
    setInterval(render, 30000); // keep "since …" texts fresh

    ha.start({
      onStates: render,
      onForecast: render,
      onStatus: ui.setStatus,
      onConnected: () => views.forEach((view) => view.onConnected?.()),
    });
  }

  return { addView, showView, hasView, render, start };
})();
