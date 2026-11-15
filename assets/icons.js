// Icon names, used by ui.icon() and ui.weatherIcon() (core/ui.js).

// UI icons come from Material Design Icons (assets/vendor/mdi, the same set
// Home Assistant uses). These short aliases are what CONFIG.NAV / ACTIONS
// `icon` and the views use; any other MDI name works too ("mdi:lightbulb").
// Browse all names at https://pictogrammers.com/library/mdi/.
const ICONS = {
  home: "home",
  door: "door",
  cloud: "weather-cloudy",
  camera: "video",
  bulb: "lightbulb",
  bolt: "flash",
  toggle: "toggle-switch",
  lock: "lock",
  unlock: "lock-open-variant",
  thermo: "thermometer",
  drop: "water",
  wind: "weather-windy",
  back: "arrow-left",
  close: "close",
  pin: "map-marker",
  alarm: "alarm",
  stop: "stop-circle-outline",
  up: "chevron-up",
  down: "chevron-down",
};

// Home Assistant weather condition -> Meteocons icon (assets/weather-icons.js)
// by day and by night. Labels for each condition live in core/i18n.js
// (STRINGS.*.weather), keyed the same way.
// prettier-ignore
const WEATHER_ICON_KEYS = {
  "clear-night":     { day: "clear-night",        night: "clear-night" },
  "cloudy":          { day: "cloudy",             night: "cloudy" },
  "fog":             { day: "fog",                night: "fog" },
  "hail":            { day: "hail",               night: "hail" },
  "lightning":       { day: "thunderstorms",      night: "thunderstorms" },
  "lightning-rainy": { day: "thunderstorms-rain", night: "thunderstorms-rain" },
  "partlycloudy":    { day: "partly-cloudy-day",  night: "partly-cloudy-night" },
  "pouring":         { day: "extreme-rain",       night: "extreme-rain" },
  "rainy":           { day: "rain",               night: "rain" },
  "snowy":           { day: "snow",               night: "snow" },
  "snowy-rainy":     { day: "sleet",              night: "sleet" },
  "sunny":           { day: "clear-day",          night: "clear-night" },
  "windy":           { day: "wind",               night: "wind" },
  "windy-variant":   { day: "wind",               night: "wind" },
  "exceptional":     { day: "not-available",      night: "not-available" },
};
