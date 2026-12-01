// Every setting, declared once: the panel's form and CONFIG are both built from SECTIONS.
// Texts: lang/*.js under panel.settings.<key>. Value: the panel's (api/settings.js), else config.js, else the default.
//
// setting(key, default, meta): "ALARM.TIME" sets CONFIG.ALARM.TIME. Control: meta.type, else the default's type.
// meta.type: entity, entities, icon, color, range, regex, locale, cards, list (meta.fields), sensors, backgrounds.
// Other meta: min, max, step, unit, placeholder, options: [value, ...], secret, domain,
// check(values, states) -> a key of panel.warnings in lang/*.js, shown under the setting ("info.*" as a note).
const settings = (() => {
  const setting = (key, value, meta = {}) => ({ key, default: value, ...meta });
  // A section is one sidebar entry; with groups, each is a block on its page (items stays the flat list).
  // A group with `preview` gets a live dashboard preview beside it (meta.previewView: the view to show).
  const section = (id, items) => {
    const groups = items[0]?.groupItems ? items.map(({ groupItems, ...g }) => ({ ...g, items: groupItems })) : null;
    return { id, items: groups ? groups.flatMap((g) => g.items) : items, groups };
  };
  const group = (id, items, meta = {}) => ({ id, groupItems: items, ...meta });
  const entity = (domain) => ({ type: "entity", domain });
  // Notes under a speaker field whether it's a Music Assistant player (plays e.g. Apple Music links)
  const speaker = (key) => ({
    ...entity("media_player"),
    check(values, states) {
      const player = states[values[key]]?.attributes;
      if (player) return "mass_player_type" in player ? "info.musicAssistant" : "info.noMusicAssistant";
    },
  });

  const SECTIONS = [
    section("connection", [
      setting("HA_URL", "", { placeholder: "http://192.168.1.10:8123" }),
      setting("TOKEN", "", { secret: true }),
      setting("LOCALE", "en-US", { type: "locale" }),
    ]),
    section("sensors", [
      group("list", [
        setting("SENSORS", [], { type: "sensors" }),
        setting("NAME_CLEAN_REGEX", "sensor", { type: "regex" }),
        // Switching rewrites the field: words <-> the regex that does the same
        setting("NAME_CLEAN_IS_REGEX", false, {
          also(values, on) {
            const text = values.NAME_CLEAN_REGEX || "";
            values.NAME_CLEAN_REGEX = on ? wordsToRegex(text) : (regexToWords(text) ?? text);
          },
        }),
      ]),
      group(
        "look",
        [
          setting("SENSOR_LAYOUT", "wide", {
            type: "cards",
            options: ["wide", "grid", "flow"],
            previewView: "sensors",
          }),
          setting("BADGE_STYLE", "list", {
            type: "cards",
            options: ["list", "compact"],
            previewView: "home",
            previewLink: "&demo=1&sensors=6&open=1",
          }),
          setting("BADGE_TARGET", "sensors"),
        ],
        { preview: true },
      ),
      // A sensor's type: its own (SENSORS[].type), else the first rule its name or id contains, else HA's device_class
      group("advanced", [
        setting(
          "SENSOR_RULES",
          [
            { match: "fenster", type: "window" },
            { match: "window", type: "window" },
            { match: "garage", type: "garage_door" },
            { match: "tür", type: "door" },
            { match: "door", type: "door" },
          ],
          {
            type: "list",
            fields: [setting("match", ""), setting("type", "door", { options: ["door", "window", "garage_door"] })],
          },
        ),
      ]),
    ]),
    section("home", [
      group("weather", [
        setting("WEATHER", "weather.forecast_home", entity("weather")),
        setting("LOCATION", ""),
        setting("FORECAST_DAYS", 6, { min: 1, max: 10 }),
        setting("RETURN_HOME_AFTER", 30, { unit: "s", min: 0, max: 3600 }),
      ]),
      group("background", [setting("BACKGROUND", { selected: "", list: [] }, { type: "backgrounds" })]),
    ]),
    // The home view's items: order, shown, size (zoom) and alignment; position of the whole block
    section("start", [
      setting(
        "HOME_LAYOUT",
        {
          position: "auto",
          items: ["clock", "date", "alarm", "weather", "badge"].map((id) => ({
            id,
            show: true,
            size: 1,
            align: "center",
          })),
        },
        { type: "home" },
      ),
    ]),
    section("nav", [
      setting(
        "NAV",
        [
          { icon: "home", view: "home", label: "Home" },
          { icon: "door", view: "sensors", label: "Doors & windows" },
          { icon: "toggle", view: "actions", label: "Actions" },
          { icon: "cloud", view: "weather", label: "Weather" },
        ],
        {
          type: "list",
          fields: [
            setting("icon", "", { type: "icon" }),
            setting("label", ""),
            setting("view", "", { options: ["", "home", "sensors", "actions", "weather"] }),
            setting("url", ""),
          ],
        },
      ),
    ]),
    section("actions", [
      setting("ACTIONS", [], {
        type: "list",
        fields: [
          setting(
            "entity",
            "",
            entity(["light", "switch", "fan", "input_boolean", "lock", "script", "scene", "button", "input_button"]),
          ),
          setting("label", ""),
          setting("icon", "", { type: "icon" }),
        ],
      }),
    ]),
    section("alarm", [
      // Defaults also in alarm.py's DEFAULTS: the server rings with them
      group("speaker", [
        setting("ALARM.ENABLED", true),
        setting("ALARM.PLAYER", "", speaker("ALARM.PLAYER")),
        setting("ALARM.VOLUME", 0.3, { type: "range", min: 0, max: 1, step: 0.05 }),
        setting("ALARM.FALLBACK", true),
      ]),
      group("sounds", [
        setting(
          "ALARM.SOUNDS",
          [{ name: "Radio", icon: "radio", media: "https://liveradio.swr.de/sw282p3/swr3/play.mp3", shuffle: false }],
          {
            type: "list",
            fields: [
              setting("name", ""),
              setting("icon", "", { type: "icon" }),
              setting("media", "", { wide: true }),
              setting("shuffle", false),
            ],
            check(values, states) {
              const player = states[values["ALARM.PLAYER"]]?.attributes;
              const appleMusic = (values["ALARM.SOUNDS"] || []).some((s) => /music\.apple\.com/.test(s.media || ""));
              if (appleMusic && !(player && "mass_player_type" in player)) return "appleMusicAlarm";
            },
          },
        ),
      ]),
    ]),
    section("winter", [
      setting("WINTER", "auto", { options: ["auto", true, false] }),
      setting("WINTER_MUSIC.PLAYER", "media_player.bedroom", speaker("WINTER_MUSIC.PLAYER")),
      setting("WINTER_MUSIC.ID", "https://s1-webradio.antenne.de/weihnachts-hits", {
        check(values, states) {
          const player = states[values["WINTER_MUSIC.PLAYER"]]?.attributes;
          const appleMusic = /music\.apple\.com/.test(values["WINTER_MUSIC.ID"]);
          // Music Assistant (mass_player_type) and Alexa Media Player (last_called) can play it
          if (appleMusic && player && !("mass_player_type" in player) && !("last_called" in player))
            return "appleMusic";
        },
      }),
      setting("WINTER_MUSIC.VOLUME", 0.3, { type: "range", min: 0, max: 1, step: 0.05 }),
      setting("WINTER_MUSIC.SHUFFLE", false),
    ]),
    section("demo", [
      setting("DEMO.FORCE", false),
      setting("DEMO.FLIP_SECONDS", 8, { unit: "s", min: 0, max: 3600 }),
      setting(
        "DEMO.SENSORS",
        [
          { name: "Front door", type: "door", start: "random" },
          { name: "Patio door", type: "door", start: "random" },
          { name: "Kitchen window", type: "window", start: "random" },
          { name: "Bathroom window", type: "window", start: "random" },
          { name: "Garage", type: "garage_door", start: "random" },
          { name: "Bedroom window", type: "window", start: "random" },
        ],
        {
          type: "list",
          fields: [
            setting("name", ""),
            setting("type", "window", { options: ["door", "window", "garage_door"] }),
            setting("start", "random", { options: ["random", "open", "closed"] }),
          ],
        },
      ),
      setting("DEMO.WEATHER", "partlycloudy", {
        options: [
          "sunny",
          "partlycloudy",
          "cloudy",
          "rainy",
          "pouring",
          "lightning-rainy",
          "snowy",
          "snowy-rainy",
          "fog",
          "windy",
          "clear-night",
        ],
      }),
      setting("DEMO.TEMPERATURE", 17, { unit: "°C", min: -30, max: 45 }),
      setting("DEMO.ALARM", "", { placeholder: "07:30" }),
      setting("DEMO.RINGING", false),
    ]),
    section("panel", [setting("PANEL_PASSWORD", "", { secret: true })]),
  ];

  const saved = typeof SAVED_SETTINGS === "undefined" ? null : SAVED_SETTINGS;

  const getPath = (obj, key) => key.split(".").reduce((o, part) => o?.[part], obj);
  function setPath(obj, key, value) {
    const parts = key.split(".");
    const last = parts.pop();
    parts.reduce((o, part) => (o[part] ??= {}), obj)[last] = value;
  }

  // Saved values and config.js over the defaults, into `config`
  function apply(config, values) {
    const fromFile = { ...config };
    for (const { items } of SECTIONS)
      for (const item of items) {
        let value = values && item.key in values ? values[item.key] : getPath(fromFile, item.key);
        if (value === undefined) value = item.default;
        setPath(config, item.key, value);
      }
    // The panel saves SENSORS as [{ entity, name, icon }]; config.js has ids plus SENSOR_OPTIONS
    if (Array.isArray(config.SENSORS) && config.SENSORS.some((s) => typeof s === "object")) {
      config.SENSOR_OPTIONS = Object.fromEntries(config.SENSORS.map((s) => [s.entity, s]));
      config.SENSORS = config.SENSORS.map((s) => s.entity);
    }
    config.SENSOR_OPTIONS ??= {};
    if (typeof config.NAME_CLEAN_REGEX === "string")
      config.NAME_CLEAN_REGEX = namePattern(config.NAME_CLEAN_REGEX, config.NAME_CLEAN_IS_REGEX);
    return config;
  }

  // "sensor, kontakt" -> "sensor|kontakt", each word escaped
  const wordsToRegex = (text) =>
    text
      .split(",")
      .map((w) => w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .filter(Boolean)
      .join("|");
  // The other way, for a plain list of alternatives (\b and a (?:…) group allowed); null when the
  // regex does more than that, e.g. (?=\s*$) "only at the end", which words can't say
  function regexToWords(source) {
    const inner = source.replace(/^\\b|\\b$/g, "").replace(/^\(\?:(.*)\)$/, "$1");
    if (/[\\[\](){}?*+^$.]/.test(inner.replace(/\\[\s.\-]/g, ""))) return null;
    return inner
      .split("|")
      .map((w) => w.replace(/\\(.)/g, "$1").trim())
      .join(", ");
  }

  // With isRegex the text is the regex, else a comma list of words. Null if empty or invalid.
  function namePattern(text, isRegex) {
    try {
      const source = isRegex ? text : wordsToRegex(text);
      return source ? new RegExp(source, "gi") : null;
    } catch {
      return null; // a half-typed regex shouldn't break the page
    }
  }

  // config.js is optional, and its `const CONFIG` can't be redeclared: fill it in place
  if (typeof CONFIG === "undefined") globalThis.CONFIG = {};
  // A /regex/ in config.js turns into words where it's only a list of them, else stays a regex
  if (CONFIG.NAME_CLEAN_REGEX instanceof RegExp) {
    const words = regexToWords(CONFIG.NAME_CLEAN_REGEX.source);
    CONFIG.NAME_CLEAN_IS_REGEX ??= words === null;
    CONFIG.NAME_CLEAN_REGEX = CONFIG.NAME_CLEAN_IS_REGEX ? CONFIG.NAME_CLEAN_REGEX.source : words;
  }
  const file = structuredClone(CONFIG);
  apply(CONFIG, saved);
  applyLink(CONFIG, new URLSearchParams(location.search));

  // Options a link can carry (the panel's link builder makes them):
  // ?view=sensors  ?demo=1  ?sensors=8 (demo sensors)  ?open=3 (that many open, no flipping)
  function applyLink(config, params) {
    if (params.get("view")) config.START_VIEW = params.get("view");
    if (params.get("demo") === "1") config.DEMO.FORCE = true;
    // A sample alarm, shown in demo mode
    if (/^\d\d:\d\d$/.test(params.get("alarm") || "")) config.DEMO.ALARM = params.get("alarm");
    if (params.get("ring") === "1") config.DEMO.RINGING = true;
    const count = parseInt(params.get("sensors"));
    if (count >= 0) {
      config.SENSORS = [];
      const list = config.DEMO.SENSORS;
      config.DEMO.SENSORS = Array.from(
        { length: count },
        (_, i) =>
          list[i] || {
            name: `${i % 3 ? "Window" : "Door"} ${i + 1}`,
            type: i % 3 ? "window" : "door",
            start: "random",
          },
      );
    }
    const open = parseInt(params.get("open"));
    if (open >= 0) {
      config.DEMO.OPEN = open;
      config.DEMO.FLIP_SECONDS = 0;
    }
  }

  return { SECTIONS, file, saved, apply };
})();
