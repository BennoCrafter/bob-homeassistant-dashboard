// Home view: clock, date, weather button, and the open-sensors badge or cards.
(() => {
  const { byId, esc, icon, round } = ui;

  const view = dash.addView({
    name: "home",

    template: {
      view: `
        <button class="clock" id="clock" type="button" disabled>--:--</button>
        <div class="date" id="date"></div>
        <div class="alarm-hint" id="alarmHint" hidden></div>
        <button class="weather-btn" id="weatherBtn" type="button"></button>
        <button class="badge glass" id="badge" type="button" hidden>
          <span class="count" id="badgeCount" hidden></span>
          <span class="head">
            <span class="icon" id="badgeIcon"></span>
            <span class="title" id="badgeTitle">…</span>
          </span>
          <span class="sub" id="badgeSub"></span>
        </button>
        <div class="open-cards" id="openCards" hidden></div>`,
    },

    init() {
      byId("weatherBtn").setAttribute("aria-label", this.t.weatherLabel);
      byId("weatherBtn").addEventListener("click", () => dash.showView("weather"));
      byId("badge").addEventListener("click", () => openTarget());
      byId("openCards").addEventListener("click", (e) => {
        const card = e.target.closest("[data-id]");
        if (card) openTarget(card.querySelector(".count") ? undefined : card.dataset.id); // with the count: the list
      });
      addEventListener("resize", renderBadge); // whether the cards fit in one row
      applyLayout(CONFIG.HOME_LAYOUT);
      tickClock();
      setInterval(tickClock, 1000);
    },

    // The panel's live preview changed CONFIG (core/dash.js)
    onPreview() {
      applyLayout(CONFIG.HOME_LAYOUT);
      lastBadge = null;
    },

    render() {
      renderWeatherButton();
      renderBadge();
    },
  });

  // HOME_LAYOUT onto the items: flex order, hidden, zoom and alignment. The badge (or its cards) sits
  // at the bottom of the screen only while it's the last item.
  const ITEMS = {
    clock: ["clock"],
    date: ["date"],
    alarm: ["alarmHint"],
    weather: ["weatherBtn"],
    badge: ["badge", "openCards"],
  };
  function applyLayout(layout) {
    const items = layout?.items || [];
    const order = [...items.map((i) => i.id), ...Object.keys(ITEMS)].filter((id, i, all) => all.indexOf(id) === i);
    order.forEach((id, index) => {
      const item = items.find((i) => i.id === id) || {};
      for (const elId of ITEMS[id] || []) {
        const node = byId(elId);
        node.style.order = index;
        node.style.zoom = item.size ?? 1;
        node.style.alignSelf = { left: "flex-start", right: "flex-end" }[item.align] || "";
        node.classList.toggle("layout-off", item.show === false);
        node.classList.toggle("layout-last", index === order.length - 1);
      }
    });
    if (view.el) view.el.dataset.position = layout?.position || "auto";
  }

  const clockFormat = new Intl.DateTimeFormat(CONFIG.LOCALE, { hour: "2-digit", minute: "2-digit" });

  // BADGE_TARGET; for a card (sensorId) that sensor's detail, when the target is the sensors view.
  function openTarget(sensorId) {
    if (!dash.hasView(CONFIG.BADGE_TARGET)) return (location.href = CONFIG.BADGE_TARGET);
    dash.showView(CONFIG.BADGE_TARGET);
    if (sensorId && CONFIG.BADGE_TARGET === "sensors") dash.getView("sensors").openDetail(sensorId);
  }

  function tickClock() {
    const now = new Date();
    // AM/PM as a small suffix, so a 12-hour time still fits on one line
    byId("clock").innerHTML = clockFormat
      .formatToParts(now)
      .filter(({ type, value }) => type !== "literal" || value.trim()) // the clock-sized space; .ampm has its own margin
      .map(({ type, value }) => (type === "dayPeriod" ? `<span class="ampm">${esc(value)}</span>` : esc(value)))
      .join("");
    byId("date").textContent = now.toLocaleDateString(CONFIG.LOCALE, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }

  function renderWeatherButton() {
    const weather = ha.states[CONFIG.WEATHER];
    if (!weather) return;
    const attrs = weather.attributes;
    const place = CONFIG.LOCATION; // not the entity's name: that's usually just "Home"
    byId("weatherBtn").innerHTML =
      `${ui.weatherIcon(weather.state, entities.isNight())}${round(attrs.temperature)} ${esc(attrs.temperature_unit || "°C")}` +
      `<span class="cond">${esc(ui.weatherLabel(weather.state))}</span>` +
      (place ? `<span class="loc">${esc(place)}</span>` : "");
  }

  // Two or more open (or one, with BADGE_STYLE cards) get a card each, newest first, in up to two rows; the last card shows the count if some don't fit.
  let lastBadge;
  function renderBadge() {
    const ids = entities.sensorIds().sort(entities.compareSensors);
    // Other entities change all the time (a playing speaker every few seconds): skip the layout work then
    const key = JSON.stringify([
      ids.map((id) => [id, ha.states[id].state, ha.states[id].last_changed]),
      innerWidth,
      innerHeight,
      CONFIG.BADGE_STYLE,
    ]);
    if (key === lastBadge) return;
    lastBadge = key;
    const openIds = ids.filter((id) => entities.isOpen(ha.states[id]));
    const anyOpen = openIds.length > 0;
    byId("badge").classList.toggle("is-open", anyOpen);
    const newest = [...openIds].sort(
      (a, b) => Date.parse(ha.states[b].last_changed) - Date.parse(ha.states[a].last_changed),
    );
    byId("badgeIcon").innerHTML = icon(anyOpen ? entities.sensorIcon(newest[0]) : "lock");
    byId("badgeCount").hidden = true;
    if (!ids.length) {
      byId("badgeTitle").textContent = view.t.noSensors;
      byId("badgeSub").textContent = view.t.noSensorsHint;
    } else if (anyOpen && CONFIG.BADGE_STYLE === "list") {
      byId("badgeTitle").textContent = view.t.openCount(openIds.length);
      byId("badgeSub").textContent = openIds.map(entities.nameOf).join(", ");
    } else if (anyOpen) {
      byId("badgeTitle").textContent = entities.nameOf(openIds[0]);
      byId("badgeSub").textContent = "";
      if (openIds.length > 1) {
        byId("badgeCount").textContent = `${openIds.length}`;
        byId("badgeCount").hidden = false;
      }
    }
    // Nothing open, or no states yet (else "no sensors found" flashes up on every load)
    const hidden = !anyOpen && (ids.length > 0 || !Object.keys(ha.states).length);
    const cards = byId("openCards");
    const useCards = newest.length > (CONFIG.BADGE_STYLE === "cards" ? 0 : 1);
    animateLayout(() => {
      cards.hidden = !useCards;
      // Drop the oldest while they need a third row or a name gets cut off, but always keep two
      let shown = newest.length;
      while (useCards) {
        setCards(newest.slice(0, shown));
        const rows = new Set([...cards.children].map((card) => card.offsetTop)).size;
        const cut = [...cards.querySelectorAll(".name")].some((name) => name.scrollWidth > name.clientWidth + 1); // +1: subpixel rounding
        if (shown <= 2 || (rows <= 2 && !cut)) break;
        shown--;
      }
      // Like the compact badge: the number of open sensors, on the last card
      if (useCards && shown < newest.length)
        cards.lastElementChild.insertAdjacentHTML("beforeend", `<span class="count">${newest.length}</span>`);
      byId("badge").hidden = hidden || useCards;
      view.el.classList.toggle("is-centered", hidden);
      view.el.classList.toggle("has-cards", useCards);
    });
  }

  // One card per id, reusing the ones already there (so they can glide, and
  // only new ones rise in); the order follows `ids`.
  function setCards(ids) {
    const cards = byId("openCards");
    const existing = new Map([...cards.children].map((card) => [card.dataset.id, card]));
    cards.replaceChildren(
      ...ids.map((id) => {
        const card = existing.get(id) || Object.assign(document.createElement("button"), { type: "button" });
        card.className = "open-card glass tile";
        card.dataset.id = id;
        card.innerHTML = `<span class="icon">${icon(entities.sensorIcon(id))}</span><span class="name">${esc(entities.nameOf(id))}</span>`;
        return card;
      }),
    );
  }

  // FLIP: items glide from their old place to where `change` put them; removed ones fade out where they were.
  function animateLayout(change) {
    const cards = byId("openCards");
    const items = [...[...view.el.children].filter((el) => el !== cards), ...cards.children];
    const before = items.map((el) => el.getBoundingClientRect());
    const leaving = [byId("badge"), ...cards.children].map((el) => [
      el,
      el.getBoundingClientRect(),
      el.cloneNode(true),
    ]);
    change();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    leaving.forEach(([el, rect, ghost]) => {
      if (rect.height && (!el.isConnected || !el.getBoundingClientRect().height)) fadeOut(ghost, rect);
    });
    items.forEach((el, i) => {
      const from = before[i],
        to = el.getBoundingClientRect();
      if (!from.height || !to.height) return; // appearing (their CSS fades them in) or leaving (fadeOut)
      const dx = from.left + from.width / 2 - (to.left + to.width / 2),
        dy = from.top - to.top,
        scale = from.height / to.height;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(scale - 1) < 0.01) return;
      el.animate(
        [
          { transformOrigin: "50% 0", transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
          { transformOrigin: "50% 0", transform: "none" },
        ],
        { duration: 600, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    });
  }

  // A copy of a removed or hidden element, fading and sinking away where it was
  function fadeOut(ghost, rect) {
    ghost.removeAttribute("id");
    ghost.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: 0,
      zIndex: 1,
      pointerEvents: "none",
    });
    document.body.append(ghost);
    ghost
      .animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(3vh) scale(0.92)" }], {
        duration: 400,
        easing: "cubic-bezier(0.4, 0, 1, 1)",
        fill: "forwards",
      })
      .finished.then(() => ghost.remove());
  }
})();
