// First steps for a dashboard: a wizard that opens while no Home Assistant token is saved (each step
// is saved when you go on), and the "First steps" checklist at the top of the sidebar until all done.
(() => {
  const { el, mdi, control } = panel;
  const T = () => panel.texts().onboarding;
  const DASHBOARD = location.pathname.split("/")[2] || "default";
  const STEP_KEY = `onboarding-step:${DASHBOARD}`; // sessionStorage: the step to resume after a reload
  const SKIP_KEY = `onboarding-skipped:${DASHBOARD}`; // localStorage: don't open it by itself again
  // Storage can be off (private mode): then the wizard just doesn't remember
  const remember = (area, key, value) => {
    try {
      value == null ? area.removeItem(key) : area.setItem(key, value);
    } catch {}
  };
  const recall = (area, key) => {
    try {
      return area.getItem(key);
    } catch {
      return null;
    }
  };
  const itemOf = (key) => settings.SECTIONS.flatMap((s) => s.items).find((i) => i.key === key);
  const pick = (values, keys) => Object.fromEntries(keys.map((k) => [k, values[k]]));

  let connected = false; // the panel's own connection works, so the saved token does
  ha.on("connected", () => {
    connected = true;
    panel.render();
  });

  // door, window and garage sensors Home Assistant knows
  const openingSensors = () =>
    Object.keys(ha.states)
      .filter(
        (id) =>
          id.startsWith("binary_sensor.") && entities.OPENING_CLASSES.includes(ha.states[id].attributes?.device_class),
      )
      .sort();

  // `reload`: the panel's Home Assistant connection only picks up a new URL and token on a reload
  const STEPS = [
    { id: "language", keys: ["LOCALE"], done: (s) => "LOCALE" in s },
    { id: "connection", keys: ["HA_URL", "TOKEN"], reload: true, done: (s) => !!s.TOKEN && connected },
    { id: "sensors", keys: ["SENSORS"], done: (s) => !!s.SENSORS?.length },
    { id: "speaker", keys: ["ALARM.PLAYER", "ALARM.VOLUME"], done: (s) => !!s["ALARM.PLAYER"] },
    { id: "done", keys: [] },
  ];
  const allDone = () => STEPS.every((step) => !step.done || step.done(panel.saved()));

  // Opens the URL and token as given and logs in: "ok", "badToken" or "unreachable"
  function testConnection(url, token) {
    return new Promise((resolve) => {
      let ws;
      const done = (result) => {
        clearTimeout(timer);
        ws?.close();
        resolve(result);
      };
      const timer = setTimeout(() => done("unreachable"), 8000);
      try {
        ws = new WebSocket((url || location.origin).replace(/\/$/, "").replace(/^http/, "ws") + "/api/websocket");
      } catch {
        return done("unreachable");
      }
      ws.onerror = () => done("unreachable");
      ws.onmessage = (e) => {
        const message = JSON.parse(e.data);
        if (message.type === "auth_required") ws.send(JSON.stringify({ type: "auth", access_token: token }));
        else if (message.type === "auth_ok") done("ok");
        else if (message.type === "auth_invalid") done("badToken");
      };
    });
  }

  /* ---------- Wizard ---------- */
  function openWizard(index = 0) {
    const draft = { ...panel.values() };
    const dialog = el("dialog.modal.wizard");
    let step = index;
    remember(sessionStorage, STEP_KEY, step);

    const field = (key, onChange = (v) => (draft[key] = v)) => {
      const texts = panel.texts().settings[key] || {};
      return el(
        "label.wizard-field",
        {},
        el("span.wizard-label", {}, texts.label || key),
        control(itemOf(key), draft[key], onChange),
        texts.help && el("span.help", {}, texts.help),
      );
    };

    const bodies = {
      language: () => [
        field("LOCALE", (v) => {
          draft.LOCALE = v;
          setTimeout(draw); // once the panel switched language: these texts too
        }),
      ],
      connection: () => {
        const result = el("p.help.wizard-result");
        return [
          field("HA_URL"),
          field("TOKEN"),
          el(
            "div.wizard-row",
            {},
            el(
              "button.btn",
              {
                type: "button",
                onclick: async (e) => {
                  e.currentTarget.disabled = true;
                  result.className = "help wizard-result";
                  result.textContent = T().testing;
                  const outcome = await testConnection(draft.HA_URL, draft.TOKEN);
                  e.target.closest("button").disabled = false;
                  result.className = `help wizard-result ${outcome === "ok" ? "ok" : "error"}`;
                  result.textContent = T().test[outcome];
                },
              },
              mdi("lan-connect"),
              T().testButton,
            ),
            result,
          ),
        ];
      },
      sensors: () => {
        const found = openingSensors();
        if (!found.length) return [el("p.help", {}, connected ? T().noSensors : T().notConnected)];
        if (!draft.SENSORS?.length) draft.SENSORS = found.map((entity) => ({ entity })); // all ticked
        const chosen = new Set(draft.SENSORS.map((s) => s.entity));
        return [
          el(
            "div.wizard-list",
            {},
            found.map((id) =>
              el(
                "label.wizard-check",
                {},
                el("input", {
                  type: "checkbox",
                  checked: chosen.has(id),
                  onchange: (e) => {
                    e.target.checked ? chosen.add(id) : chosen.delete(id);
                    draft.SENSORS = found.filter((f) => chosen.has(f)).map((entity) => ({ entity }));
                  },
                }),
                el("span", {}, ha.states[id].attributes?.friendly_name || id),
                el("span.help", {}, id),
              ),
            ),
          ),
        ];
      },
      speaker: () => [field("ALARM.PLAYER"), field("ALARM.VOLUME")],
      done: () => {
        const link = el("input.input", { type: "text", readOnly: true, value: panel.dashboardUrl() });
        return [
          el(
            "div.link-out",
            {},
            link,
            el(
              "button.btn",
              {
                type: "button",
                onclick: () => {
                  link.select();
                  navigator.clipboard && isSecureContext
                    ? navigator.clipboard.writeText(link.value)
                    : document.execCommand("copy");
                },
              },
              mdi("content-copy"),
              T().copy,
            ),
            el("a.btn", { href: link.value, target: "_blank", rel: "noopener" }, mdi("open-in-new"), T().open),
          ),
        ];
      },
    };

    async function next() {
      const current = STEPS[step];
      if (current.keys.length) await panel.commit(pick(draft, current.keys));
      if (step === STEPS.length - 1) return finish();
      step++;
      remember(sessionStorage, STEP_KEY, step);
      if (current.reload) return location.reload();
      draw();
    }
    function finish() {
      remember(localStorage, SKIP_KEY, "1");
      dialog.close();
    }

    function draw() {
      const { id } = STEPS[step];
      const last = step === STEPS.length - 1;
      dialog.replaceChildren(
        el("p.wizard-progress", {}, T().progress(step + 1, STEPS.length)),
        el("h3", {}, T().steps[id].title),
        el("p.help", {}, T().steps[id].intro),
        el("div.wizard-body", {}, bodies[id]()),
        el(
          "div.modal-buttons",
          {},
          !last && el("button.btn.wizard-skip", { type: "button", onclick: finish }, T().skip),
          step > 0 &&
            el(
              "button.btn",
              {
                type: "button",
                onclick: () => {
                  step--;
                  remember(sessionStorage, STEP_KEY, step);
                  draw();
                },
              },
              T().back,
            ),
          el("button.btn.primary", { type: "button", onclick: next }, last ? T().finish : T().next),
        ),
      );
    }

    // Esc or Skip: closed for now; the checklist stays until everything is set
    dialog.addEventListener("close", () => {
      remember(sessionStorage, STEP_KEY, null);
      dialog.remove();
      panel.render();
    });
    ha.on("states", () => dialog.open && STEPS[step].id === "sensors" && !draft.SENSORS?.length && draw());
    document.body.append(dialog);
    draw();
    dialog.showModal();
  }

  addEventListener("panel-ready", () => {
    const resume = recall(sessionStorage, STEP_KEY);
    if (resume != null) openWizard(+resume);
    else if (!panel.saved().TOKEN && !recall(localStorage, SKIP_KEY)) openWizard();
  });

  /* ---------- Checklist ---------- */
  panel.PAGES.push({
    id: "setup",
    top: true,
    icon: "flag-checkered",
    label: () => T().title,
    hidden: allDone,
    render() {
      const saved = panel.saved();
      return el(
        "section.page",
        {},
        el("h2", {}, T().title),
        el("p.help", {}, T().intro),
        STEPS.filter((step) => step.done).map((step, index) =>
          el(
            "div.row.setup-row",
            {},
            el(
              "div.row-text",
              {},
              el(
                "label",
                { className: step.done(saved) ? "setup-done" : "" },
                mdi(step.done(saved) ? "check-circle" : "circle-outline"),
                T().steps[step.id].title,
              ),
              el("p.help", {}, T().steps[step.id].intro),
            ),
            el(
              "div.row-control",
              {},
              el("button.btn", { type: "button", onclick: () => openWizard(index) }, T().setUp),
            ),
          ),
        ),
        el(
          "div.setup-start",
          {},
          el("button.btn.primary", { type: "button", onclick: () => openWizard(0) }, mdi("play"), T().start),
        ),
      );
    },
  });

  panel.openWizard = openWizard;
})();
