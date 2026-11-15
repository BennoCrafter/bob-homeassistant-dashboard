// Stop with a visible message if config.js is missing or has a syntax error.
// Checked here (before CONFIG.LOCALE is read below) so a broken config.js
// still gets a message instead of a silent blank page.
if (typeof CONFIG === "undefined") {
  const statusEl = document.getElementById("status");
  statusEl.textContent =
    "config.js fehlt oder enthält einen Fehler (Anführungszeichen/Komma prüfen) / config.js is missing or has an error (check quotes/commas)";
  statusEl.classList.add("show", "error");
  throw new Error("CONFIG not defined – check config.js");
}

// Shared UI text in German and English: everything used by core/ or by more
// than one view. Each view keeps its own texts in its `strings` (see
// core/dash.js). Language follows CONFIG.LOCALE's first segment ("de-DE" ->
// de, "en-US" -> en), falls back to English. Date/time formatting (weekday
// names etc.) is handled separately by Intl via LOCALE, so it doesn't need an
// entry here.
//
// To add a language: copy the "en" block here and in each view's `strings`,
// translate the values. Keys a language lacks fall back to English in views.
//
// Exposes LANG (the active language code) and i18n (its shared strings).
const { LANG, i18n } = (() => {
  const STRINGS = {
    de: {
      pageTitle: "Zuhause",
      viewsLabel: "Ansichten",

      demoMode: "Demo",
      disconnected: "Keine Verbindung zu Home Assistant, neuer Versuch …",
      invalidToken: "Token ungültig. Neuen Token in CONFIG eintragen.",

      // Keyed by entities.sensorStatus(): short form on tiles, title form in the detail view.
      sensorState: { open: "offen", closed: "zu", unavailable: "nicht erreichbar" },
      sensorStateTitle: { open: "Offen", closed: "Geschlossen", unavailable: "Nicht erreichbar" },

      justNow: "gerade eben",
      minsAgo: (n) => `seit ${n} Min.`,
      hoursAgo: (h, extraMin) => `seit ${h} Std.${extraMin ? ` ${extraMin} Min.` : ""}`,
      daysAgo: (d, extraH) => `seit ${d} ${d === 1 ? "Tag" : "Tagen"}${extraH ? ` ${extraH} Std.` : ""}`,
      yesterday: (hm) => `gestern ${hm}`,
      now: "jetzt",

      kinds: { door: "Tür", window: "Fenster", garage_door: "Garagentor", opening: "Öffnung" },
      weather: {
        "clear-night": "Klar",
        cloudy: "Bewölkt",
        fog: "Nebel",
        hail: "Hagel",
        lightning: "Gewitter",
        "lightning-rainy": "Gewitter",
        partlycloudy: "Teils bewölkt",
        pouring: "Starkregen",
        rainy: "Regen",
        snowy: "Schnee",
        "snowy-rainy": "Schneeregen",
        sunny: "Sonnig",
        windy: "Windig",
        "windy-variant": "Windig",
        exceptional: "Unwetter",
      },
    },

    en: {
      pageTitle: "Home",
      viewsLabel: "Views",

      demoMode: "Demo",
      disconnected: "Not connected to Home Assistant, retrying …",
      invalidToken: "Invalid token. Set a new one in CONFIG.",

      sensorState: { open: "open", closed: "closed", unavailable: "unavailable" },
      sensorStateTitle: { open: "Open", closed: "Closed", unavailable: "Unavailable" },

      justNow: "just now",
      minsAgo: (n) => `${n} min ago`,
      hoursAgo: (h, extraMin) => `${h}h${extraMin ? ` ${extraMin}m` : ""} ago`,
      daysAgo: (d, extraH) => `${d} ${d === 1 ? "day" : "days"}${extraH ? ` ${extraH}h` : ""} ago`,
      yesterday: (hm) => `yesterday ${hm}`,
      now: "now",

      kinds: { door: "Door", window: "Window", garage_door: "Garage door", opening: "Opening" },
      weather: {
        "clear-night": "Clear",
        cloudy: "Cloudy",
        fog: "Fog",
        hail: "Hail",
        lightning: "Thunderstorm",
        "lightning-rainy": "Thunderstorm",
        partlycloudy: "Partly cloudy",
        pouring: "Heavy rain",
        rainy: "Rainy",
        snowy: "Snowy",
        "snowy-rainy": "Sleet",
        sunny: "Sunny",
        windy: "Windy",
        "windy-variant": "Windy",
        exceptional: "Severe weather",
      },
    },
  };

  const localeLang = (CONFIG.LOCALE || "en").slice(0, 2);
  const lang = STRINGS[localeLang] ? localeLang : "en";
  return { LANG: lang, i18n: STRINGS[lang] };
})();
