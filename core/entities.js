// What Home Assistant entities mean to the dashboard (sensors, names, sort order, action domains).
// Pure functions over ha.states, shared by the data layer and the views.
const entities = (() => {
  const domainOf = (id) => id.split(".")[0];

  /* ---------- Door/window sensors ---------- */
  const OPENING_CLASSES = ["door", "window", "garage_door", "opening"];

  // A binary_sensor is "on" when open, "off" when closed. A plain sensor (e.g.
  // a garage door reporting "offen"/"zwischendrinnen"/"zu") counts as closed on
  // one of CLOSED_STATES and open on anything else. "unavailable"/"unknown"
  // means we can't tell.
  const CLOSED_STATES = ["off", "closed", "zu", "geschlossen"];
  function stateStatus(raw) {
    const value = String(raw ?? "").toLowerCase();
    if (CLOSED_STATES.includes(value)) return "closed";
    if (!value || value === "unavailable" || value === "unknown") return "unavailable";
    return "open";
  }
  const sensorStatus = (state) => stateStatus(state?.state);
  const isOpen = (state) => sensorStatus(state) === "open";

  // MDI icon per device class, [open, closed]; anything else counts as a door.
  // CONFIG.SENSOR_OPTIONS[id].icon replaces it for both states.
  const CLASS_ICONS = {
    window: ["window-open", "window-closed"],
    door: ["door-open", "door-closed"],
    garage_door: ["garage-open", "garage"],
  };
  // door, window or garage_door: set per sensor, else the first SENSOR_RULES match in its name or id,
  // else HA's device_class, else door
  function sensorType(id) {
    const own = CONFIG.SENSOR_OPTIONS?.[id]?.type;
    if (own) return own;
    const attrs = ha.states[id]?.attributes || {};
    const haystack = `${attrs.friendly_name || ""} ${id}`.toLowerCase();
    const rule = (CONFIG.SENSOR_RULES || []).find((r) => r.match && haystack.includes(r.match.toLowerCase()));
    if (rule) return rule.type;
    return CLASS_ICONS[attrs.device_class] ? attrs.device_class : "door";
  }
  function sensorIcon(id) {
    const custom = CONFIG.SENSOR_OPTIONS?.[id]?.icon;
    if (custom) return custom;
    const [open, closed] = CLASS_ICONS[sensorType(id)];
    return isOpen(ha.states[id]) ? open : closed;
  }

  // Display text for a raw state: translated open/closed/unavailable, except a
  // sensor's unusual open value (e.g. "zwischendrinnen"), shown as-is.
  function stateText(id, raw, title) {
    const status = stateStatus(raw);
    if (domainOf(id) === "sensor" && status === "open" && !["on", "open", "offen"].includes(raw.toLowerCase()))
      return raw;
    return (title ? i18n.sensorStateTitle : i18n.sensorState)[status];
  }

  // Strip the configured regex (e.g. "sensor"), then collapse adjacent duplicate
  // words - HA often yields "Tür Tür" when the device and entity share a name.
  function cleanName(name) {
    if (CONFIG.NAME_CLEAN_REGEX) name = name.replace(CONFIG.NAME_CLEAN_REGEX, "");
    const words = name.replace(/\s+/g, " ").trim().split(" ");
    return words.filter((w, i) => i === 0 || w.toLowerCase() !== words[i - 1].toLowerCase()).join(" ");
  }

  // HA names a device's entity "<device> <device class>", e.g. "Ben Fenster Tür":
  // drop that trailing device-class word so the device's own name is shown.
  function nameOf(id) {
    const custom = CONFIG.SENSOR_OPTIONS?.[id]?.name;
    if (custom) return custom;
    const attrs = ha.states[id]?.attributes || {};
    const name = cleanName(attrs.friendly_name || id.split(".")[1]);
    const suffix = " " + (i18n.kinds[attrs.device_class] || "\0");
    return name.toLowerCase().endsWith(suffix.toLowerCase()) ? name.slice(0, -suffix.length) : name;
  }

  // A group's member entities (HA lists them in its `entity_id` attribute), [] if not a group.
  const membersOf = (id) => [].concat(ha.states[id]?.attributes?.entity_id || []).filter((m) => ha.states[m]);

  // CONFIG.SENSORS if set, otherwise every binary_sensor with an opening device
  // class, minus those already shown through a group (e.g. "Kellerfenster").
  function sensorIds() {
    const { states } = ha;
    if (CONFIG.SENSORS.length) return CONFIG.SENSORS.filter((id) => states[id]);
    const ids = Object.keys(states).filter(
      (id) => domainOf(id) === "binary_sensor" && OPENING_CLASSES.includes(states[id].attributes?.device_class),
    );
    const grouped = new Set(ids.flatMap(membersOf));
    return ids.filter((id) => !grouped.has(id));
  }

  // Open sensors first, then alphabetical by (cleaned) name within each group.
  function compareSensors(idA, idB) {
    const aIsOpen = isOpen(ha.states[idA]);
    const bIsOpen = isOpen(ha.states[idB]);
    if (aIsOpen !== bIsOpen) return aIsOpen ? -1 : 1;
    return nameOf(idA).localeCompare(nameOf(idB), CONFIG.LOCALE);
  }

  /* ---------- Actions (CONFIG.ACTIONS buttons) ---------- */
  // Domains with no meaningful on/off state: tapping fires `service` once.
  // Every other domain (light, switch, fan, input_boolean, ...) is toggled.
  const MOMENTARY_DOMAINS = new Map([
    ["script", "turn_on"],
    ["scene", "turn_on"],
    ["button", "press"],
    ["input_button", "press"],
  ]);
  const isMomentary = (id) => MOMENTARY_DOMAINS.has(domainOf(id));
  const actionService = (id) => MOMENTARY_DOMAINS.get(domainOf(id)) || "toggle"; // cover.toggle opens or closes
  // Lit up on the actions page: on, or for covers (garage doors, shutters) open or opening
  const isActive = (state) => ["on", "open", "opening"].includes(state?.state);

  /* ---------- Weather ---------- */
  const isNight = () => ha.states["sun.sun"]?.state === "below_horizon";

  return {
    OPENING_CLASSES,
    domainOf,
    stateStatus,
    sensorStatus,
    isOpen,
    sensorIcon,
    sensorType,
    CLASS_ICONS,
    stateText,
    nameOf,
    membersOf,
    sensorIds,
    compareSensors,
    isMomentary,
    isActive,
    actionService,
    isNight,
  };
})();
