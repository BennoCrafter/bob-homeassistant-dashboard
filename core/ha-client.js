// Data layer: keeps ha.states/forecast/history in sync over HA's websocket API (or core/demo.js
// without a token). No DOM: pages subscribe with ha.on(event, fn), then call ha.start() once.
const ha = (() => {
  const states = {}; // entity_id -> HA state object
  let forecast = []; // daily weather forecast entries
  const history = {}; // entity_id -> [{ s: state, t: ms }], oldest first, covering HISTORY_MS
  const HISTORY_MS = 864e5; // sensor history window: the last 24 hours

  // Events: "states" after any entity changed, "forecast" after a new forecast,
  // "status" (text, isError) for the status pill, "connected" after every (re)connect.
  const listeners = { states: [], forecast: [], status: [], connected: [] };
  const on = (event, fn) => listeners[event].push(fn);
  const emit = (event, ...args) => listeners[event].forEach((fn) => fn(...args));

  const isDemo = () => !CONFIG.TOKEN || CONFIG.DEMO.FORCE;

  function start() {
    if (!isDemo()) connect();
    else demo.start(emit, { setForecast: (entries) => (forecast = entries), recordChange });
  }

  // After the panel saved another URL or token: the demo or the old connection gives way to a new one
  function restart() {
    demo.stop();
    if (ws) {
      ws.onclose = null; // no reconnect with the old settings
      ws.close();
    }
    for (const id of Object.keys(states)) delete states[id];
    authFailed = false;
    start();
  }

  function recordChange(id, state) {
    const entries = history[id];
    if (!entries || !state) return;
    if (!entries.length || entries[entries.length - 1].s !== state.state) {
      entries.push({ s: state.state, t: Date.parse(state.last_changed) || Date.now() });
    }
  }

  /* ---------- Commands ---------- */
  // e.g. callService("input_select", "select_option", "input_select.x", { option: "Radio" })
  function callService(domain, service, entityId, data = {}) {
    if (isDemo()) return demo.callService(service, entityId, data);
    if (!isConnected()) return; // ignored while reconnecting
    request({ type: "call_service", domain, service, service_data: data, target: { entity_id: entityId } }).catch(
      (error) => logError(`${domain}.${service} on ${entityId} failed: ${error?.message || error?.code || error}`),
    );
  }

  // Plays media on a speaker, the same way everywhere (Christmas music, the panel's previews; alarm.py
  // too): volume and shuffle first, which not every speaker takes (a stream has nothing to shuffle),
  // then Music Assistant's own play_media for its players, which resolves e.g. Apple Music links.
  // Resolves once Home Assistant accepted the call.
  function play(player, { media, type = "music", volume, shuffle = false }) {
    if (!isConnected()) return Promise.reject(new Error("no connection to Home Assistant"));
    const call = (domain, service, data) =>
      request({ type: "call_service", domain, service, service_data: data, target: { entity_id: player } });
    const viaMusicAssistant = "mass_player_type" in (states[player]?.attributes || {});
    return (volume == null ? Promise.resolve() : call("media_player", "volume_set", { volume_level: volume }))
      .catch(() => {})
      .then(() => call("media_player", "shuffle_set", { shuffle: !!shuffle }).catch(() => {}))
      .then(() =>
        viaMusicAssistant
          ? call("music_assistant", "play_media", { media_id: media, enqueue: "replace" })
          : call("media_player", "play_media", { media_content_type: type, media_content_id: media }),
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

  // history[id] is an empty list on failure; demo mode has its history already.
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

  // For subscriptions, whose messages onmessage matches by id.
  function send(message) {
    message.id = msgId++;
    ws.send(JSON.stringify(message));
    return message.id;
  }

  function request(message) {
    return new Promise((resolve, reject) => {
      pending[send(message)] = { resolve, reject };
    });
  }

  function connect() {
    const base = (CONFIG.HA_URL || location.origin).replace(/\/$/, "").replace(/^http/, "ws");
    msgId = 1;
    ws = new WebSocket(base + "/api/websocket");

    // A plain if/else chain, first match wins: some messages need a second field checked too.
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "auth_required") {
        ws.send(JSON.stringify({ type: "auth", access_token: CONFIG.TOKEN }));
      } else if (message.type === "auth_ok") {
        emit("status", "");
        emit("connected");
        statesReqId = send({ type: "get_states" });
        send({ type: "subscribe_events", event_type: "state_changed" });
        forecastSubId = send({ type: "weather/subscribe_forecast", entity_id: CONFIG.WEATHER, forecast_type: "daily" });
      } else if (message.type === "auth_invalid") {
        // Don't retry forever with a bad token.
        authFailed = true;
        emit("status", i18n.invalidToken, true);
      } else if (message.type === "result" && pending[message.id]) {
        const { resolve, reject } = pending[message.id];
        delete pending[message.id];
        message.success ? resolve(message.result) : reject(message.error);
      } else if (message.type === "result" && message.id === statesReqId && message.success) {
        message.result.forEach((s) => (states[s.entity_id] = s));
        emit("states");
      } else if (message.type === "event" && message.id === forecastSubId) {
        forecast = message.event?.forecast || [];
        emit("forecast");
      } else if (message.type === "event" && message.event?.event_type === "state_changed") {
        const eventData = message.event.data;
        if (eventData.new_state) states[eventData.entity_id] = eventData.new_state;
        else delete states[eventData.entity_id]; // entity was removed from HA
        recordChange(eventData.entity_id, eventData.new_state);
        emit("states");
      }
    };

    ws.onclose = () => {
      if (authFailed) return;
      emit("status", i18n.disconnected, true);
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
    on,
    start,
    restart,
    callService,
    play,
    loadHistory,
    request,
    logError,
  };
})();
