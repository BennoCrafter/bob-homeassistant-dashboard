// Panel controls that need live data: Home Assistant entities (with the
// dashboard's own connection, or demo entities) and the MDI icon names.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const T = () => panel.texts();
  const domainOf = entities.domainOf;
  const nameOf = (id) => ha.states[id]?.attributes?.friendly_name || id;
  // No token: the panel's connection runs on demo entities, offered only once demo mode is switched on
  const noHA = () => !CONFIG.TOKEN && !panel.values()["DEMO.FORCE"];

  /* ---------- Entities ---------- */
  // One <datalist> per domain filter, refilled on every state change
  const lists = new Map();
  function datalistFor(domain) {
    const key = [].concat(domain || []).join(",");
    if (!lists.has(key)) {
      const list = el("datalist", { id: `entities-${lists.size}` });
      document.body.append(list);
      lists.set(key, { list, domains: [].concat(domain || []) });
      fill(lists.get(key));
    }
    return lists.get(key).list;
  }
  function fill({ list, domains }) {
    const ids = Object.keys(noHA() ? {} : ha.states)
      .filter((id) => !domains.length || domains.includes(domainOf(id)))
      .sort();
    const tag = (id) => ("mass_player_type" in (ha.states[id].attributes || {}) ? " · Music Assistant" : "");
    list.replaceChildren(...ids.map((id) => el("option", { value: id }, nameOf(id) + tag(id))));
  }

  CONTROLS.entity = (item, value, onChange) =>
    el("input.input", {
      type: "text",
      value: value ?? "",
      list: datalistFor(item.domain).id,
      placeholder: noHA() ? T().noHAEntity : item.domain ? `${[].concat(item.domain)[0]}.…` : "domain.name",
      autocomplete: "off",
      spellcheck: false,
      oninput: (e) => onChange(e.target.value.trim()),
    });

  /* ---------- Icons ---------- */
  let iconNames = [];
  fetch("assets/vendor/mdi/css/materialdesignicons.min.css")
    .then((r) => r.text())
    .then((css) => (iconNames = [...new Set([...css.matchAll(/\.mdi-([a-z0-9-]+)::?before/g)].map((m) => m[1]))]));

  CONTROLS.icon = (item, value, onChange) => {
    // item.fallback: what the dashboard shows while no icon is set
    const preview = el("span.icon-preview", {}, mdi(value || item.fallback || "help"));
    // mousedown keeps the focus in the input: Safari doesn't focus clicked buttons, so focusout would hide the grid first
    const grid = el("div.icon-grid", { hidden: true, onmousedown: (e) => e.preventDefault() });
    const input = el("input.input", {
      type: "text",
      value: value ?? "",
      placeholder: item.placeholder || T().iconSearch,
      autocomplete: "off",
      spellcheck: false,
      oninput: () => {
        pick(input.value.trim(), false);
        show();
      },
      onfocus: show,
    });
    function pick(name, close = true) {
      preview.replaceChildren(mdi(name || item.fallback || "help"));
      onChange(name);
      if (close) {
        input.value = name;
        grid.hidden = true;
      }
    }
    function show() {
      const query = input.value.trim().toLowerCase().replace(/^mdi:/, "");
      const matches = iconNames.filter((n) => n.includes(query)).slice(0, 60);
      grid.replaceChildren(
        ...matches.map((name) =>
          el("button.icon-btn", { type: "button", title: name, onclick: () => pick(name) }, mdi(name)),
        ),
      );
      grid.hidden = !matches.length;
    }
    const box = el("div.icon-picker", {}, el("span.with-unit", {}, preview, input), grid);
    box.addEventListener("focusout", (e) => {
      if (!box.contains(e.relatedTarget)) grid.hidden = true;
    });
    return box;
  };

  /* ---------- Door/window sensors ---------- */
  // Every opening sensor in HA plus the ones already chosen (e.g. a sensor.*).
  // Value: [{ entity, name, icon, type }].
  CONTROLS.sensors = (item, value, onChange) => {
    const chosen = new Map((value || []).map((s) => [s.entity, { ...s }]));
    const box = el("div.sensors");
    const emit = () => onChange([...chosen.values()]);
    let order = []; // rows keep their place while sensors are switched on and off

    // Without Home Assistant: why there are none, and demo mode to try it with sample sensors
    const demoToggle = () =>
      !CONFIG.TOKEN &&
      el(
        "div.demo-try",
        {},
        CONTROLS.toggle({}, panel.values()["DEMO.FORCE"], (on) => {
          panel.values()["DEMO.FORCE"] = on;
          lists.forEach(fill);
          panel.render();
        }),
        el("span", {}, el("strong", {}, T().tryDemo), el("span.help", {}, T().tryDemoHelp)),
      );

    function draw() {
      if (noHA())
        return box.replaceChildren(
          el(
            "div.no-ha",
            {},
            mdi("lan-disconnect"),
            el("p", {}, T().noHA),
            el("button.btn.primary", { type: "button", onclick: () => panel.openWizard("connection") }, T().noHASetUp),
          ),
          demoToggle(),
        );
      const found = Object.keys(ha.states).filter(
        (id) =>
          domainOf(id) === "binary_sensor" && entities.OPENING_CLASSES.includes(ha.states[id].attributes?.device_class),
      );
      const ids = [...new Set([...order, ...chosen.keys(), ...found.sort()])];
      if (found.length) order = ids; // fixed once the states are in
      box.replaceChildren(
        ...ids.map((id) => {
          const entry = chosen.get(id);
          const deviceClass = ha.states[id]?.attributes?.device_class;
          return el(
            "div.sensor-row",
            { className: `sensor-row${entry ? "" : " off"}` },
            el(
              "label.switch",
              { title: T().show },
              el("input", {
                type: "checkbox",
                checked: !!entry,
                onchange: (e) => {
                  if (e.target.checked) chosen.set(id, { entity: id });
                  else chosen.delete(id);
                  emit();
                  draw();
                },
              }),
              el("span"),
            ),
            el(
              "div.sensor-id",
              {},
              el("strong", {}, nameOf(id)),
              el("small", {}, id + (deviceClass ? ` · ${deviceClass}` : "")),
            ),
            entry &&
              el(
                "div.sensor-edit",
                {},
                CONTROLS.icon(
                  { placeholder: T().iconByType, fallback: entities.sensorIcon(id) },
                  entry.icon,
                  (icon) => {
                    if (icon) entry.icon = icon;
                    else delete entry.icon;
                    emit();
                  },
                ),
                CONTROLS.text({ placeholder: nameOf(id) }, entry.name, (name) => {
                  if (name) entry.name = name;
                  else delete entry.name;
                  emit();
                }),
                // "" = by the type rules (Advanced)
                CONTROLS.select(
                  {
                    options: ["", "door", "window", "garage_door"],
                    labels: { "": T().typeAuto, ...T().settings["SENSOR_RULES.type"].options },
                  },
                  entry.type || "",
                  (type) => {
                    if (type) entry.type = type;
                    else delete entry.type;
                    emit();
                  },
                ),
              ),
          );
        }),
        el(
          "div.sensor-add",
          {},
          el("span.help", {}, T().otherEntity),
          CONTROLS.entity({ domain: ["binary_sensor", "sensor", "cover", "group"] }, "", () => {}),
          el(
            "button.btn",
            {
              type: "button",
              onclick: (e) => {
                const id = e.target.closest(".sensor-add").querySelector("input").value.trim();
                if (!id || chosen.has(id)) return;
                chosen.set(id, { entity: id });
                emit();
                draw();
              },
            },
            mdi("plus"),
            T().add,
          ),
        ),
        ids.length ? "" : el("p.help", {}, T().noSensorsFound),
        demoToggle(),
      );
    }
    draw();
    redraws.add(draw);
    return box;
  };

  /* ---------- Live data ---------- */
  const redraws = new Set(); // sensor pickers, drawn again once the first states arrive
  let first = true;
  ha.on("states", () => {
    lists.forEach(fill);
    if (first && Object.keys(ha.states).length) {
      first = false;
      redraws.forEach((draw) => draw());
      panel.updateWarnings(); // checks that look at entities, e.g. what a speaker can play
    }
  });
  ha.start();
})();
