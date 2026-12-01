// View registry and navigation. Each views/*.js file registers itself with
// dash.addView(); dash.start() - run once by index.html after every script
// has loaded - builds the nav, wires swiping and the idle timer, initializes
// every view and connects the data layer to them.
const dash = (() => {
  const { byId, esc, icon } = ui;

  /* ---------- View registry ---------- */
  // A view is an object with:
  //   name          - unique id; list it in CONFIG.NAV to make it a swipeable page
  //   template      - optional { view?, overlay? } HTML: `view` fills the view's
  //                   page (a <section>, see view.el), `overlay` is added to <body>
  //                   for full-screen layers like dialogs
  //   strings       - optional { en: {...}, de: {...} } UI texts, read as view.t
  //                   (English fills in keys a language lacks)
  //   init()        - optional, once at startup: static texts, event listeners, timers
  //   render()      - redraw from ha.states etc.; called on every change and every 30s
  //   reset()       - optional, called on every view switch (e.g. close a sub-panel)
  //   onConnected() - optional, called after every (re)connect to Home Assistant
  // addView() returns the view with `t` set (and `el`, from dash.start() on),
  // so helper functions outside the object can use them too.
  const views = [];

  function addView(view) {
    view.t = { ...view.strings?.en, ...view.strings?.[LANG] };
    views.push(view);
    return view;
  }

  const getView = (name) => views.find((view) => view.name === name);

  // Redraws every view.
  function render() {
    views.forEach((view) => view.render());
  }

  /* ---------- Navigation ---------- */
  let viewOrder = []; // swipeable view names, in swipe order
  let currentIndex = 0; // index into viewOrder of the visible view

  // Whether `name` is a swipeable view (i.e. listed in CONFIG.NAV).
  const hasView = (name) => viewOrder.includes(name);

  // Track position for view `index`, shifted by `dragPx` while a finger drags it.
  const trackTransform = (index, dragPx) => `translateX(calc(${-100 * index}% - ${8 * index}vw + ${dragPx}px))`;

  function showView(name) {
    const index = viewOrder.indexOf(name);
    if (index < 0) return;
    currentIndex = index;
    document.body.dataset.view = name;
    views.forEach((view) => view.reset?.());
    byId("track").style.transition = "";
    byId("track").style.transform = trackTransform(index, 0);
    document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.dataset.view === name));
  }

  // Creates every view's page and overlays from its template. Pages go into
  // the track in CONFIG.NAV order (showView()'s transform math assumes DOM
  // order == swipe order). Only views listed in NAV are swipeable; the others'
  // pages are hidden, so an unconfigured view (e.g. "actions" with no ACTIONS
  // set up) doesn't show up as a blank screen.
  function mountViews() {
    const navViews = CONFIG.NAV.filter((n) => n.view).map((n) => n.view);
    const navIndex = (view) => (navViews.includes(view.name) ? navViews.indexOf(view.name) : Infinity);
    [...views]
      .sort((a, b) => navIndex(a) - navIndex(b))
      .forEach((view) => {
        if (view.template?.view != null) {
          view.el = document.createElement("section");
          view.el.className = "view";
          view.el.dataset.view = view.name;
          view.el.hidden = !navViews.includes(view.name);
          view.el.innerHTML = view.template.view;
          byId("track").appendChild(view.el);
        }
        if (view.template?.overlay) document.body.insertAdjacentHTML("beforeend", view.template.overlay);
      });
    viewOrder = navViews.filter((name) => views.some((view) => view.name === name && view.el));
  }

  // Each CONFIG.NAV entry is either an in-page view (swipeable) or a plain
  // link to another URL - render whichever kind it is.
  function navItemHtml(entry) {
    if (entry.view)
      return `<a href="#" class="glass" data-view="${esc(entry.view)}" aria-label="${esc(entry.label)}">${icon(entry.icon)}</a>`;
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

  // The track follows the finger; on release it moves on when dragged a fifth
  // of the width or flicked, else springs back. It gives way at the first and
  // last view. A drag also swallows the click that ends it, so swiping across
  // a button (e.g. an action tile) doesn't press it.
  function initSwipe() {
    const viewport = byId("viewport"),
      track = byId("track");
    let drag = null; // { id, x, y, time, dx, horizontal }
    let swallowClick = false;

    viewport.addEventListener("pointerdown", (e) => {
      swallowClick = false;
      if (e.isPrimary) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, dx: 0, horizontal: null };
    });
    viewport.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (drag.horizontal === null) {
        if (Math.hypot(dx, dy) < 10) return; // still a tap
        drag.horizontal = Math.abs(dx) > Math.abs(dy);
        if (!drag.horizontal) return (drag = null); // vertical: let the panel scroll
        viewport.setPointerCapture(e.pointerId);
        track.style.transition = "none";
      }
      const pastEnd = (dx > 0 && currentIndex === 0) || (dx < 0 && currentIndex === viewOrder.length - 1);
      drag.dx = pastEnd ? dx / 4 : dx;
      track.style.transform = trackTransform(currentIndex, drag.dx);
    });
    const release = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { dx, horizontal, time } = drag;
      drag = null;
      if (!horizontal) return;
      swallowClick = true;
      const flicked = Math.abs(dx) > 30 && Math.abs(dx) / (e.timeStamp - time) > 0.5; // px/ms
      const moved = e.type === "pointerup" && (flicked || Math.abs(dx) > viewport.clientWidth / 5);
      const direction = dx < 0 ? 1 : -1; // swipe left -> next view, swipe right -> previous
      const nextIndex = moved ? Math.min(viewOrder.length - 1, Math.max(0, currentIndex + direction)) : currentIndex;
      showView(viewOrder[nextIndex]);
    };
    viewport.addEventListener("pointerup", release);
    viewport.addEventListener("pointercancel", release);
    viewport.addEventListener(
      "click",
      (e) => {
        if (!swallowClick) return;
        swallowClick = false;
        e.preventDefault();
        e.stopPropagation();
      },
      true,
    );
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
    background.applyToPage();
    mountViews();
    initNav();
    initSwipe();
    initIdleReturn();

    views.forEach((view) => view.init?.());
    showView("home");
    setInterval(render, 30000); // keep "since …" texts fresh
    // Served by server.py: reload when the settings panel saves
    if (typeof SETTINGS_VERSION !== "undefined")
      setInterval(async () => {
        const version = await fetch("api/version", { cache: "no-store" }).then(
          (r) => r.text(),
          () => SETTINGS_VERSION,
        );
        if (version !== SETTINGS_VERSION) location.reload();
      }, 10000);

    ha.start({
      onStates: render,
      onForecast: render,
      onStatus: ui.setStatus,
      onConnected: () => views.forEach((view) => view.onConnected?.()),
    });
  }

  return { addView, getView, showView, hasView, render, start };
})();
