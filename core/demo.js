// Demo mode (no token, or CONFIG.DEMO.FORCE): fake states, forecast and
// history in the shapes Home Assistant sends, set up by CONFIG.DEMO.
const demo = (() => {
  let emit;

  // `emitEvent` is ha's emit(); the second argument writes the parts of ha that aren't plain shared objects.
  let flipper;
  const stop = () => clearInterval(flipper);
  function start(emitEvent, { setForecast, recordChange }) {
    emit = emitEvent;
    const { states, history } = ha;
    emit("status", i18n.demoMode);
    const defineState = (id, state, attributes) => (states[id] = { entity_id: id, state, attributes });
    const { DEMO } = CONFIG;
    defineState(CONFIG.WEATHER, DEMO.WEATHER, {
      friendly_name: "Home",
      temperature: DEMO.TEMPERATURE,
      temperature_unit: "°C",
      apparent_temperature: 15,
      humidity: 68,
      wind_speed: 12,
      wind_speed_unit: "km/h",
    });
    const HOUR = 36e5,
      DAY = 864e5; // ms per hour/day
    const conditions = ["partlycloudy", "rainy", "cloudy", "sunny", "sunny", "partlycloudy"];
    setForecast(
      conditions.map((condition, i) => ({
        datetime: new Date(Date.now() + i * DAY).toISOString(),
        condition,
        temperature: 18 - (i % 3) + (condition === "sunny" ? 3 : 0),
        templow: 8 + (i % 2),
        precipitation_probability: condition === "rainy" ? 80 : condition === "cloudy" ? 30 : 5,
      })),
    );
    const slug = (name, i) =>
      name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "") || `sensor_${i}`;
    // With CONFIG.SENSORS set, fake exactly those (they'd be filtered out otherwise)
    const fakeSensors = CONFIG.SENSORS.length
      ? CONFIG.SENSORS.map((id) => [
          id,
          null,
          /garage|tor\b|tor_/.test(id) ? "garage_door" : /t(u|ü)r/.test(id) ? "door" : "window",
          "random",
        ])
      : DEMO.SENSORS.map((s, i) => [
          `binary_sensor.${slug(s.name, i)}`,
          i18n.demoNames[s.name] || s.name,
          s.type,
          s.start,
        ]);
    fakeSensors.forEach(([entityId, name, deviceClass, start], i) => {
      if (DEMO.OPEN != null) start = i < DEMO.OPEN ? "open" : "closed"; // ?open=N
      const now = Date.now();
      // Starts closed, alternates with short open stretches; the state in the last 10 min becomes the current one.
      let timestamp = now - ha.HISTORY_MS;
      let state = "off";
      const entries = [{ s: state, t: timestamp }];
      while (true) {
        const stepHours = state === "on" ? 0.1 + Math.random() * 1.2 : 1 + Math.random() * 6;
        timestamp += stepHours * HOUR;
        if (timestamp > now - 10 * 60 * 1000) break;
        state = state === "on" ? "off" : "on";
        entries.push({ s: state, t: timestamp });
      }
      const wanted = { open: "on", closed: "off" }[start];
      if (wanted && wanted !== state) {
        state = wanted;
        entries.push({ s: state, t: now - Math.random() * 9 * 60 * 1000 });
      }
      history[entityId] = entries;
      defineState(entityId, state, { ...(name && { friendly_name: name }), device_class: deviceClass });
      states[entityId].last_changed = new Date(entries[entries.length - 1].t).toISOString();
    });
    actions().forEach((action) => {
      const cover = entities.domainOf(action.entity) === "cover";
      if (!states[action.entity])
        defineState(action.entity, cover ? "closed" : "off", {
          friendly_name: action.label || action.entity,
          ...(cover && /garage/.test(action.entity) && { device_class: "garage" }),
        });
    });
    emit("states");

    // Something to react to: a random sensor opens or closes now and then
    if (DEMO.FLIP_SECONDS > 0)
      flipper = setInterval(() => {
        const ids = entities.sensorIds();
        const id = ids[Math.floor(Math.random() * ids.length)];
        if (!id) return; // CONFIG.SENSORS names no demo sensor
        flipState(id);
        recordChange(id, states[id]);
        emit("states");
      }, DEMO.FLIP_SECONDS * 1000);
  }

  // Stand-in for ha.callService() so buttons still respond; momentary domains have no state to show.
  function callService(service, id) {
    const { states } = ha;
    const state = states[id];
    if (!state || entities.isMomentary(id)) return emit("states");
    if (service === "toggle") flipState(id);
    else if (service === "turn_on" || service === "turn_off") state.state = service === "turn_on" ? "on" : "off";
    else return;
    state.last_changed = new Date().toISOString();
    emit("states");
  }

  function flipState(id) {
    const state = ha.states[id];
    const flipped = { on: "off", off: "on", open: "closed", closed: "open" };
    state.state = flipped[state.state] || "off";
    state.last_changed = new Date().toISOString();
  }

  // The configured actions, else sample buttons in the page's language
  const actions = () => (CONFIG.ACTIONS?.length ? CONFIG.ACTIONS : i18n.demoActions);

  return { start, stop, callService, actions };
})();
