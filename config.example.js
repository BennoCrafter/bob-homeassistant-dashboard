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
  // To add another UI language, see STRINGS in core/i18n.js.
  LOCALE: "en",

  // Stripped out of sensor names wherever they're displayed (friendly_name).
  // e.g. "Bathroom window sensor" -> "Bathroom window". Set to null to disable.
  NAME_CLEAN_REGEX: /sensor/gi,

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

  // Alarm clock: tap the clock to set time, on/off and sound. All three are
  // HA helpers (create them with homeassistant/alarm.yaml), so the Home
  // Assistant app can change them too; HA's automation does the ringing.
  // STOP = script the ringing screen's Stop button runs.
  ALARM: {
    ENABLED: true,
    TIME: "input_datetime.alarm_time",
    ON: "input_boolean.alarm_on",
    SOUND: "input_select.alarm_sound",
    STOP: "script.alarm_stop",
  },

  // Christmas mode: snow, a night scene, a sleigh and a snowman to tap.
  // "auto" -> 1 Dec to 6 Jan, true -> always, false -> never. While WEATHER
  // reports real snow, the flakes turn into crystals and drift with the wind.
  WINTER: "auto",

  // Christmas music, toggled by holding the snowman until his ring is full.
  // Passed to media_player.play_media as is, so a radio stream URL works on
  // any speaker; an Echo with Apple Music linked (Alexa Media Player) takes
  // e.g. TYPE: "APPLE_MUSIC", ID: "my Christmas playlist". Without TOKEN or
  // PLAYER, a Jingle Bells music box plays in the page instead.
  WINTER_MUSIC: {
    PLAYER: "media_player.bedroom",
    TYPE: "music",
    ID: "https://s1-webradio.antenne.de/weihnachts-hits",
  },

  // Return to the home view after this many seconds without touch (0 = never)
  RETURN_HOME_AFTER: 30,
};
