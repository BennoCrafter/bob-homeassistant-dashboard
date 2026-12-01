// Every setting, declared once. The settings panel (settings.html) builds its
// form from SECTIONS, and CONFIG is built from them too, so adding a
// setting() line here is all it takes for it to show up in the panel; the
// code that should react to it then reads CONFIG.<KEY>.
//
// A value comes from, first match wins: the panel (data/settings.json, served
// as api/settings.js by server.py), config.js, the default here. Without the
// server (static files in /config/www) only config.js and the defaults apply.
//
// setting(key, default, label, help, meta)
//   key      CONFIG key; "ALARM.TIME" sets CONFIG.ALARM.TIME
//   default  its type picks the control: string -> text, number -> number,
//            boolean -> toggle, array/object -> needs meta.type
//   meta     min, max, step, unit, placeholder, options: [[value, label], ...],
//            secret (masked), domain (for entity pickers), and type:
//            "entity", "entities", "icon", "color", "range", "regex",
//            "list" (with fields: [setting(...)]), "sensors", "backgrounds"
//
// Exposes CONFIG and settings.{ SECTIONS, file, saved, apply }.
const settings = (() => {
  const setting = (key, value, label, help = "", meta = {}) => ({ key, default: value, label, help, ...meta });
  const section = (id, label, items) => ({ id, label, items });

  const SECTIONS = [
    section("connection", "Connection", [
      setting("HA_URL", "", "Home Assistant URL", "Empty = the Home Assistant that serves this page.", {
        placeholder: "http://192.168.1.10:8123",
      }),
      setting("TOKEN", "", "Access token", "Long-lived token (HA profile → Security). Empty = demo mode.", {
        secret: true,
      }),
      setting("LOCALE", "en", "Language", "de-… shows German, anything else English. Also sets date/time format.", {
        placeholder: "en, en-US, de-DE",
      }),
    ]),
    section("sensors", "Doors & windows", [
      setting(
        "SENSORS",
        [],
        "Sensors",
        "Tick the ones to show, with an icon and name each. None ticked = every door/window/opening sensor.",
        { type: "sensors" },
      ),
      setting("NAME_CLEAN_REGEX", "sensor", "Strip from names", "Regular expression, case-insensitive.", {
        type: "regex",
      }),
      setting("SENSOR_LAYOUT", "wide", "List layout", "", {
        options: [
          ["wide", "Open ones side by side above equal columns"],
          ["grid", "Equal columns"],
          ["flow", "Each tile as wide as its text"],
        ],
      }),
      setting("BADGE_STYLE", "list", "Home badge (one open)", "", {
        options: [
          ["list", "Count, names below"],
          ["compact", "Name, with a count bubble"],
        ],
      }),
      setting("BADGE_TARGET", "sensors", "Badge opens", "An internal view (sensors) or a URL."),
    ]),
    section("home", "Home & weather", [
      setting("WEATHER", "weather.forecast_home", "Weather entity", "", { type: "entity", domain: "weather" }),
      setting("LOCATION", "", "Place name", "Shown next to the weather. Empty = none on the home screen."),
      setting("FORECAST_DAYS", 6, "Forecast days", "", { min: 1, max: 10 }),
      setting("RETURN_HOME_AFTER", 30, "Back to home after", "Without touch. 0 = never.", {
        unit: "s",
        min: 0,
        max: 3600,
      }),
      setting(
        "BACKGROUND",
        { selected: "", list: [] },
        "Background",
        "Pick or make one. Christmas mode still shows its night scene.",
        {
          type: "backgrounds",
        },
      ),
    ]),
    section("nav", "Buttons", [
      setting(
        "NAV",
        [
          { icon: "home", view: "home", label: "Home" },
          { icon: "door", view: "sensors", label: "Doors & windows" },
          { icon: "toggle", view: "actions", label: "Actions" },
          { icon: "cloud", view: "weather", label: "Weather" },
        ],
        "Side buttons",
        "view = a page in here (home, sensors, actions, weather), url = another dashboard.",
        {
          type: "list",
          fields: [
            setting("icon", "", "Icon", "", { type: "icon" }),
            setting("label", "", "Label"),
            setting("view", "", "View", "", {
              options: [
                ["", "– (use URL)"],
                ["home", "Home"],
                ["sensors", "Doors & windows"],
                ["actions", "Actions"],
                ["weather", "Weather"],
              ],
            }),
            setting("url", "", "URL"),
          ],
        },
      ),
      setting(
        "ACTIONS",
        [],
        "Actions",
        "Big buttons on the actions page: lights/switches toggle, scripts/scenes/buttons run once.",
        {
          type: "list",
          fields: [
            setting("entity", "", "Entity", "", {
              type: "entity",
              domain: ["light", "switch", "fan", "input_boolean", "lock", "script", "scene", "button", "input_button"],
            }),
            setting("label", "", "Label"),
            setting("icon", "", "Icon", "Empty = by domain.", { type: "icon" }),
          ],
        },
      ),
    ]),
    section("alarm", "Alarm", [
      setting("ALARM.ENABLED", true, "Alarm clock", "Tap the clock to set it. Needs homeassistant/alarm.yaml."),
      setting("ALARM.TIME", "input_datetime.alarm_time", "Time helper", "", {
        type: "entity",
        domain: "input_datetime",
      }),
      setting("ALARM.ON", "input_boolean.alarm_on", "On/off helper", "", { type: "entity", domain: "input_boolean" }),
      setting("ALARM.SOUND", "input_select.alarm_sound", "Sound helper", "", {
        type: "entity",
        domain: "input_select",
      }),
      setting("ALARM.STOP", "script.alarm_stop", "Stop script", "", { type: "entity", domain: "script" }),
    ]),
    section("winter", "Christmas", [
      setting("WINTER", "auto", "Christmas mode", "Snow, a night scene, a sleigh and a snowman.", {
        options: [
          ["auto", "1 Dec – 6 Jan"],
          [true, "Always"],
          [false, "Never"],
        ],
      }),
      setting("WINTER_MUSIC.PLAYER", "media_player.bedroom", "Music speaker", "Hold the snowman to start it.", {
        type: "entity",
        domain: "media_player",
      }),
      setting("WINTER_MUSIC.TYPE", "music", "Media type", "e.g. music, or APPLE_MUSIC for an Echo."),
      setting(
        "WINTER_MUSIC.ID",
        "https://s1-webradio.antenne.de/weihnachts-hits",
        "Media",
        "A stream URL or playlist.",
      ),
    ]),
    section("panel", "Panel", [
      setting("PANEL_PASSWORD", "", "Password", "For this settings page. Empty = no password.", { secret: true }),
    ]),
  ];

  // The panel's saved values ({ "ALARM.TIME": "…" }), from api/settings.js; null without the server.
  const saved = typeof SAVED_SETTINGS === "undefined" ? null : SAVED_SETTINGS;

  const getPath = (obj, key) => key.split(".").reduce((o, part) => o?.[part], obj);
  function setPath(obj, key, value) {
    const parts = key.split(".");
    const last = parts.pop();
    parts.reduce((o, part) => (o[part] ??= {}), obj)[last] = value;
  }

  // Layers config.js and the saved values over the defaults, into `config`.
  function apply(config, values) {
    const fromFile = { ...config };
    for (const { items } of SECTIONS)
      for (const item of items) {
        let value = values && item.key in values ? values[item.key] : getPath(fromFile, item.key);
        if (value === undefined) value = item.default;
        if (item.type === "regex" && typeof value === "string") value = value ? new RegExp(value, "gi") : null;
        setPath(config, item.key, value);
      }
    // Kept from before the panel: sensors with a name/icon live in SENSOR_OPTIONS
    if (Array.isArray(config.SENSORS) && config.SENSORS.some((s) => typeof s === "object")) {
      config.SENSOR_OPTIONS = Object.fromEntries(config.SENSORS.map((s) => [s.entity, s]));
      config.SENSORS = config.SENSORS.map((s) => s.entity);
    }
    config.SENSOR_OPTIONS ??= {};
    return config;
  }

  // config.js is optional now; its `const CONFIG` can't be redeclared, so fill it in place.
  if (typeof CONFIG === "undefined") globalThis.CONFIG = {};
  const file = structuredClone(CONFIG); // config.js as written, for the panel
  apply(CONFIG, saved);

  return { SECTIONS, file, saved, apply };
})();
