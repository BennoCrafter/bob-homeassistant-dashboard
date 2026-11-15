// Demo mode (CONFIG.TOKEN empty): fills ha.states / ha.forecast / ha.history
// with fake data in the exact shapes Home Assistant would send, so the rest
// of the app can't tell the difference. Started by ha.start().
const demo = (() => {
  let listeners;

  // `callbacks` are the listeners passed to ha.start(); the second argument
  // writes the parts of ha that aren't plain shared objects.
  function start(callbacks, { setForecast, recordChange }) {
    listeners = callbacks;
    const { states, history } = ha;
    listeners.onStatus(i18n.demoMode);
    const defineState = (id, state, attributes) => (states[id] = { entity_id: id, state, attributes });
    defineState(CONFIG.WEATHER, "partlycloudy", {
      friendly_name: "Home",
      temperature: 17,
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
    const demoDoorsAndWindows = [
      ["front_door", "Front door", "door"],
      ["patio_door", "Patio door", "door"],
      ["kitchen_window", "Kitchen window", "window"],
      ["bathroom_window", "Bathroom window", "window"],
      ["garage", "Garage", "garage_door"],
      ["bedroom_window", "Bedroom window", "window"],
    ];
    // With CONFIG.SENSORS set, fake exactly those (they'd be filtered out otherwise).
    const fakeSensors = CONFIG.SENSORS.length
      ? CONFIG.SENSORS.map((id) => [
          id,
          null,
          /garage|tor\b|tor_/.test(id) ? "garage_door" : /t(u|ü)r/.test(id) ? "door" : "window",
        ])
      : demoDoorsAndWindows.map(([id, name, deviceClass]) => ["binary_sensor." + id, name, deviceClass]);
    fakeSensors.forEach(([entityId, name, deviceClass]) => {
      const now = Date.now();
      // Fabricate a plausible 24h open/close history: starts closed, then
      // alternates open/closed with random (but short) open stretches, until
      // we're within the last 10 minutes - that becomes the sensor's current state.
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
      history[entityId] = entries;
      defineState(entityId, state, { ...(name && { friendly_name: name }), device_class: deviceClass });
      states[entityId].last_changed = new Date(entries[entries.length - 1].t).toISOString();
    });
    (CONFIG.ACTIONS || []).forEach((action) => {
      if (!states[action.entity]) defineState(action.entity, "off", { friendly_name: action.label || action.entity });
    });
    if (CONFIG.ALARM?.ENABLED) {
      const { TIME, ON, SOUND } = CONFIG.ALARM;
      defineState(TIME, "07:00:00", { friendly_name: "Alarm time", has_date: false, has_time: true });
      defineState(ON, "off", { friendly_name: "Alarm" });
      defineState(SOUND, "Radio", { friendly_name: "Alarm sound", options: ["Radio", "Apple Music", "Waves"] });
      defineState("automation.alarm_ring", "on", {
        friendly_name: "Alarm ring",
        id: "dashboard_alarm_ring",
        current: 0,
      });
    }
    listeners.onStates();

    // Every 8s, flip a random sensor so the screen has something to react to.
    setInterval(() => {
      const ids = entities.sensorIds();
      const id = ids[Math.floor(Math.random() * ids.length)];
      if (!id) return; // CONFIG.SENSORS names no demo sensor
      flipState(id);
      recordChange(id, states[id]);
      listeners.onStates();
    }, 8000);
  }

  // Demo stand-in for ha.callService(): applies the services the dashboard
  // uses to the fake state, so buttons still respond. Momentary domains
  // (scripts, scenes, buttons) have no state to show.
  function callService(service, id, data) {
    const { states } = ha;
    if (id === CONFIG.ALARM?.STOP && states["automation.alarm_ring"])
      states["automation.alarm_ring"].attributes.current = 0;
    const state = states[id];
    if (!state || entities.isMomentary(id)) return listeners.onStates();
    if (service === "toggle") flipState(id);
    else if (service === "turn_on" || service === "turn_off") state.state = service === "turn_on" ? "on" : "off";
    else if (service === "set_datetime") state.state = data.time;
    else if (service === "select_option") state.state = data.option;
    else return;
    state.last_changed = new Date().toISOString();
    listeners.onStates();
  }

  function flipState(id) {
    const state = ha.states[id];
    state.state = state.state === "on" ? "off" : "on";
    state.last_changed = new Date().toISOString();
  }

  return { start, callService };
})();
