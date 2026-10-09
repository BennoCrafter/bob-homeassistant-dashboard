const CONFIG = {
  // "" = the Home Assistant that serves this page (file in /config/www).
  HA_URL: "",

  // Long-lived access token (HA profile → Security). Empty = demo mode.
  TOKEN: "",

  WEATHER: "weather.forecast_home",
  // Empty = the weather entity's name from Home Assistant.
  LOCATION: "",
  FORECAST_DAYS: 6,

  // Door/window sensors. Empty = all binary_sensors with
  // device class door, window, garage_door or opening.
  SENSORS: [],

  // Big buttons on the "actions" tab, e.g. lights/switches to toggle or
  // scripts/scenes to run. Domain is read from the entity ID: light/switch/
  // fan/input_boolean/lock etc. toggle, script/scene run once, button/
  // input_button are pressed once. `icon` is optional (see ICONS in
  // icons.js) - defaults to a sensible icon per domain.
  // ACTIONS: [
  //   { entity: "light.wohnzimmer", label: "Wohnzimmer" },
  //   { entity: "switch.kaffeemaschine", label: "Kaffee" },
  //   { entity: "script.gute_nacht", label: "Gute Nacht", icon: "bolt" },
  // ],
  ACTIONS: [],

  // Also picks the UI language: "de-..." -> German, anything else -> English.
  // To add another UI language, see STRINGS in i18n.js.
  LOCALE: "de",

  // Stripped out of sensor names wherever they're displayed (friendly_name).
  // e.g. "Badfenstersensor" -> "Badfenster". Set to null to disable.
  NAME_CLEAN_REGEX: /sensor/gi,

  // Home-screen badge subtitle when sensors are open:
  // "compact" -> first open sensor's name, and badge N for all other open sensors
  // "list"    -> every open sensor's name, comma-separated as subtitle
  BADGE_STYLE: "list",

  // Where tapping the big badge leads: an internal view ("sensors")
  // or a URL, e.g. "/view-assist/sensoren"
  BADGE_TARGET: "sensors",

  // Side buttons. "view" = view inside this page (swipeable),
  // "url" = jump to another dashboard.
  NAV: [
    { icon: "home",  view: "home",    label: "Start" },
    { icon: "door", view: "sensors", label: "Türen & Fenster" },
    { icon: "toggle", view: "actions", label: "Aktionen" },
    { icon: "cloud", view: "weather", label: "Wetter" },
  ],

  // Return to the home view after this many seconds without touch (0 = never)
  RETURN_HOME_AFTER: 30,
};
