// Pickers for the settings panel (panel/panel.js) that need live data:
// Home Assistant entities (through core/ha-client.js, with the dashboard's own
// URL/token, or demo entities without a token) and the MDI icon names.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const domainOf = entities.domainOf;
  const nameOf = (id) => ha.states[id]?.attributes?.friendly_name || id;

  /* ---------- Entities ---------- */
  // One <datalist> per domain filter, refilled whenever the states change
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
    const ids = Object.keys(ha.states)
      .filter((id) => !domains.length || domains.includes(domainOf(id)))
      .sort();
    list.replaceChildren(...ids.map((id) => el("option", { value: id }, nameOf(id))));
  }

  CONTROLS.entity = (item, value, onChange) =>
    el("input.input", {
      type: "text",
      value: value ?? "",
      list: datalistFor(item.domain).id,
      placeholder: item.domain ? `${[].concat(item.domain)[0]}.…` : "domain.name",
      autocomplete: "off",
      spellcheck: false,
      oninput: (e) => onChange(e.target.value.trim()),
    });

  /* ---------- Icons ---------- */
  // Every MDI name, read from the icon font's stylesheet once
  let iconNames = [];
  fetch("assets/vendor/mdi/css/materialdesignicons.min.css")
    .then((r) => r.text())
    .then((css) => (iconNames = [...new Set([...css.matchAll(/\.mdi-([a-z0-9-]+)::?before/g)].map((m) => m[1]))]));

  CONTROLS.icon = (item, value, onChange) => {
    const preview = el("span.icon-preview", {}, mdi(value || "help"));
    const grid = el("div.icon-grid", { hidden: true });
    const input = el("input.input", {
      type: "text",
      value: value ?? "",
      placeholder: item.placeholder || "search, e.g. window",
      autocomplete: "off",
      spellcheck: false,
      oninput: () => {
        pick(input.value.trim(), false);
        show();
      },
      onfocus: show,
    });
    function pick(name, close = true) {
      preview.replaceChildren(mdi(name || "help"));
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
  // Every opening sensor in HA plus the ones already chosen (e.g. a plain
  // sensor.*), each with a tick, an icon and a name. Value: [{ entity, name, icon }].
  CONTROLS.sensors = (item, value, onChange) => {
    const chosen = new Map((value || []).map((s) => [s.entity, { ...s }]));
    const box = el("div.sensors");
    const emit = () => onChange([...chosen.values()]);

    function draw() {
      const found = Object.keys(ha.states).filter(
        (id) =>
          domainOf(id) === "binary_sensor" && entities.OPENING_CLASSES.includes(ha.states[id].attributes?.device_class),
      );
      const ids = [...new Set([...chosen.keys(), ...found.sort()])];
      box.replaceChildren(
        ...ids.map((id) => {
          const entry = chosen.get(id);
          const deviceClass = ha.states[id]?.attributes?.device_class;
          return el(
            "div.sensor-row.glass",
            { className: `sensor-row glass${entry ? "" : " off"}` },
            el(
              "label.switch",
              { title: "Show" },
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
                CONTROLS.icon({ placeholder: "icon: by type" }, entry.icon, (icon) => {
                  if (icon) entry.icon = icon;
                  else delete entry.icon;
                  emit();
                }),
                CONTROLS.text({ placeholder: nameOf(id) }, entry.name, (name) => {
                  if (name) entry.name = name;
                  else delete entry.name;
                  emit();
                }),
              ),
          );
        }),
        el(
          "div.sensor-add",
          {},
          el("span.help", {}, "Another entity (e.g. a sensor.* reporting open/closed):"),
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
            panel.mdi("plus"),
            "Add",
          ),
        ),
        ids.length ? "" : el("p.help", {}, "No door/window sensors found in Home Assistant yet."),
      );
    }
    draw();
    redraws.add(draw);
    return box;
  };

  /* ---------- Live data ---------- */
  const redraws = new Set(); // sensor lists, redrawn once the first states arrive
  let first = true;
  ha.start({
    onStates() {
      lists.forEach(fill);
      if (first && Object.keys(ha.states).length) {
        first = false;
        redraws.forEach((draw) => draw());
      }
    },
    onForecast() {},
    onStatus() {},
    onConnected() {},
  });
})();
