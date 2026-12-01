// English, and the fallback for any key another language lacks. Grouped as
// shared texts first, then one block per view (read there as view.t).
var LANGS = window.LANGS || {};
LANGS.en = {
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

  home: {
    weatherLabel: "Show weather",
    noSensors: "No sensors",
    noSensorsHint: "Add entity IDs under SENSORS",
    openCount: (n) => `${n} open`,
  },

  weather: {
    feelsLike: (t, u) => `Feels like ${t} ${u}`,
    humidity: (h) => `Humidity ${h} %`,
    wind: (s, u) => `Wind ${s} ${u}`,
  },

  sensors: {
    title: "Doors & Windows",
    backLabel: "Back",
    noSensorsFound: "No door or window sensors found. Add their entity IDs under SENSORS in the config.",
    summaryOpen: (open, total) => `${open} of ${total} open`,
    summaryClosed: (total) => `All ${total} closed`,
    at: (hm) => `(${hm})`,
    last24h: "Last 24 hours",
    lastChanges: "Recent changes",
    members: "Contacts",
    noChanges24h: "No change in the last 24 hours",
    historyLoading: "Loading history …",
    eventOpened: "Opened",
    eventClosed: "Closed",
  },

  actions: {
    title: "Actions",
    noActions: "No actions configured. Add entity IDs under ACTIONS in the config.",
  },

  alarm: {
    title: "Alarm",
    openLabel: "Set alarm",
    closeLabel: "Close",
    on: "Alarm on",
    sound: "Sound",
    hours: "Hours",
    minutes: "Minutes",
    stop: "Stop alarm",
    at: (time) => `Alarm ${time}`,
    missing: "Alarm helpers not found in Home Assistant. See homeassistant/alarm.yaml.",
  },

  winter: {
    snowman: "Snowman",
    hohoho: "Ho ho ho!",
    daysLeft: (n) => (n === 1 ? "Christmas Eve is tomorrow!" : `${n} days until Christmas Eve!`),
    merry: "Merry Christmas!",
    newYear: "Happy New Year!",
    goodSlide: "Have a great New Year's Eve!",
    chat: ["Nice and cold today!", "Have you seen my carrot?", "I'll stay right here. Promise."],
    realSnow: "Real snow, finally!",
    musicOn: "Let's dance!",
    musicOff: "See you next time!",
    musicFailed: "The speaker isn't answering.",
  },
};
