// Data layer: either a live Home Assistant websocket connection, or demo()
// which fakes the same state shape so the rest of the app can't tell the
// difference. To add a new piece of live data, read/write it here and let
// render.js (which owns the DOM) react to it.
const states = {};        // entity_id -> HA state object
let forecast = [];        // daily weather forecast entries
const sensorHistory = {}; // entity_id -> [{ s: state, t: ms }] for the last 24 hours

function recordChange(id, state) {
  const history = sensorHistory[id];
  if (!history || !state) return;
  if (!history.length || history[history.length - 1].s !== state.state) {
    history.push({ s: state.state, t: Date.parse(state.last_changed) || Date.now() });
  }
}

/* ---------- Actions (CONFIG.ACTIONS buttons) ---------- */
// Domains with no meaningful on/off state - tapping them just fires once.
// To support a new domain's own service name, add it here.
const MOMENTARY_DOMAINS = ["script", "scene", "button", "input_button"];
const actionService = (domain) =>
  domain === "button" || domain === "input_button" ? "press" :
  domain === "script" || domain === "scene" ? "turn_on" : "toggle";

function callAction(id) {
  const domain = id.split(".")[0];
  if (ws && ws.readyState === WebSocket.OPEN) {
    request({ type: "call_service", domain, service: actionService(domain), target: { entity_id: id } }).catch(() => {});
  } else if (states[id] && !MOMENTARY_DOMAINS.includes(domain)) {
    // Demo mode: flip the local fake state so the button still responds.
    states[id].state = states[id].state === "on" ? "off" : "on";
    states[id].last_changed = new Date().toISOString();
    render();
  }
}

/* ---------- Live connection ---------- */
let ws, msgId, statesReqId, forecastSubId, authFailed = false;
const pending = {};

function request(message) {
  return new Promise((resolve, reject) => {
    message.id = msgId++;
    pending[message.id] = { resolve, reject };
    ws.send(JSON.stringify(message));
  });
}

function loadHistory(id) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;   // demo mode fills history itself
  request({
    type: "history/history_during_period",
    start_time: new Date(Date.now() - 864e5).toISOString(),
    entity_ids: [id], minimal_response: true, no_attributes: true, significant_changes_only: false,
  }).then((response) => {
    sensorHistory[id] = (response?.[id] || []).map((entry) => ({ s: entry.s, t: (entry.lc ?? entry.lu) * 1000 }));
    if (detailId === id) renderDetail();
  }).catch(() => {
    sensorHistory[id] = [];
    if (detailId === id) renderDetail();
  });
}

function connect() {
  const base = (CONFIG.HA_URL || location.origin).replace(/\/$/, "").replace(/^http/, "ws");
  msgId = 1;
  ws = new WebSocket(base + "/api/websocket");
  const send = (message) => { message.id = msgId++; ws.send(JSON.stringify(message)); return message.id; };

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "auth_required") {
      ws.send(JSON.stringify({ type: "auth", access_token: CONFIG.TOKEN }));
    } else if (message.type === "auth_ok") {
      setStatus("");
      if (detailId) loadHistory(detailId);
      statesReqId = send({ type: "get_states" });
      send({ type: "subscribe_events", event_type: "state_changed" });
      forecastSubId = send({ type: "weather/subscribe_forecast", entity_id: CONFIG.WEATHER, forecast_type: "daily" });
    } else if (message.type === "auth_invalid") {
      authFailed = true;
      setStatus(i18n.invalidToken, true);
    } else if (message.type === "result" && pending[message.id]) {
      const { resolve, reject } = pending[message.id];
      delete pending[message.id];
      message.success ? resolve(message.result) : reject(message.error);
    } else if (message.type === "result" && message.id === statesReqId && message.success) {
      message.result.forEach((s) => (states[s.entity_id] = s));
      render();
    } else if (message.type === "event" && message.id === forecastSubId) {
      forecast = message.event?.forecast || [];
      renderWeather();
    } else if (message.type === "event" && message.event?.event_type === "state_changed") {
      const eventData = message.event.data;
      if (eventData.new_state) states[eventData.entity_id] = eventData.new_state;
      else delete states[eventData.entity_id];
      recordChange(eventData.entity_id, eventData.new_state);
      render();
    }
  };

  ws.onclose = () => {
    if (authFailed) return;
    setStatus(i18n.disconnected, true);
    setTimeout(connect, 5000);
  };
}

setInterval(() => {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: msgId++, type: "ping" }));
}, 30000);

/* ---------- Demo mode (no token) ---------- */
function demo() {
  setStatus(i18n.demoMode);
  const defineState = (id, state, attributes) => (states[id] = { entity_id: id, state, attributes });
  defineState(CONFIG.WEATHER, "partlycloudy", {
    friendly_name: "Zuhause", temperature: 17, temperature_unit: "°C", apparent_temperature: 15,
    humidity: 68, wind_speed: 12, wind_speed_unit: "km/h",
  });
  const conditions = ["partlycloudy", "rainy", "cloudy", "sunny", "sunny", "partlycloudy"];
  forecast = conditions.map((condition, i) => ({
    datetime: new Date(Date.now() + i * 864e5).toISOString(), condition,
    temperature: 18 - i % 3 + (condition === "sunny" ? 3 : 0), templow: 8 + i % 2,
    precipitation_probability: condition === "rainy" ? 80 : condition === "cloudy" ? 30 : 5,
  }));
  [["haustur", "Haustür", "door"], ["terrassentur", "Terrassentür", "door"],
   ["kuchenfenster", "Küchenfenster", "window"], ["badfenster", "Badfenster", "window"],
   ["garage", "Garage", "garage_door"], ["schlafzimmer", "Schlafzimmerfenster", "window"]]
    .forEach(([id, name, deviceClass]) => {
      const entityId = "binary_sensor." + id, now = Date.now();
      let timestamp = now - 864e5, state = "off";
      const history = [{ s: state, t: timestamp }];
      for (;;) {
        timestamp += (state === "on" ? 0.1 + Math.random() * 1.2 : 1 + Math.random() * 6) * 36e5;
        if (timestamp > now - 6e5) break;
        state = state === "on" ? "off" : "on";
        history.push({ s: state, t: timestamp });
      }
      sensorHistory[entityId] = history;
      defineState(entityId, state, { friendly_name: name, device_class: deviceClass });
      states[entityId].last_changed = new Date(history[history.length - 1].t).toISOString();
    });
  (CONFIG.ACTIONS || []).forEach((action) => {
    if (!states[action.entity]) defineState(action.entity, "off", { friendly_name: action.label || action.entity });
  });
  render();
  setInterval(() => {
    const ids = sensorIds();
    const id = ids[Math.floor(Math.random() * ids.length)];
    states[id].state = states[id].state === "on" ? "off" : "on";
    states[id].last_changed = new Date().toISOString();
    recordChange(id, states[id]);
    render();
  }, 8000);
}
