// UI icons (inline SVG paths) and the Home Assistant weather condition ->
// Meteocons icon mapping. To add a UI icon: add a path to ICONS and use
// svg("name"). Weather icons themselves live in weather-icons.js.
const ICONS = {
  home:   "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
  door:   "M19 19V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v14H3v2h18v-2h-2zm-4-6h-2v-2h2v2z",
  cloud:  "M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A6 6 0 0 0 6 20h13a5 5 0 0 0 .35-9.96z",
  camera: "M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z",
  bulb:   "M9 21a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-1H9v1zm3-19a7 7 0 0 0-4 12.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26A7 7 0 0 0 12 2z",
  bolt:   "M7 2v11h3v9l7-12h-4l4-8z",
  toggle: "M6 9a3 3 0 0 0 0 6h12a3 3 0 0 0 0-6H6zM17 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z",
  lock:   "M18 8h-1V6A5 5 0 0 0 7 6v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zM9 6a3 3 0 0 1 6 0v2H9V6zm3 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4z",
  thermo: "M15 13V5c0-1.66-1.34-3-3-3S9 3.34 9 5v8c-1.21.91-2 2.37-2 4 0 2.76 2.24 5 5 5s5-2.24 5-5c0-1.63-.79-3.09-2-4zm-4-8c0-.55.45-1 1-1s1 .45 1 1h-1v1h1v2h-1v1h1v2h-2V5z",
  drop:   "M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z",
  wind:   "M14.5 17c0 1.65-1.35 3-3 3s-3-1.35-3-3h2c0 .55.45 1 1 1s1-.45 1-1-.45-1-1-1H2v-2h9.5c1.65 0 3 1.35 3 3zM19 6.5C19 4.57 17.43 3 15.5 3S12 4.57 12 6.5h2c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5S16.33 8 15.5 8H2v2h13.5c1.93 0 3.5-1.57 3.5-3.5zm-.5 4.5H2v2h16.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5v2c1.93 0 3.5-1.57 3.5-3.5S20.43 11 18.5 11z",
  back:   "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  pin:    "M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z",
  unlock: "M18 8h-8V6a2 2 0 0 1 4 0h2a4 4 0 0 0-8 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4z",
};
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ICONS.home}"/></svg>`;

// Weather icons: Meteocons by Bas Milius (MIT License), github.com/basmilius/weather-icons
// Labels for each condition live in i18n.js (STRINGS.*.weather), keyed the same way.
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
const isNight = () => states["sun.sun"]?.state === "below_horizon";
