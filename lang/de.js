var LANGS = window.LANGS || {};
LANGS.de = {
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

  home: {
    weatherLabel: "Wetter anzeigen",
    noSensors: "Keine Sensoren",
    noSensorsHint: "Entity-IDs unter SENSORS eintragen",
    openCount: (n) => `${n} offen`,
  },

  weather: {
    feelsLike: (t, u) => `Gefühlt ${t} ${u}`,
    humidity: (h) => `Luftfeuchte ${h} %`,
    wind: (s, u) => `Wind ${s} ${u}`,
  },

  sensors: {
    title: "Türen & Fenster",
    backLabel: "Zurück",
    noSensorsFound:
      "Keine Tür- oder Fenstersensoren gefunden. Trag die Entity-IDs unter SENSORS in der Konfiguration ein.",
    summaryOpen: (open, total) => `${open} von ${total} offen`,
    summaryClosed: (total) => `Alle ${total} geschlossen`,
    at: (hm) => `(${hm} Uhr)`,
    last24h: "Letzte 24 Stunden",
    lastChanges: "Letzte Änderungen",
    members: "Kontakte",
    noChanges24h: "Keine Änderung in den letzten 24 Stunden",
    historyLoading: "Verlauf wird geladen …",
    eventOpened: "Geöffnet",
    eventClosed: "Geschlossen",
  },

  actions: {
    title: "Aktionen",
    noActions: "Keine Aktionen konfiguriert. Trag Entity-IDs unter ACTIONS in der Konfiguration ein.",
  },

  alarm: {
    title: "Wecker",
    openLabel: "Wecker einstellen",
    closeLabel: "Schließen",
    on: "Wecker an",
    sound: "Weckton",
    hours: "Stunden",
    minutes: "Minuten",
    stop: "Wecker stoppen",
    at: (time) => `Wecker ${time}`,
    missing: "Wecker-Helfer nicht in Home Assistant gefunden. Siehe homeassistant/alarm.yaml.",
  },

  winter: {
    snowman: "Schneemann",
    hohoho: "Ho ho ho!",
    daysLeft: (n) => (n === 1 ? "Morgen ist Heiligabend!" : `Noch ${n} Tage bis Heiligabend!`),
    merry: "Frohe Weihnachten!",
    newYear: "Frohes neues Jahr!",
    goodSlide: "Guten Rutsch!",
    chat: ["Schön kalt heute!", "Hast du meine Karotte gesehen?", "Ich bleib hier stehen. Versprochen."],
    realSnow: "Endlich echter Schnee!",
    musicOn: "Jetzt wird getanzt!",
    musicOff: "Bis zum nächsten Mal!",
    musicFailed: "Der Lautsprecher antwortet nicht.",
  },
};
