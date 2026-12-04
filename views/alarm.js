// Alarm clock menu, hint and ringing screen. server.py keeps the alarm and rings the speaker
// (alarm.py); this page reads it from /api/alarm every few seconds and sets it there.
(() => {
  const { byId, esc, icon } = ui;

  // In demo mode a sample alarm (DEMO.ALARM, DEMO.RINGING; links: ?alarm=07:30, ?ring=1) lives in the
  // page only. Otherwise it needs server.py, which is what defines SETTINGS_VERSION.
  const sample = ha.isDemo() && !!(CONFIG.DEMO.ALARM || CONFIG.DEMO.RINGING);
  const alarmConfig =
    CONFIG.ALARM?.ENABLED && (sample || typeof SETTINGS_VERSION !== "undefined") ? CONFIG.ALARM : null;
  let alarm = null; // the last /api/alarm answer: { time, on, sound, ringing, ringing_sound, snoozed_until }

  function post(path, body) {
    if (sample) {
      const snoozed_until = path === "/snooze" ? Date.now() / 1000 + alarmConfig.SNOOZE * 60 : null;
      if (path) alarm = { ...alarm, ringing: false, snoozed_until };
      else alarm = { ...alarm, ...body };
      return Promise.resolve(view.render());
    }
    return fetch(`api/alarm${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
      body: JSON.stringify(body || {}),
    })
      .then((res) => res.json())
      .then(received, () => {});
  }
  function received(state) {
    if (state && !state.error) alarm = state;
    view.render();
  }
  const poll = () =>
    fetch("api/alarm", { cache: "no-store" })
      .then((res) => res.json())
      .then(received, () => {});

  const view = dash.addView({
    name: "alarm",

    template: {
      overlay: `
        <div class="alarm-menu" id="alarmMenu" hidden>
          <div class="panel glass alarm-panel" role="dialog" aria-modal="true" aria-labelledby="alarmTitle">
            <div class="alarm-head">
              <h2 id="alarmTitle"></h2>
              <button type="button" class="alarm-toggle tile" id="alarmToggle" aria-pressed="false">
                <span class="knob"></span><span id="alarmToggleLabel"></span>
              </button>
              <button type="button" class="alarm-close" id="alarmClose"></button>
            </div>
            <div class="empty" id="alarmMissing" hidden></div>
            <div class="alarm-time tile" id="alarmTime">
              <div class="spin"><button type="button" data-unit="h" data-step="1"></button><span id="alarmHH">--</span><button type="button" data-unit="h" data-step="-1"></button></div>
              <span class="colon">:</span>
              <div class="spin"><button type="button" data-unit="m" data-step="1"></button><span id="alarmMM">--</span><button type="button" data-unit="m" data-step="-1"></button></div>
            </div>
            <div class="alarm-next" id="alarmNext" aria-live="polite"></div>
            <div class="d-label" id="alarmSoundLabel"></div>
            <div class="grid alarm-sounds" id="alarmSounds"></div>
          </div>
        </div>
        <div class="alarm-ring" id="alarmRing" role="alertdialog" aria-labelledby="ringLabel" hidden>
          <div class="ring-pulse" id="ringIcon"></div>
          <div class="ring-time" id="ringTime"></div>
          <div class="ring-label" id="ringLabel"></div>
          <div class="ring-buttons">
            <button type="button" class="ring-stop ring-snooze" id="ringSnooze"></button>
            <button type="button" class="ring-stop" id="ringStop"></button>
          </div>
        </div>`,
    },

    init() {
      if (!alarmConfig) return;
      const clock = byId("clock");
      clock.disabled = false;
      clock.setAttribute("aria-label", view.t.openLabel);
      clock.addEventListener("click", openAlarmMenu);

      byId("alarmTitle").textContent = view.t.title;
      byId("alarmClose").setAttribute("aria-label", view.t.closeLabel);
      byId("alarmClose").innerHTML = icon("close");
      byId("alarmToggleLabel").textContent = view.t.on;
      byId("alarmSoundLabel").textContent = view.t.sound;
      byId("alarmMissing").textContent = view.t.missing;
      byId("ringIcon").innerHTML = icon("alarm");
      byId("ringStop").textContent = view.t.stop;
      byId("ringSnooze").textContent = view.t.snooze;

      byId("alarmMenu").addEventListener("click", (e) => {
        if (e.target === e.currentTarget) closeAlarmMenu();
      });
      byId("alarmClose").addEventListener("click", closeAlarmMenu);
      byId("alarmTime")
        .querySelectorAll("[data-step]")
        .forEach((b) => {
          b.innerHTML = icon(b.dataset.step > 0 ? "up" : "down");
          b.setAttribute(
            "aria-label",
            `${b.dataset.unit === "h" ? view.t.hours : view.t.minutes} ${b.dataset.step > 0 ? "+" : "−"}`,
          );
        });
      initTimeSpinners();
      byId("alarmToggle").addEventListener("click", () => post("", { on: !isAlarmOn() }));
      byId("alarmSounds").addEventListener("click", (e) => {
        const tile = e.target.closest("[data-option]");
        if (tile) post("", { sound: tile.dataset.option });
      });
      byId("ringStop").addEventListener("click", () => post("/stop"));
      byId("alarmHint").addEventListener("click", (e) => e.target.closest("#snoozeStop") && post("/stop"));
      byId("ringSnooze").addEventListener("click", () => post("/snooze"));
      if (sample) {
        const sound = alarmConfig.SOUNDS?.[0]?.name || "";
        alarm = {
          time: CONFIG.DEMO.ALARM || "07:00",
          on: true,
          sound,
          ringing: !!CONFIG.DEMO.RINGING,
          ringing_sound: sound,
        };
        view.render();
        setInterval(() => view.render(), 30000); // the "in 7 h 30 min" texts
      } else {
        poll();
        setInterval(poll, 3000);
      }
      setInterval(() => {
        if (!byId("alarmRing").hidden) byId("ringTime").textContent = ui.timeOfDay(new Date());
      }, 1000);
    },

    // Updates values in place instead of rebuilding the menu, so an open
    // time picker isn't torn down by an unrelated state change.
    render() {
      if (!alarmConfig) return;
      const time = alarmTime();
      const isOn = isAlarmOn();

      // While snoozing the hint says so, with a Stop button: as the line, the others have no room
      const style = alarmConfig.HINT_STYLE;
      const hint = byId("alarmHint");
      const snoozed = alarm?.snoozed_until && !alarm.ringing ? new Date(alarm.snoozed_until * 1000) : null;
      hint.hidden = !snoozed && (!(isOn && time) || style === "icon");
      hint.dataset.style = snoozed ? "line" : style;
      hint.classList.toggle("is-snoozed", !!snoozed);
      byId("clock").classList.toggle("has-alarm", !snoozed && !!(isOn && time) && style === "icon");
      if (snoozed)
        hint.innerHTML = `${icon("alarm-snooze")}<span>${esc(fill(alarmConfig.SNOOZE_TEXT || view.t.snoozed, placeholders(snoozed)))}</span>
          <button type="button" class="hint-stop" id="snoozeStop">${esc(view.t.snoozeStop)}</button>`;
      else if (isOn && time)
        hint.innerHTML = `${icon("alarm")}<span>${esc(fill(alarmConfig.HINT_TEXT, placeholders(time.date)))}</span>`;

      byId("alarmMissing").hidden = !!alarmConfig.PLAYER;
      if (draftTime && !sendTimer && time?.hhmm === draftTime) draftTime = null; // the server caught up
      renderTimeDigits();
      byId("alarmToggle").classList.toggle("is-on", isOn);
      byId("alarmToggle").setAttribute("aria-pressed", String(isOn));

      const ringing = isRinging();
      if (ringing && byId("alarmRing").hidden) {
        byId("ringTime").textContent = ui.timeOfDay(new Date());
        closeAlarmMenu();
      }
      ringing ? show(byId("alarmRing")) : hide(byId("alarmRing"));

      const sounds = alarmConfig.SOUNDS || [];
      const selected = sounds.some((s) => s.name === alarm?.sound) ? alarm.sound : sounds[0]?.name;
      byId("alarmSoundLabel").hidden = !sounds.length;
      byId("ringLabel").textContent = alarm?.ringing_sound ? `${view.t.title} · ${alarm.ringing_sound}` : view.t.title;
      byId("alarmSounds").innerHTML = sounds
        .map(
          (s) =>
            `<button type="button" class="sound tile ${s.name === selected ? "is-on" : ""}" data-option="${esc(s.name)}" aria-pressed="${s.name === selected}">
          ${icon(s.icon || "music-note")}<span>${esc(s.name)}</span></button>`,
        )
        .join("");
    },
    reset: closeAlarmMenu,
  });

  const isAlarmOn = () => !!alarm?.on;
  const isRinging = () => !!alarm?.ringing;

  // {{name}} in a text from the panel, from `values`; an unknown one stays as typed
  const fill = (text, values) => String(text || "").replace(/\{\{\s*(\w+)\s*\}\}/g, (all, key) => values[key] ?? all);

  // The texts' placeholders for an alarm at `date`'s time of day: it rings next today or tomorrow
  function placeholders(date) {
    const now = new Date();
    const next = new Date(date);
    if (next <= now) next.setDate(next.getDate() + 1);
    const minutes = Math.ceil((next - now) / 60000);
    return {
      time: ui.timeOfDay(next),
      day: next.getDate() === now.getDate() ? view.t.today : view.t.tomorrow,
      in: view.t.duration(Math.floor(minutes / 60), minutes % 60),
    };
  }

  // The alarm's time ("07:00") as { hhmm: "07:00", date }, or null until the server answered.
  function alarmTime() {
    const match = /^(\d\d):(\d\d)/.exec(alarm?.time || "");
    if (!match) return null;
    const date = new Date();
    date.setHours(+match[1], +match[2], 0, 0);
    return { hhmm: `${match[1]}:${match[2]}`, date };
  }

  // An overlay in and out, with its CSS animation (.closing); at once with reduced motion
  function show(node) {
    node.classList.remove("closing");
    node.hidden = false;
  }
  function hide(node) {
    if (node.hidden || node.classList.contains("closing")) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return (node.hidden = true);
    node.classList.add("closing");
    node.addEventListener("animationend", function end(e) {
      if (e.target !== node) return;
      node.removeEventListener("animationend", end);
      if (node.classList.contains("closing")) node.hidden = true; // not if shown again meanwhile
      node.classList.remove("closing");
    });
  }

  function openAlarmMenu() {
    show(byId("alarmMenu"));
  }
  function closeAlarmMenu() {
    if (sendTimer) {
      clearTimeout(sendTimer);
      sendDraftTime();
    }
    draftTime = null;
    hide(byId("alarmMenu"));
  }

  /* ---------- Time spinners ---------- */
  // Taps edit a local draft sent after a short pause, so fast tapping doesn't race the poll.
  let draftTime = null; // "HH:MM" not yet confirmed by the server, or null
  let sendTimer = null,
    repeatTimer = null;
  const MINUTE_STEP = 5; // shortcut: 5-min grid; odd times (06:52) only via POST /api/alarm

  function renderTimeDigits() {
    const [hh, mm] = (draftTime || alarmTime()?.hhmm || "--:--").split(":");
    byId("alarmHH").textContent = hh;
    byId("alarmMM").textContent = mm;
    // When it rings next, as you set it (the draft too); and the sleep time, if the panel wants it
    const next = byId("alarmNext");
    next.hidden = !(isAlarmOn() || draftTime) || hh === "--";
    if (next.hidden) return;
    const date = new Date();
    date.setHours(+hh, +mm, 0, 0);
    const values = placeholders(date);
    next.replaceChildren(view.t.next(values.day, values.in));
    if (alarmConfig.SLEEP)
      next.append(
        document.createElement("br"),
        fill(alarmConfig.SLEEP_TEXT || view.t.sleep, { ...values, sleep: values.in }),
      );
  }

  function stepTime(unit, dir) {
    let [h, m] = (draftTime || alarmTime()?.hhmm || "07:00").split(":").map(Number);
    if (unit === "h") h = (h + dir + 24) % 24;
    else m = ((dir > 0 ? Math.floor(m / MINUTE_STEP) + 1 : Math.ceil(m / MINUTE_STEP) - 1) * MINUTE_STEP + 60) % 60;
    draftTime = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    renderTimeDigits();
    clearTimeout(sendTimer);
    sendTimer = setTimeout(sendDraftTime, 800);
  }

  // Setting a time means you want to be woken: switch the alarm on too.
  function sendDraftTime() {
    sendTimer = null;
    post("", { time: draftTime, on: true });
  }

  function initTimeSpinners() {
    const stop = () => {
      clearTimeout(repeatTimer);
      clearInterval(repeatTimer);
    };
    byId("alarmTime")
      .querySelectorAll("[data-step]")
      .forEach((button) => {
        const step = () => stepTime(button.dataset.unit, +button.dataset.step);
        button.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          step();
          stop();
          repeatTimer = setTimeout(() => (repeatTimer = setInterval(step, 120)), 450);
        });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => button.addEventListener(ev, stop));
        button.addEventListener("click", (e) => {
          if (e.detail === 0) step();
        }); // keyboard
      });
  }
})();
