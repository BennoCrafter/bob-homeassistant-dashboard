// Stop with a visible message if config.js is missing or has a syntax error.
// Checked here (before CONFIG.LOCALE is read below) so a broken config.js
// still gets a message instead of a silent blank page.
if (typeof CONFIG === "undefined") {
  const statusEl = document.getElementById("status");
  statusEl.textContent = "config.js fehlt oder enthält einen Fehler (Anführungszeichen/Komma prüfen) / config.js is missing or has an error (check quotes/commas)";
  statusEl.classList.add("show", "error");
  throw new Error("CONFIG not defined – check config.js");
}

// UI text in German and English. Language follows CONFIG.LOCALE's first
// segment ("de-DE" -> de, "en-US" -> en), falls back to English. Date/time
// formatting (weekday names etc.) is handled separately by Intl via LOCALE,
// so it doesn't need an entry here.
//
// To add a language: copy the "en" block, translate the values, add it below.
// Exposes LANG (the active language code) and i18n (its strings).
const { LANG, i18n } = (() => {
const STRINGS = {
  de: {
    pageTitle: "Zuhause",
    weatherLabel: "Wetter anzeigen",
    viewsLabel: "Ansichten",
    backLabel: "Zurück",
    doorsWindowsTitle: "Türen & Fenster",
    actionsTitle: "Aktionen",
    noActions: "Keine Aktionen konfiguriert. Trag Entity-IDs unter ACTIONS in der Konfiguration ein.",

    alarmTitle: "Wecker",
    alarmOpenLabel: "Wecker einstellen",
    alarmOn: "Wecker an",
    alarmSound: "Weckton",
    alarmHours: "Stunden",
    alarmMinutes: "Minuten",
    alarmStop: "Wecker stoppen",
    alarmAt: (time) => `Wecker ${time}`,
    alarmMissing: "Wecker-Helfer nicht in Home Assistant gefunden. Siehe homeassistant/alarm.yaml.",
    closeLabel: "Schließen",

    demoMode: "Demo",
    disconnected: "Keine Verbindung zu Home Assistant, neuer Versuch …",
    invalidToken: "Token ungültig. Neuen Token in CONFIG eintragen.",

    noSensors: "Keine Sensoren",
    noSensorsHint: "Entity-IDs unter SENSORS eintragen",
    noSensorsFound: "Keine Tür- oder Fenstersensoren gefunden. Trag die Entity-IDs unter SENSORS in der Konfiguration ein.",
    openCount: (n) => `${n} offen`,
    summaryOpen: (open, total) => `${open} von ${total} offen`,
    summaryClosed: (total) => `Alle ${total} geschlossen`,

    // Keyed by sensorStatus() (core/entities.js): short form on tiles, title form in the detail view.
    sensorState: { open: "offen", closed: "zu", unavailable: "nicht erreichbar" },
    sensorStateTitle: { open: "Offen", closed: "Geschlossen", unavailable: "Nicht erreichbar" },

    justNow: "gerade eben",
    minsAgo: (n) => `seit ${n} Min.`,
    hoursAgo: (h, extraMin) => `seit ${h} Std.${extraMin ? ` ${extraMin} Min.` : ""}`,
    daysAgo: (d, extraH) => `seit ${d} ${d === 1 ? "Tag" : "Tagen"}${extraH ? ` ${extraH} Std.` : ""}`,
    yesterday: (hm) => `gestern ${hm}`,
    at: (hm) => `(${hm} Uhr)`,
    now: "jetzt",

    last24h: "Letzte 24 Stunden",
    lastChanges: "Letzte Änderungen",
    noChanges24h: "Keine Änderung in den letzten 24 Stunden",
    historyLoading: "Verlauf wird geladen …",
    eventOpened: "Geöffnet",
    eventClosed: "Geschlossen",

    feelsLike: (t, u) => `Gefühlt ${t} ${u}`,
    humidity: (h) => `Luftfeuchte ${h} %`,
    wind: (s, u) => `Wind ${s} ${u}`,

    kinds: { door: "Tür", window: "Fenster", garage_door: "Garagentor", opening: "Öffnung" },
    weather: {
      "clear-night": "Klar", cloudy: "Bewölkt", fog: "Nebel", hail: "Hagel",
      lightning: "Gewitter", "lightning-rainy": "Gewitter", partlycloudy: "Teils bewölkt",
      pouring: "Starkregen", rainy: "Regen", snowy: "Schnee", "snowy-rainy": "Schneeregen",
      sunny: "Sonnig", windy: "Windig", "windy-variant": "Windig", exceptional: "Unwetter",
    },
  },

  en: {
    pageTitle: "Home",
    weatherLabel: "Show weather",
    viewsLabel: "Views",
    backLabel: "Back",
    doorsWindowsTitle: "Doors & Windows",
    actionsTitle: "Actions",
    noActions: "No actions configured. Add entity IDs under ACTIONS in the config.",

    alarmTitle: "Alarm",
    alarmOpenLabel: "Set alarm",
    alarmOn: "Alarm on",
    alarmSound: "Sound",
    alarmHours: "Hours",
    alarmMinutes: "Minutes",
    alarmStop: "Stop alarm",
    alarmAt: (time) => `Alarm ${time}`,
    alarmMissing: "Alarm helpers not found in Home Assistant. See homeassistant/alarm.yaml.",
    closeLabel: "Close",

    demoMode: "Demo",
    disconnected: "Not connected to Home Assistant, retrying …",
    invalidToken: "Invalid token. Set a new one in CONFIG.",

    noSensors: "No sensors",
    noSensorsHint: "Add entity IDs under SENSORS",
    noSensorsFound: "No door or window sensors found. Add their entity IDs under SENSORS in the config.",
    openCount: (n) => `${n} open`,
    summaryOpen: (open, total) => `${open} of ${total} open`,
    summaryClosed: (total) => `All ${total} closed`,

    sensorState: { open: "open", closed: "closed", unavailable: "unavailable" },
    sensorStateTitle: { open: "Open", closed: "Closed", unavailable: "Unavailable" },

    justNow: "just now",
    minsAgo: (n) => `${n} min ago`,
    hoursAgo: (h, extraMin) => `${h}h${extraMin ? ` ${extraMin}m` : ""} ago`,
    daysAgo: (d, extraH) => `${d} ${d === 1 ? "day" : "days"}${extraH ? ` ${extraH}h` : ""} ago`,
    yesterday: (hm) => `yesterday ${hm}`,
    at: (hm) => `(${hm})`,
    now: "now",

    last24h: "Last 24 hours",
    lastChanges: "Recent changes",
    noChanges24h: "No change in the last 24 hours",
    historyLoading: "Loading history …",
    eventOpened: "Opened",
    eventClosed: "Closed",

    feelsLike: (t, u) => `Feels like ${t} ${u}`,
    humidity: (h) => `Humidity ${h} %`,
    wind: (s, u) => `Wind ${s} ${u}`,

    kinds: { door: "Door", window: "Window", garage_door: "Garage door", opening: "Opening" },
    weather: {
      "clear-night": "Clear", cloudy: "Cloudy", fog: "Fog", hail: "Hail",
      lightning: "Thunderstorm", "lightning-rainy": "Thunderstorm", partlycloudy: "Partly cloudy",
      pouring: "Heavy rain", rainy: "Rainy", snowy: "Snowy", "snowy-rainy": "Sleet",
      sunny: "Sunny", windy: "Windy", "windy-variant": "Windy", exceptional: "Severe weather",
    },
  },
};

const localeLang = (CONFIG.LOCALE || "en").slice(0, 2);
const lang = STRINGS[localeLang] ? localeLang : "en";
return { LANG: lang, i18n: STRINGS[lang] };
})();
