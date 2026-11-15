// Alarm clock: tapping the clock opens a menu to set the time, switch the
// alarm on/off and pick its sound. Everything lives in Home Assistant helpers
// (CONFIG.ALARM), so the HA app or automations can change it too - and HA
// does the actual ringing (homeassistant/alarm.yaml). This view only edits
// those helpers, shows "Alarm 07:00" under the date while it's on, and a
// full-screen ringing screen while HA's alarm automation is running.
(() => {
  const { byId, esc, icon } = ui;

  const alarmConfig = CONFIG.ALARM?.ENABLED ? CONFIG.ALARM : null;

  // Icon per sound option, guessed from its name (options come from HA).
  // ponytail: name heuristic; options that match nothing get a music note.
  const SOUND_ICONS = [
    [/radio/i, "radio"],
    [/apple|music|musik/i, "music"],
    [/wave|welle|meer|ocean|sea/i, "waves"],
  ];
  const soundIcon = (option) => SOUND_ICONS.find(([pattern]) => pattern.test(option))?.[1] || "music-note";

  const view = dash.addView({
    name: "alarm",

    // Overlays only: the menu opened from the home clock, and the full-screen
    // "alarm is ringing" screen shown while HA's alarm automation runs.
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
            <div class="d-label" id="alarmSoundLabel"></div>
            <div class="grid alarm-sounds" id="alarmSounds"></div>
          </div>
        </div>
        <div class="alarm-ring" id="alarmRing" role="alertdialog" aria-labelledby="ringLabel" hidden>
          <div class="ring-pulse" id="ringIcon"></div>
          <div class="ring-time" id="ringTime"></div>
          <div class="ring-label" id="ringLabel"></div>
          <button type="button" class="ring-stop" id="ringStop"></button>
        </div>`,
    },

    strings: {
      en: {
        title: "Alarm",
        openLabel: "Set alarm",
        closeLabel: "Close",
        on: "Alarm on",
        sound: "Sound",
        hours: "Hours",
        minutes: "Minutes",
        stop: "Stop alarm",
        at: (time) => `Alarm ${time}`,
        missing: "Alarm helpers not found in Home Assistant. See homeassistant/alarm.yaml.",
      },
      de: {
        title: "Wecker",
        openLabel: "Wecker einstellen",
        closeLabel: "Schließen",
        on: "Wecker an",
        sound: "Weckton",
        hours: "Stunden",
        minutes: "Minuten",
        stop: "Wecker stoppen",
        at: (time) => `Wecker ${time}`,
        missing: "Wecker-Helfer nicht in Home Assistant gefunden. Siehe homeassistant/alarm.yaml.",
      },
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

      // Tapping the dimmed backdrop (outside the panel) closes the menu.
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
      byId("alarmToggle").addEventListener("click", () => {
        ha.callService("input_boolean", isAlarmOn() ? "turn_off" : "turn_on", alarmConfig.ON);
      });
      byId("alarmSounds").addEventListener("click", (e) => {
        const tile = e.target.closest("[data-option]");
        if (tile) ha.callService("input_select", "select_option", alarmConfig.SOUND, { option: tile.dataset.option });
      });
      byId("ringStop").addEventListener("click", () => ha.callService("script", "turn_on", alarmConfig.STOP));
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

      byId("alarmHint").hidden = !(isOn && time);
      if (isOn && time)
        byId("alarmHint").innerHTML = `${icon("alarm")}<span>${esc(view.t.at(ui.timeOfDay(time.date)))}</span>`;

      byId("alarmMissing").hidden = !!(ha.states[alarmConfig.TIME] && ha.states[alarmConfig.ON]);
      if (draftTime && !sendTimer && time?.hhmm === draftTime) draftTime = null; // HA caught up
      renderTimeDigits();
      byId("alarmToggle").classList.toggle("is-on", isOn);
      byId("alarmToggle").setAttribute("aria-pressed", String(isOn));

      const ringing = isRinging();
      if (ringing && byId("alarmRing").hidden) {
        byId("ringTime").textContent = ui.timeOfDay(new Date());
        closeAlarmMenu();
      }
      byId("alarmRing").hidden = !ringing;

      const sound = ha.states[alarmConfig.SOUND];
      const options = sound?.attributes?.options || [];
      byId("alarmSoundLabel").hidden = !options.length;
      byId("ringLabel").textContent = sound ? `${view.t.title} · ${sound.state}` : view.t.title;
      byId("alarmSounds").innerHTML = options
        .map(
          (option) =>
            `<button type="button" class="sound tile ${option === sound.state ? "is-on" : ""}" data-option="${esc(option)}" aria-pressed="${option === sound.state}">
          ${icon(soundIcon(option))}<span>${esc(option)}</span></button>`,
        )
        .join("");
    },

    reset: closeAlarmMenu,
    onConnected: groupAlarmHelpers,
  });

  // Files the three helpers under one category on HA's Settings → Helpers page
  // (YAML can't set categories). Runs on every connect, idempotent; skipped
  // silently if the token isn't an admin's.
  function groupAlarmHelpers() {
    if (!alarmConfig) return;
    const scope = "helpers",
      name = view.t.title;
    ha.request({ type: "config/category_registry/list", scope })
      .then(
        (categories) =>
          categories.find((c) => c.name === name) ||
          ha.request({ type: "config/category_registry/create", scope, name, icon: "mdi:alarm" }),
      )
      .then((category) =>
        Promise.all(
          [alarmConfig.TIME, alarmConfig.ON, alarmConfig.SOUND].map((entity_id) =>
            ha.request({
              type: "config/entity_registry/update",
              entity_id,
              categories: { helpers: category.category_id },
            }),
          ),
        ),
      )
      .catch((error) => console.warn("Grouping alarm helpers failed:", error));
  }

  const isAlarmOn = () => ha.states[alarmConfig.ON]?.state === "on";

  // The alarm automation (homeassistant/alarm.yaml) keeps running for as long
  // as the speaker plays, so "ringing" = it has a running instance. Found by
  // its YAML id, so renaming the automation (and its entity_id) doesn't matter.
  const RING_AUTOMATION_ID = "dashboard_alarm_ring";
  const isRinging = () =>
    Object.values(ha.states).some(
      (s) =>
        s.attributes?.id === RING_AUTOMATION_ID &&
        entities.domainOf(s.entity_id) === "automation" &&
        s.attributes.current > 0,
    );

  // The input_datetime's time ("07:00:00") as { hhmm: "07:00", date }, or
  // null while it's unknown/unavailable.
  function alarmTime() {
    const match = /^(\d\d):(\d\d)/.exec(ha.states[alarmConfig.TIME]?.state || "");
    if (!match) return null;
    const date = new Date();
    date.setHours(+match[1], +match[2], 0, 0);
    return { hhmm: `${match[1]}:${match[2]}`, date };
  }

  function openAlarmMenu() {
    byId("alarmMenu").hidden = false;
  }
  function closeAlarmMenu() {
    if (sendTimer) {
      clearTimeout(sendTimer);
      sendDraftTime();
    }
    draftTime = null;
    byId("alarmMenu").hidden = true;
  }

  /* ---------- Time spinners ---------- */
  // Taps edit a local draft that's shown at once and sent to HA after a short
  // pause, so fast tapping doesn't race HA's state echo. Hold to auto-repeat.
  let draftTime = null; // "HH:MM" not yet confirmed by HA, or null
  let sendTimer = null,
    repeatTimer = null;
  const MINUTE_STEP = 5; // ponytail: 5-min grid; odd times (06:52) can still be set from the HA app

  function renderTimeDigits() {
    const [hh, mm] = (draftTime || alarmTime()?.hhmm || "--:--").split(":");
    byId("alarmHH").textContent = hh;
    byId("alarmMM").textContent = mm;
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
    ha.callService("input_datetime", "set_datetime", alarmConfig.TIME, { time: `${draftTime}:00` });
    if (!isAlarmOn()) ha.callService("input_boolean", "turn_on", alarmConfig.ON);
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
