// Data layer: keeps ha.states, ha.forecast and ha.history in sync with Home
// Assistant over its websocket API - or, without a token, lets core/demo.js
// fill the same shapes with fake data. Never touches the DOM: it reports
// changes through the listeners passed to ha.start() (by core/dash.js).
const ha = (() => {
  const states = {}; // entity_id -> HA state object
  let forecast = []; // daily weather forecast entries
  const history = {}; // entity_id -> [{ s: state, t: ms }], oldest first, covering HISTORY_MS
  const HISTORY_MS = 864e5; // sensor history window: the last 24 hours

  // Set by start(): onStates() after any entity changed, onForecast() after
  // a new forecast, onStatus(text, isError) for the status pill, onConnected()
  // after every (re)connect.
  let listeners;

  const isDemo = () => !CONFIG.TOKEN || CONFIG.DEMO.FORCE;

  function start(callbacks) {
    listeners = callbacks;
    if (!isDemo()) connect();
    else demo.start(listeners, { setForecast: (entries) => (forecast = entries), recordChange });
  }

  function recordChange(id, state) {
    const entries = history[id];
    if (!entries || !state) return;
    if (!entries.length || entries[entries.length - 1].s !== state.state) {
      entries.push({ s: state.state, t: Date.parse(state.last_changed) || Date.now() });
    }
  }

  /* ---------- Commands ---------- */
  // Calls a Home Assistant service on one entity, e.g.
  // callService("input_select", "select_option", "input_select.x", { option: "Radio" }).
  function callService(domain, service, entityId, data = {}) {
    if (isDemo()) return demo.callService(service, entityId, data);
    if (!isConnected()) return; // ignored while reconnecting
    request({ type: "call_service", domain, service, service_data: data, target: { entity_id: entityId } }).catch(
      (error) => logError(`${domain}.${service} on ${entityId} failed: ${error?.message || error?.code || error}`),
    );
  }

  // Writes to HA's system log (Settings → System → Logs, logger "bob_dashboard").
  function logError(message) {
    console.error(message);
    request({
      type: "call_service",
      domain: "system_log",
      service: "write",
      service_data: { message, level: "error", logger: "bob_dashboard" },
    }).catch(() => {});
  }

  // Fetches the last 24h of one sensor into history[id] (an empty list on
  // failure). Resolves once done; demo mode has its history already.
  function loadHistory(id) {
    if (!isConnected()) return Promise.resolve();
    return request({
      type: "history/history_during_period",
      start_time: new Date(Date.now() - HISTORY_MS).toISOString(),
      entity_ids: [id],
      minimal_response: true,
      no_attributes: true,
      significant_changes_only: false,
    })
      .then((response) => {
        history[id] = (response?.[id] || []).map((entry) => ({ s: entry.s, t: (entry.lc ?? entry.lu) * 1000 }));
      })
      .catch(() => {
        history[id] = [];
      });
  }

  /* ---------- Live connection ---------- */
  let ws,
    msgId,
    statesReqId,
    forecastSubId,
    authFailed = false;
  const pending = {}; // message id -> { resolve, reject } for request()

  const isConnected = () => ws && ws.readyState === WebSocket.OPEN;

  // Sends a message and returns its id (for messages whose answers are matched
  // by id in onmessage, e.g. subscriptions).
  function send(message) {
    message.id = msgId++;
    ws.send(JSON.stringify(message));
    return message.id;
  }

  // Sends a message and resolves with its "result" reply.
  function request(message) {
    return new Promise((resolve, reject) => {
      pending[send(message)] = { resolve, reject };
    });
  }

  function connect() {
    const base = (CONFIG.HA_URL || location.origin).replace(/\/$/, "").replace(/^http/, "ws");
    msgId = 1;
    ws = new WebSocket(base + "/api/websocket");

    // Handles every message HA's websocket can send us. There's no "type"-based
    // router here on purpose - some messages need checking a second field too
    // (e.g. which request a "result" answers), so it's a plain if/else chain,
    // checked top to bottom, first match wins.
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "auth_required") {
        // Step 1 of the HA auth handshake: send our token in reply.
        ws.send(JSON.stringify({ type: "auth", access_token: CONFIG.TOKEN }));
      } else if (message.type === "auth_ok") {
        // Authenticated: kick off the requests we need for the whole session.
        listeners.onStatus("");
        listeners.onConnected();
        statesReqId = send({ type: "get_states" });
        send({ type: "subscribe_events", event_type: "state_changed" });
        forecastSubId = send({ type: "weather/subscribe_forecast", entity_id: CONFIG.WEATHER, forecast_type: "daily" });
      } else if (message.type === "auth_invalid") {
        // Bad token: give up and show a message instead of retrying forever.
        authFailed = true;
        listeners.onStatus(i18n.invalidToken, true);
      } else if (message.type === "result" && pending[message.id]) {
        // Reply to a request() call (e.g. loadHistory).
        const { resolve, reject } = pending[message.id];
        delete pending[message.id];
        message.success ? resolve(message.result) : reject(message.error);
      } else if (message.type === "result" && message.id === statesReqId && message.success) {
        // Reply to our initial get_states request: seed every entity's state.
        message.result.forEach((s) => (states[s.entity_id] = s));
        listeners.onStates();
      } else if (message.type === "event" && message.id === forecastSubId) {
        // Push update from our weather/subscribe_forecast subscription.
        forecast = message.event?.forecast || [];
        listeners.onForecast();
      } else if (message.type === "event" && message.event?.event_type === "state_changed") {
        // Push update from our subscribe_events subscription: one entity changed.
        const eventData = message.event.data;
        if (eventData.new_state) states[eventData.entity_id] = eventData.new_state;
        else delete states[eventData.entity_id]; // entity was removed from HA
        recordChange(eventData.entity_id, eventData.new_state);
        listeners.onStates();
      }
    };

    ws.onclose = () => {
      if (authFailed) return;
      listeners.onStatus(i18n.disconnected, true);
      setTimeout(connect, 5000);
    };
  }

  // Keep-alive so idle connections aren't dropped by proxies.
  setInterval(() => {
    if (isConnected()) send({ type: "ping" });
  }, 30000);

  return {
    states,
    history,
    HISTORY_MS,
    get forecast() {
      return forecast;
    },
    isDemo,
    start,
    callService,
    loadHistory,
    request,
    logError,
  };
})();
