// Weather view: current conditions and the daily forecast.
(() => {
  const { byId, esc, icon, round } = ui;

  dash.addView({
    name: "weather",

    template: {
      view: `
        <div class="panel glass wx">
          <div class="wx-loc" id="wxLoc"></div>
          <div class="wx-now" id="wxNow"></div>
          <div class="wx-days" id="wxDays"></div>
        </div>`,
    },

    strings: {
      en: {
        feelsLike: (t, u) => `Feels like ${t} ${u}`,
        humidity: (h) => `Humidity ${h} %`,
        wind: (s, u) => `Wind ${s} ${u}`,
      },
      de: {
        feelsLike: (t, u) => `Gefühlt ${t} ${u}`,
        humidity: (h) => `Luftfeuchte ${h} %`,
        wind: (s, u) => `Wind ${s} ${u}`,
      },
    },

    render() {
      const weather = ha.states[CONFIG.WEATHER];
      if (!weather) return;
      const attrs = weather.attributes;
      const unit = attrs.temperature_unit || "°C";
      const label = ui.weatherLabel(weather.state);
      const place = CONFIG.LOCATION || attrs.friendly_name || "";

      byId("wxLoc").innerHTML = place ? `${icon("pin")}${esc(place)}` : "";

      const details = [];
      if (attrs.apparent_temperature != null)
        details.push([icon("thermo"), this.t.feelsLike(round(attrs.apparent_temperature), unit)]);
      if (attrs.humidity != null) details.push([icon("drop"), this.t.humidity(round(attrs.humidity))]);
      if (attrs.wind_speed != null)
        details.push([icon("wind"), this.t.wind(round(attrs.wind_speed), attrs.wind_speed_unit || "km/h")]);
      byId("wxNow").innerHTML = `
        ${ui.weatherIcon(weather.state, entities.isNight())}
        <span class="temp">${round(attrs.temperature)}°</span>
        <span class="info"><div class="cond">${esc(label)}</div>
          ${details.map(([rowIcon, rowText]) => `<div class="row">${rowIcon}${esc(rowText)}</div>`).join("")}</span>`;

      const today = new Date().toDateString();
      byId("wxDays").innerHTML = ha.forecast
        .slice(0, CONFIG.FORECAST_DAYS)
        .map((day) => {
          const date = new Date(day.datetime);
          const weekday =
            date.toDateString() === today ? i18n.now : date.toLocaleDateString(CONFIG.LOCALE, { weekday: "short" });
          const rain =
            day.precipitation_probability != null ? `${icon("drop")}${round(day.precipitation_probability)} %` : "";
          return `<div class="day tile"><span class="wd">${esc(weekday)}</span>${ui.weatherIcon(day.condition)}
          <span>${round(day.temperature)}°</span><span class="lo">${round(day.templow)}°</span><span class="rain">${rain}</span></div>`;
        })
        .join("");
    },
  });
})();
