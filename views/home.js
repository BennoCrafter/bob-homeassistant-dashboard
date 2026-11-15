// Home view: clock, date, weather button, and the open-sensors badge.
// (The alarm hint under the date belongs to views/alarm.js.)
(() => {
  const { byId, esc, icon, round } = ui;

  dash.addView({
    name: "home",

    init() {
      byId("weatherBtn").setAttribute("aria-label", i18n.weatherLabel);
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

  function tickClock() {
    const now = new Date();
    byId("clock").textContent = ui.timeOfDay(now);
    byId("date").textContent = now.toLocaleDateString(CONFIG.LOCALE, { weekday: "long", day: "numeric", month: "long" });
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
      byId("badgeTitle").textContent = i18n.noSensors;
      byId("badgeSub").textContent = i18n.noSensorsHint;
    } else if (anyOpen && CONFIG.BADGE_STYLE === "list") {
      byId("badgeTitle").textContent = i18n.openCount(openIds.length);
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
    byId("home").classList.toggle("is-centered", hidden);
  }
})();
