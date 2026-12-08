// First steps for a dashboard: a wizard that opens while no Home Assistant token is saved (each step
// is saved when you go on), and the "First steps" banner above the panel until all is done.
(() => {
  const { el, mdi, control, wizardStep } = panel;
  const T = () => panel.texts().onboarding;
  const C = () => panel.texts().choose;
  const DASHBOARD = location.pathname.split("/")[2];
  const STEP_KEY = `onboarding-step:${DASHBOARD}`; // sessionStorage: the step to resume after a reload
  const SKIP_KEY = `onboarding-skipped:${DASHBOARD}`; // localStorage: don't open it by itself again
  // ?setup: the whole page, as a fresh start shows it, welcome and name first ("Show setup again");
  // ?setup=connection goes on from the welcome screen, which made the dashboard in the language picked
  const PAGE = new URLSearchParams(location.search).has("setup");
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

  // `reconnect`: the panel's Home Assistant connection starts anew with the saved URL and token.
  // The language has no `done`: there always is one (the default isn't saved), so the banner skips it.
  const STEPS = [
    { id: "language", keys: ["LOCALE"] },
    { id: "connection", keys: ["HA_URL", "TOKEN", "DEMO.FORCE"], reconnect: true, done: (s) => !!s.TOKEN && connected },
    { id: "sensors", keys: ["SENSORS", "DEMO.FORCE"], done: (s) => !!s.SENSORS?.length },
    { id: "speaker", keys: ["ALARM.PLAYER", "ALARM.VOLUME"], done: (s) => !!s["ALARM.PLAYER"] },
    { id: "done", keys: [] },
  ];
  // The full page starts with the welcome screen's name step (choose.js), here renaming this one
  const pageSteps = () => (PAGE ? [STEPS[0], { id: "welcome", keys: [] }, ...STEPS.slice(1)] : STEPS);
  const checked = () => STEPS.filter((step) => step.done);
  const firstOpen = () => STEPS.findIndex((step) => step.done && !step.done(panel.saved()));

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

  // The last language card, as on the welcome screen: asks for another one on GitHub
  function addLanguage() {
    const link = el(
      "a.lang-option.lang-add",
      { target: "_blank", rel: "noopener" },
      mdi("plus"),
      panel.texts().choose.addLanguage,
    );
    languageRequestUrl(panel.texts().choose).then(
      (url) => (link.href = url),
      () => link.remove(),
    );
    return link;
  }

  /* ---------- Wizard ---------- */
  let goTo = null; // the open wizard's step switch: asked for again while open, it moves there
  // `to`: a step's index or id, e.g. "connection"
  function openWizard(to = 0) {
    const steps = pageSteps();
    const index =
      typeof to === "string"
        ? Math.max(
            0,
            steps.findIndex((s) => s.id === to),
          )
        : to;
    if (goTo) return goTo(index);
    const draft = { ...panel.values() };
    const dialog = el(PAGE ? "dialog.modal.wizard.page" : "dialog.modal.wizard");
    let step = index;
    remember(sessionStorage, STEP_KEY, step);
    // Nothing chosen yet: the browser's language, as the setup screen before had it
    if (!("LOCALE" in panel.saved())) {
      const browser = navigator.language.slice(0, 2);
      const locale = Object.values(LANGS)
        .flatMap((l) => Object.keys(l.locales || {}))
        .find((l) => l.startsWith(browser));
      if (locale && locale !== draft.LOCALE) {
        draft.LOCALE = locale;
        panel.commit({ LOCALE: locale });
        panel.setLang(langOf(locale));
      }
    }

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
      // As on the welcome screen; a new name renames this dashboard, and the page goes on at its address
      welcome: () => {
        const names = panel.texts().dashboards;
        const input = el("input.input", { maxLength: 32, autocomplete: "off", spellcheck: false, value: DASHBOARD });
        welcomeName = input;
        return [
          el(
            "label.wizard-field",
            {},
            el("span.wizard-label", {}, names.name),
            input,
            el("span.help", {}, names.nameHelp),
          ),
          (welcomeError = el("p.help.wizard-result.error")),
        ];
      },
      // The full page shows the welcome screen's cards (panel/choose.js), the modal the settings' list
      language: () =>
        PAGE
          ? [
              el(
                "div.lang-list",
                {},
                Object.entries(Object.assign({}, ...Object.values(LANGS).map((l) => l.locales))).map(([code, label]) =>
                  el(
                    "button.lang-option",
                    {
                      type: "button",
                      className: `lang-option${langOf(code) === langOf(draft.LOCALE) ? " active" : ""}`,
                      onclick: () => {
                        draft.LOCALE = code;
                        panel.setLang(langOf(code));
                        draw();
                      },
                    },
                    label,
                  ),
                ),
                addLanguage(),
              ),
            ]
          : [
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
        // Without Home Assistant: why there are none, and demo mode to try it with the demo sensors
        const noHA = !CONFIG.TOKEN;
        const demo = noHA && draft["DEMO.FORCE"];
        const intro = noHA && [
          el(
            "div.no-ha",
            {},
            mdi("lan-disconnect"),
            el("p", {}, panel.texts().noHA),
            el("button.btn", { type: "button", onclick: () => openWizard("connection") }, panel.texts().noHASetUp),
          ),
          el(
            "div.demo-try",
            {},
            panel.CONTROLS.toggle({}, demo, (on) => {
              draft["DEMO.FORCE"] = on;
              draw();
            }),
            el("span", {}, el("strong", {}, panel.texts().tryDemo), el("span.help", {}, panel.texts().tryDemoHelp)),
          ),
        ];
        const found = noHA && !demo ? [] : openingSensors(); // without a token ha.states are demo ones
        if (!found.length) return intro || [el("p.help", {}, statesIn ? T().noSensors : T().testing)];
        // Nothing chosen among these (or the demo ones, now that HA is there): all ticked
        if (!draft.SENSORS?.some((s) => found.includes(s.entity))) draft.SENSORS = found.map((entity) => ({ entity }));
        const chosen = new Set(draft.SENSORS.map((s) => s.entity));
        return [
          ...(intro || []),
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
          PAGE && panel.livePreview({ config: () => ({}) }).el, // how it looks, before opening it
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

    let welcomeName, welcomeError;
    async function next() {
      const current = steps[step];
      if (current.id === "welcome" && welcomeName.value.trim() !== DASHBOARD) {
        const res = await fetch("api/dashboards/rename", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
          body: JSON.stringify({ name: welcomeName.value.trim() }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok)
          return (welcomeError.textContent =
            body.error === "name taken" ? panel.texts().dashboards.taken : panel.texts().dashboards.nameHelp);
        return (location.href = `${body.url}?setup=connection`);
      }
      if (current.reconnect && draft.TOKEN) draft["DEMO.FORCE"] = false; // demo was only until HA is there
      if (current.keys.length) await panel.commit(pick(draft, current.keys));
      if (step === steps.length - 1) return finish();
      step++;
      remember(sessionStorage, STEP_KEY, step);
      if (current.reconnect) {
        for (const key of current.keys) settings.setPath(CONFIG, key, draft[key]);
        connected = statesIn = false;
        ha.restart();
      }
      draw(1);
    }
    function go(to, dir) {
      step = to;
      remember(sessionStorage, STEP_KEY, step);
      draw(dir);
    }
    goTo = (to) => go(to, to < step ? -1 : 1);
    function finish() {
      remember(localStorage, SKIP_KEY, "1");
      if (PAGE) history.replaceState(null, "", location.pathname + location.hash);
      dialog.close();
    }

    function draw(dir = 0) {
      const { id } = steps[step];
      const last = step === steps.length - 1;
      wizardStep(dialog, {
        index: step,
        count: steps.length,
        dir,
        // The full page opens as the welcome screen does: the language under a welcome
        title: id === "welcome" ? C().nameTitle : PAGE && id === "language" ? C().setupTitle : T().steps[id].title,
        intro: id === "welcome" ? C().setupIntro : PAGE && id === "language" ? C().languageIntro : T().steps[id].intro,
        lead:
          PAGE && (id === "language" || id === "welcome") && el("img.setup-logo", { src: "/assets/logo.svg", alt: "" }),
        body: bodies[id](),
        buttons: [
          !last && el("button.wizard-skip", { type: "button", onclick: finish }, T().skip),
          step > 0 &&
            el(
              "button.btn",
              {
                type: "button",
                onclick: () => go(step - 1, -1),
              },
              T().back,
            ),
          last && PAGE && el("button.btn", { type: "button", onclick: finish }, T().toSettings),
          last && PAGE
            ? el("a.btn.primary", { href: panel.dashboardUrl(), onclick: finish }, panel.texts().openDashboard)
            : el("button.btn.primary", { type: "button", onclick: next }, last ? T().finish : T().next),
        ],
      });
    }

    // Esc or Skip: closed for now; the banner stays until everything is set
    dialog.addEventListener("close", () => {
      remember(sessionStorage, STEP_KEY, null);
      goTo = null;
      dialog.remove();
      panel.render();
    });
    // The step may be drawn before the states are in: again once they are (rows don't move after that)
    let statesIn = false;
    ha.on("states", () => {
      if (statesIn || ha.isDemo()) return;
      statesIn = true;
      if (dialog.open && steps[step].id === "sensors") draw();
    });
    document.body.append(dialog);
    draw();
    dialog.showModal();
  }

  addEventListener("panel-ready", () => {
    const resume = recall(sessionStorage, STEP_KEY);
    if (resume != null) openWizard(+resume);
    else if (PAGE) openWizard(new URLSearchParams(location.search).get("setup"));
    else if (!panel.saved().TOKEN && !recall(localStorage, SKIP_KEY)) openWizard();
  });

  /* ---------- Banner ---------- */
  function drawBanner() {
    const banner = document.getElementById("setupBanner");
    const saved = panel.saved();
    const steps = checked();
    const done = steps.filter((step) => step.done(saved)).length;
    banner.hidden = done === steps.length;
    if (banner.hidden) return;
    banner.replaceChildren(
      mdi("flag-checkered"),
      el("strong", {}, T().title),
      el(
        "span.setup-dots",
        {},
        steps.map((step) => el("span", { className: step.done(saved) ? "done" : "", title: T().steps[step.id].title })),
      ),
      el("span.help", {}, T().progress(done, steps.length)),
      el(
        "button.btn.primary",
        { type: "button", onclick: () => openWizard(done ? firstOpen() : 0) },
        done ? T().resume : T().setUp,
      ),
    );
  }
  addEventListener("panel-render", drawBanner);

  panel.openWizard = openWizard;
})();
