// Home view: clock, date, weather button, and the open-sensors badge.
// (The alarm hint under the date belongs to views/alarm.js.)
addView({
  name: "home",

  init() {
    byId("weatherBtn").setAttribute("aria-label", i18n.weatherLabel);
    byId("weatherBtn").addEventListener("click", () => showView("weather"));
    byId("badge").addEventListener("click", () => {
      if (viewOrder.includes(CONFIG.BADGE_TARGET)) showView(CONFIG.BADGE_TARGET);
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
  byId("clock").textContent = timeOfDay(now);
  byId("date").textContent = now.toLocaleDateString(CONFIG.LOCALE, { weekday: "long", day: "numeric", month: "long" });
}

function renderWeatherButton() {
  const weather = states[CONFIG.WEATHER];
  if (!weather) return;
  const attrs = weather.attributes;
  const place = CONFIG.LOCATION || attrs.friendly_name || "";
  byId("weatherBtn").innerHTML =
    `${wxIcon(weather.state, isNight())}${round(attrs.temperature)} ${esc(attrs.temperature_unit || "°C")}` +
    `<span class="cond">${esc(wxLabel(weather.state))}</span>` +
    (place ? `<span class="loc">${esc(place)}</span>` : "");
}

// Hidden when everything is closed, otherwise shows what's open (styled per
// CONFIG.BADGE_STYLE), or a setup hint when there are no sensors at all.
// While hidden, the clock block moves to the vertical middle.
function renderBadge() {
  const ids = sensorIds().sort(compareSensors);
  const openIds = ids.filter((id) => isOpen(states[id]));
  const anyOpen = openIds.length > 0;
  byId("badge").classList.toggle("is-open", anyOpen);
  byId("badgeIcon").innerHTML = icon(anyOpen ? "unlock" : "lock");
  byId("badgeCount").hidden = true;
  if (!ids.length) {
    byId("badgeTitle").textContent = i18n.noSensors;
    byId("badgeSub").textContent = i18n.noSensorsHint;
  } else if (anyOpen && CONFIG.BADGE_STYLE === "list") {
    byId("badgeTitle").textContent = i18n.openCount(openIds.length);
    byId("badgeSub").textContent = openIds.map(nameOf).join(", ");
  } else if (anyOpen) {
    byId("badgeTitle").textContent = nameOf(openIds[0]);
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
