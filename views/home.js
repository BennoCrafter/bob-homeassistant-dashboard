// Home view: clock, date, weather button, and the open-sensors badge (or,
// with two or more open, one card per open sensor).
// (The alarm hint under the date belongs to views/alarm.js.)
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
        <button class="badge glass" id="badge" type="button">
          <span class="count" id="badgeCount" hidden></span>
          <span class="head">
            <span class="icon" id="badgeIcon"></span>
            <span class="title" id="badgeTitle">…</span>
          </span>
          <span class="sub" id="badgeSub"></span>
        </button>
        <div class="open-cards" id="openCards" hidden></div>`,
    },

    strings: {
      en: {
        weatherLabel: "Show weather",
        noSensors: "No sensors",
        noSensorsHint: "Add entity IDs under SENSORS",
        openCount: (n) => `${n} open`,
      },
      de: {
        weatherLabel: "Wetter anzeigen",
        noSensors: "Keine Sensoren",
        noSensorsHint: "Entity-IDs unter SENSORS eintragen",
        openCount: (n) => `${n} offen`,
      },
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
      tickClock();
      setInterval(tickClock, 1000);
    },

    render() {
      renderWeatherButton();
      renderBadge();
    },
  });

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

  // Hidden when everything is closed, otherwise shows what's open (styled per
  // CONFIG.BADGE_STYLE), or a setup hint when there are no sensors at all.
  // While hidden, the clock block moves to the vertical middle. Two or more
  // open get a card each instead, newest first; when the older ones don't fit
  // in one row, the last card gets the open count. The clock then shrinks.
  function renderBadge() {
    const ids = entities.sensorIds().sort(entities.compareSensors);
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
    const hidden = ids.length > 0 && !anyOpen;
    const cards = byId("openCards");
    const useCards = newest.length > 1;
    animateLayout(() => {
      cards.hidden = !useCards;
      // Cards shrink to fit; drop the oldest while a name gets cut off, but always keep two
      let shown = newest.length;
      while (useCards) {
        cards.innerHTML = newest.slice(0, shown).map(openCard).join("");
        const cut = [...cards.querySelectorAll(".name")].some((name) => name.scrollWidth > name.clientWidth + 1); // +1: subpixel rounding
        if (shown === 2 || !cut) break;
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

  function openCard(id) {
    return `<button type="button" class="open-card glass tile" data-id="${esc(id)}">
      <span class="icon">${icon(entities.sensorIcon(id))}</span><span class="name">${esc(entities.nameOf(id))}</span></button>`;
  }

  // FLIP: the items keep their old place and size, then glide to where `change` put them.
  function animateLayout(change) {
    const items = [...view.el.children];
    const before = items.map((el) => el.getBoundingClientRect());
    change();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    items.forEach((el, i) => {
      const from = before[i],
        to = el.getBoundingClientRect();
      if (!from.height || !to.height) return; // appearing or leaving: their CSS fades them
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
})();
