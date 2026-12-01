// Home view: clock, date, weather button, and the open-sensors badge.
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
        </button>`,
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
      byId("badge").addEventListener("click", () => {
        if (dash.hasView(CONFIG.BADGE_TARGET)) dash.showView(CONFIG.BADGE_TARGET);
        else location.href = CONFIG.BADGE_TARGET;
      });
      tickClock();
      setInterval(tickClock, 1000);
    },

    render() {
      renderWeatherButton();
      renderBadge();
    },
  });

  const clockFormat = new Intl.DateTimeFormat(CONFIG.LOCALE, { hour: "2-digit", minute: "2-digit" });

  function tickClock() {
    const now = new Date();
    // AM/PM as a small suffix, so a 12-hour time still fits on one line
    byId("clock").innerHTML = clockFormat
      .formatToParts(now)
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
    const place = CONFIG.LOCATION || attrs.friendly_name || "";
    byId("weatherBtn").innerHTML =
      `${ui.weatherIcon(weather.state, entities.isNight())}${round(attrs.temperature)} ${esc(attrs.temperature_unit || "°C")}` +
      `<span class="cond">${esc(ui.weatherLabel(weather.state))}</span>` +
      (place ? `<span class="loc">${esc(place)}</span>` : "");
  }

  // Hidden when everything is closed, otherwise shows what's open (styled per
  // CONFIG.BADGE_STYLE), or a setup hint when there are no sensors at all.
  // While hidden, the clock block moves to the vertical middle.
  function renderBadge() {
    const ids = entities.sensorIds().sort(entities.compareSensors);
    const openIds = ids.filter((id) => entities.isOpen(ha.states[id]));
    const anyOpen = openIds.length > 0;
    byId("badge").classList.toggle("is-open", anyOpen);
    byId("badgeIcon").innerHTML = icon(anyOpen ? "unlock" : "lock");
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
    byId("badge").hidden = hidden;
    view.el.classList.toggle("is-centered", hidden);
  }
})();
