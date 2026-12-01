const CONFIG = {
  // "" = the Home Assistant that serves this page (file in /config/www).
  HA_URL: "",

  // Long-lived access token (HA profile → Security). Empty = demo mode.
  TOKEN: "",

  WEATHER: "weather.forecast_home",
  // Shown next to the weather on the home screen when set. On the weather
  // view, empty = the weather entity's name from Home Assistant.
  LOCATION: "",
  FORECAST_DAYS: 6,

  // Door/window sensors. Empty = all binary_sensors with
  // device class door, window, garage_door or opening. Plain sensors work
  // too (e.g. "sensor.garage_door_state"): closed on off/closed/zu/geschlossen,
  // open on any other value, which is shown as-is.
  SENSORS: [],
  // Per sensor: a custom name and/or MDI icon (default: by device class).
  // e.g. { "binary_sensor.back_door": { name: "Back door", icon: "door-sliding" } }
  SENSOR_OPTIONS: {},

  // Big buttons on the "actions" tab, e.g. lights/switches to toggle or
  // scripts/scenes to run. Domain is read from the entity ID: light/switch/
  // fan/input_boolean/lock etc. toggle, script/scene run once, button/
  // input_button are pressed once. `icon` is optional (see ICONS in
  // assets/icons.js) - defaults to a sensible icon per domain.
  // ACTIONS: [
  //   { entity: "light.living_room", label: "Living room" },
  //   { entity: "switch.coffee_machine", label: "Coffee" },
  //   { entity: "script.good_night", label: "Good night", icon: "bolt" },
  // ],
  ACTIONS: [],

  // Also picks the UI language: "de-..." -> German, anything else -> English.
  // Listed in the panel: the `locales` of each lang/*.js.
  LOCALE: "en-US",

  // Stripped out of sensor names wherever they're displayed (friendly_name).
  // e.g. "Bathroom window sensor" -> "Bathroom window". Set to null to disable.
  NAME_CLEAN_REGEX: "sensor, contact", // comma-separated words, or a /regex/

  // Doors & windows list:
  // "wide" -> equal columns, open sensors side by side above them, as wide as needed
  // "grid" -> equal columns for all
  // "flow" -> each tile as wide as its text
  SENSOR_LAYOUT: "wide",

  // Home-screen badge subtitle when sensors are open:
  // "compact" -> first open sensor's name, and badge N for all other open sensors
  // "list"    -> every open sensor's name, comma-separated as subtitle
  BADGE_STYLE: "list",

  // Where tapping the big badge leads: an internal view ("sensors")
  // or a URL, e.g. "/view-assist/sensors"
  BADGE_TARGET: "sensors",

  // Side buttons. "view" = view inside this page (swipeable),
  // "url" = jump to another dashboard.
  NAV: [
    { icon: "home", view: "home", label: "Home" },
    { icon: "door", view: "sensors", label: "Doors & windows" },
    { icon: "toggle", view: "actions", label: "Actions" },
    { icon: "cloud", view: "weather", label: "Weather" },
  ],

  // Alarm clock: tap the clock to set time, on/off and sound. server.py keeps
  // it and rings PLAYER through Home Assistant, so it needs the Docker setup;
  // set it up in the panel under Alarm (speaker, volume, sounds).
  ALARM: {
    ENABLED: true,
  },

  // Christmas mode: snow, a night scene, a sleigh and a snowman to tap.
  // "auto" -> 1 Dec to 6 Jan, true -> always, false -> never. While WEATHER
  // reports real snow, the flakes turn into crystals and drift with the wind.
  WINTER: "auto",

  // Christmas music, toggled by holding the snowman until his ring is full.
  // ID is a radio stream URL (any speaker) or, with a Music Assistant player,
  // e.g. an Apple Music playlist link. TYPE (default "music") is for other
  // players, e.g. "APPLE_MUSIC" with Alexa Media Player. Without TOKEN or
  // PLAYER, a Jingle Bells music box plays in the page instead.
  WINTER_MUSIC: {
    PLAYER: "media_player.bedroom",
    ID: "https://s1-webradio.antenne.de/weihnachts-hits",
    VOLUME: 0.3,
    SHUFFLE: false,
  },

  // Return to the home view after this many seconds without touch (0 = never)
  RETURN_HOME_AFTER: 30,
};
