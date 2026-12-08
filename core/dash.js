// View registry and navigation; index.html calls dash.start() once every script has loaded.
const dash = (() => {
  const { byId, esc, icon } = ui;

  /* ---------- View registry ---------- */
  // The view object's shape: see "Adding a view" in the README.
  const views = [];

  function addView(view) {
    view.t = i18n[view.name] || {};
    views.push(view);
    return view;
  }

  const getView = (name) => views.find((view) => view.name === name);

  // HA sends state changes in bursts: one redraw per frame at most, and none mid-swipe (one follows the release)
  let renderQueued = false,
    renderPending = false,
    dragging = false;
  function render() {
    renderPending = true;
    if (renderQueued || dragging) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      if (dragging || !renderPending) return;
      renderPending = false;
      views.forEach((view) => view.render());
    });
  }

  /* ---------- Navigation ---------- */
  let viewOrder = []; // swipeable view names, in swipe order
  let currentIndex = 0; // index into viewOrder of the visible view

  // Whether `name` is a swipeable view (i.e. listed in CONFIG.NAV).
  const hasView = (name) => viewOrder.includes(name);
  const startView = () => (hasView(CONFIG.START_VIEW) ? CONFIG.START_VIEW : "home");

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

  // DOM order must equal swipe order (showView()'s transform math); views not in NAV stay hidden.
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

  // A NAV entry is either a view or a link to another URL.
  function navItemHtml(entry) {
    if (entry.view)
      return `<a href="#" class="glass" data-view="${esc(entry.view)}" aria-label="${esc(entry.label)}">${icon(entry.icon)}</a>`;
    return `<a href="${esc(entry.url)}" class="glass" aria-label="${esc(entry.label)}">${icon(entry.icon)}</a>`;
  }

  function initNav() {
    const nav = byId("nav");
    nav.setAttribute("aria-label", i18n.viewsLabel);
    nav.innerHTML = CONFIG.NAV.map(navItemHtml).join("");
    document.documentElement.style.setProperty("--nav-count", Math.max(CONFIG.NAV.length, 1));
    // A long press on the last item toggles the ?perf readout (no URL to edit on a kiosk)
    let holdTimer,
      held = false;
    const last = () => nav.querySelector("a:last-of-type");
    nav.addEventListener("pointerdown", (e) => {
      held = false;
      if (e.target.closest("a") !== last()) return;
      holdTimer = setTimeout(() => {
        held = true;
        perfReadout();
      }, 800);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((type) =>
      nav.addEventListener(type, () => clearTimeout(holdTimer)),
    );
    nav.addEventListener("contextmenu", (e) => e.preventDefault()); // Android's long-press menu
    nav.addEventListener("click", (e) => {
      if (held) {
        held = false;
        return e.preventDefault();
      }
      const link = e.target.closest("a[data-view]");
      if (link) {
        e.preventDefault();
        showView(link.dataset.view);
      }
    });
  }

  // Moves on past a fifth of the width or a flick; a drag swallows its closing click so swiping over a button doesn't press it.
  function initSwipe() {
    const viewport = byId("viewport"),
      track = byId("track");
    let drag = null; // { id, x, y, time, dx, horizontal }
    let swallowClick = false;

    viewport.addEventListener("pointerdown", (e) => {
      swallowClick = false;
      if (e.isPrimary)
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, dx: 0, horizontal: null };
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
        dragging = true;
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
      dragging = false;
      if (renderPending) render();
      swallowClick = true;
      const flicked = Math.abs(dx) > 30 && Math.abs(dx) / (e.timeStamp - time) > 0.5; // px/ms
      // pointercancel counts too: Android WebViews (Echo Show) cancel some swipes midway
      const moved = flicked || Math.abs(dx) > viewport.clientWidth / 5;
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

    // One view over: +1 next, -1 previous
    const step = (direction) =>
      showView(viewOrder[Math.min(viewOrder.length - 1, Math.max(0, currentIndex + direction))]);
    // Trackpads: a two-finger sideways swipe arrives as horizontal wheel events, one step per gesture
    // (the gesture's momentum keeps sending events, so it's done once they pause)
    let wheelX = 0,
      wheelDone = false,
      wheelTimer;
    viewport.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical: let the panel scroll
        e.preventDefault(); // no browser back/forward gesture
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => ((wheelX = 0), (wheelDone = false)), 200);
        if (wheelDone) return;
        wheelX += e.deltaX;
        if (Math.abs(wheelX) < 60) return;
        wheelDone = true;
        step(Math.sign(wheelX));
      },
      { passive: false },
    );
    // A mouse's back/forward side buttons, and the arrow keys
    addEventListener("mouseup", (e) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault(); // instead of the browser's history back/forward
      step(e.button === 4 ? 1 : -1);
    });
    addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") step(e.key === "ArrowRight" ? 1 : -1);
    });
  }

  function initIdleReturn() {
    let idleTimer;
    const resetIdle = () => {
      clearTimeout(idleTimer);
      if (CONFIG.RETURN_HOME_AFTER > 0)
        idleTimer = setTimeout(() => showView(startView()), CONFIG.RETURN_HOME_AFTER * 1000);
    };
    ["pointerdown", "keydown", "wheel"].forEach((ev) => document.addEventListener(ev, resetIdle));
  }

  /* ---------- Start ---------- */
  // ?perf (or a long press on the last nav item; again to hide it): frames per second and the longest frame
  // of each second, top left, to tell how a device copes. Counting frames asks for every one, which costs a
  // little itself: read the numbers as a lower bound.
  function perfReadout() {
    const shown = document.querySelector(".perf-readout");
    if (shown) return shown.remove();
    const readout = document.createElement("div");
    readout.className = "perf-readout";
    document.body.appendChild(readout);
    let frames = 0,
      longest = 0,
      last = performance.now(),
      second = last;
    requestAnimationFrame(function tick(now) {
      if (!readout.isConnected) return;
      frames++;
      longest = Math.max(longest, now - last);
      last = now;
      if (now - second >= 1000) {
        readout.textContent = `${Math.round((frames * 1000) / (now - second))} fps · longest ${Math.round(longest)} ms`;
        frames = longest = 0;
        second = now;
      }
      requestAnimationFrame(tick);
    });
  }

  function start() {
    document.documentElement.lang = LANG;
    document.title = i18n.pageTitle;
    background.applyToPage();
    mountViews();
    initNav();
    initSwipe();
    initIdleReturn();

    views.forEach((view) => view.init?.());
    showView(startView());
    if (new URLSearchParams(location.search).has("perf")) perfReadout();
    setInterval(render, 30000); // keep "since …" texts fresh
    // Served by server.py: reload when the settings panel saves
    if (typeof SETTINGS_VERSION !== "undefined")
      setInterval(async () => {
        const version = await fetch("api/version", { cache: "no-store" }).then(
          (r) => r.text(),
          () => SETTINGS_VERSION,
        );
        // Not mid-song: reloading would cut off the Christmas music; it reloads once that stops
        if (version !== SETTINGS_VERSION && !document.documentElement.classList.contains("music-on")) location.reload();
      }, 2000); // a few bytes each time, so a saved change shows within seconds

    ha.on("states", render);
    ha.on("forecast", render);
    // Shown once the first states are in (or after 5 s, then with the status pill saying why)
    // In a frame, so the first render (queued for the next frame too) is on screen before the fade
    const ready = () => requestAnimationFrame(() => document.documentElement.classList.remove("loading"));
    ha.on("states", ready);
    setTimeout(ready, 5000);
    ha.on("status", ui.setStatus);
    ha.on("connected", () => views.forEach((view) => view.onConnected?.()));
    // ?preview=1: the panel's live previews send unsaved settings to show (views' onPreview applies them)
    if (new URLSearchParams(location.search).has("preview"))
      addEventListener("message", (e) => {
        if (e.origin !== location.origin || e.data?.type !== "preview") return;
        // Keys as the panel has them: "ALARM.HINT_STYLE" is CONFIG.ALARM.HINT_STYLE
        for (const [key, value] of Object.entries(e.data.config)) settings.setPath(CONFIG, key, value);
        background.applyToPage();
        views.forEach((view) => view.onPreview?.());
        if (e.data.view && hasView(e.data.view)) showView(e.data.view);
        render();
      });
    ha.start();
  }

  return { addView, getView, showView, hasView, render, start };
})();
