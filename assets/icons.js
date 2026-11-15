// UI icons come from Material Design Icons (vendor/mdi, the same set Home
// Assistant uses): icon("mdi:lightbulb") or any short alias from ICONS below.
// Browse all names at https://pictogrammers.com/library/mdi/. Weather icons
// are separate (Meteocons, weather-icons.js), mapped further down.
const ICONS = {
  home: "home", door: "door", cloud: "weather-cloudy", camera: "video",
  bulb: "lightbulb", bolt: "flash", toggle: "toggle-switch",
  lock: "lock", unlock: "lock-open-variant",
  thermo: "thermometer", drop: "water", wind: "weather-windy",
  back: "arrow-left", close: "close", pin: "map-marker",
  alarm: "alarm", stop: "stop-circle-outline", up: "chevron-up", down: "chevron-down",
};
const icon = (name = "") => {
  const mdiName = (ICONS[name] || name.replace(/^mdi:/, "")).replace(/[^a-z0-9-]/g, "");
  return `<i class="mdi mdi-${mdiName}" aria-hidden="true"></i>`;
};

// Weather icons: Meteocons by Bas Milius (MIT License), github.com/basmilius/weather-icons
// Labels for each condition live in core/i18n.js (STRINGS.*.weather), keyed the same way.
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
const wxLabel = (condition) => i18n.weather[condition] || condition || "";
const weatherImageTag = (iconKey) => `<img class="wi" src="${WEATHER_ICONS[iconKey] || WEATHER_ICONS["not-available"]}" alt="">`;
const wxIcon = (condition, night = false) =>
  weatherImageTag((WEATHER_ICON_KEYS[condition] || {})[night ? "night" : "day"] || "not-available");
