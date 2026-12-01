// Settings panel (settings.html): a form built from settings.SECTIONS
// (core/settings.js), saved to server.py. Only values that differ from
// config.js / the defaults are saved, so config.js keeps working for the rest.
//
// Each setting gets the control CONTROLS[typeOf(item)]: a function
// (item, value, onChange) -> element. To support a new meta.type, add one.
(() => {
  /* ---------- State ---------- */
  const items = settings.SECTIONS.flatMap((s) => s.items);
  const fileValues = {}; // config.js / defaults, per key, in the form the panel edits
  let saved = {}; // what the server has
  let values = {}; // what the form shows

  /* ---------- DOM helper ---------- */
  // el("div.row", { onclick }, child, "text", ...)
  function el(tag, props = {}, ...children) {
    const [name, ...classes] = tag.split(".");
    const node = document.createElement(name);
    if (classes.length) node.className = classes.join(" ");
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key in node && key !== "list") node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.flat().filter((c) => c != null && c !== false));
    return node;
  }
  const mdi = (name) =>
    el(`i.mdi.mdi-${(ICONS[name] || String(name).replace(/^mdi:/, "")).replace(/[^a-z0-9-]/g, "")}`);
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* ---------- Controls ---------- */
  function typeOf(item) {
    if (item.type) return item.type;
    if (item.options) return "select";
    if (typeof item.default === "boolean") return "toggle";
    if (typeof item.default === "number") return "number";
    return "text";
  }

  const CONTROLS = {
    text: (item, value, onChange) =>
      el("input.input", {
        type: item.secret ? "password" : "text",
        value: value ?? "",
        placeholder: item.placeholder || "",
        autocomplete: "off",
        oninput: (e) => onChange(e.target.value),
      }),

    regex: (item, value, onChange) => CONTROLS.text({ ...item, placeholder: "e.g. sensor|sensor" }, value, onChange),

    number: (item, value, onChange) =>
      el(
        "span.with-unit",
        {},
        el("input.input.num", {
          type: "number",
          value: value ?? "",
          min: item.min ?? "",
          max: item.max ?? "",
          step: item.step ?? 1,
          oninput: (e) => e.target.value !== "" && e.target.checkValidity() && onChange(Number(e.target.value)),
        }),
        item.unit && el("span.unit", {}, item.unit),
      ),

    range: (item, value, onChange) => {
      const out = el("span.unit", {}, `${value}${item.unit || ""}`);
      return el(
        "span.with-unit",
        {},
        el("input.range", {
          type: "range",
          value,
          min: item.min ?? 0,
          max: item.max ?? 1,
          step: item.step ?? 0.01,
          oninput: (e) => {
            out.textContent = `${e.target.value}${item.unit || ""}`;
            onChange(Number(e.target.value));
          },
        }),
        out,
      );
    },

    toggle: (item, value, onChange) =>
      el(
        "label.switch",
        {},
        el("input", { type: "checkbox", checked: !!value, onchange: (e) => onChange(e.target.checked) }),
        el("span"),
      ),

    // options: [[value, label], ...]; values may be booleans, so the <option>s carry indexes
    select: (item, value, onChange) =>
      el(
        "select.input",
        { onchange: (e) => onChange(item.options[e.target.value][0]) },
        item.options.map(([optionValue, label], i) =>
          el("option", { value: i, selected: same(optionValue, value) }, label),
        ),
      ),

    color: (item, value, onChange) =>
      el("input.color", { type: "color", value: value || "#000000", oninput: (e) => onChange(e.target.value) }),

    // Upgraded to a live Home Assistant picker in panel/pickers.js
    entity: (item, value, onChange) =>
      CONTROLS.text({ ...item, placeholder: item.domain ? `${[].concat(item.domain)[0]}.…` : "" }, value, onChange),
    entities: (item, value, onChange) =>
      CONTROLS.text(item, (value || []).join(", "), (text) => onChange(text.split(/[\s,]+/).filter(Boolean))),
    icon: (item, value, onChange) => {
      const preview = el("span.icon-preview", {}, mdi(value || "help"));
      return el(
        "span.with-unit",
        {},
        preview,
        CONTROLS.text({ ...item, placeholder: "mdi name, e.g. lightbulb" }, value, (name) => {
          preview.replaceChildren(mdi(name || "help"));
          onChange(name);
        }),
      );
    },

    // Rows of meta.fields; add, remove, move up/down
    list: (item, value, onChange) => {
      const box = el("div.list");
      const rows = clone(value) || [];
      const update = () => {
        onChange(clone(rows));
        draw();
      };
      function draw() {
        box.replaceChildren(
          ...rows.map((row, i) =>
            el(
              "div.list-row.glass",
              {},
              el(
                "div.list-fields",
                {},
                item.fields.map((field) =>
                  el(
                    "label.field",
                    {},
                    el("span.field-label", {}, field.label),
                    control(field, row[field.key], (v) => {
                      row[field.key] = v;
                      onChange(clone(rows));
                    }),
                  ),
                ),
              ),
              el(
                "div.list-tools",
                {},
                el(
                  "button.icon-btn",
                  {
                    type: "button",
                    title: "Up",
                    disabled: i === 0,
                    onclick: () => (rows.splice(i - 1, 0, rows.splice(i, 1)[0]), update()),
                  },
                  mdi("up"),
                ),
                el(
                  "button.icon-btn",
                  {
                    type: "button",
                    title: "Down",
                    disabled: i === rows.length - 1,
                    onclick: () => (rows.splice(i + 1, 0, rows.splice(i, 1)[0]), update()),
                  },
                  mdi("down"),
                ),
                el(
                  "button.icon-btn",
                  { type: "button", title: "Remove", onclick: () => (rows.splice(i, 1), update()) },
                  mdi("delete"),
                ),
              ),
            ),
          ),
          el(
            "button.btn.add",
            {
              type: "button",
              onclick: () => {
                rows.push(Object.fromEntries(item.fields.map((f) => [f.key, clone(f.default)])));
                update();
              },
            },
            mdi("plus"),
            "Add",
          ),
        );
      }
      draw();
      return box;
    },
  };

  const control = (item, value, onChange) => (CONTROLS[typeOf(item)] || CONTROLS.text)(item, value, onChange);

  /* ---------- Form ---------- */
  function renderForm() {
    const tabs = document.getElementById("tabs");
    const form = document.getElementById("form");
    const current = location.hash.slice(1) || settings.SECTIONS[0].id;
    tabs.replaceChildren(
      ...settings.SECTIONS.map((s) =>
        el("a.tab", { href: `#${s.id}`, className: `tab${s.id === current ? " active" : ""}` }, s.label),
      ),
    );
    const section = settings.SECTIONS.find((s) => s.id === current) || settings.SECTIONS[0];
    form.replaceChildren(
      el(
        "section.panel.glass",
        {},
        el("h2", {}, section.label),
        section.items.map((item) =>
          el(
            "div.row",
            { className: `row row-${typeOf(item)}` },
            el("div.row-text", {}, el("label", {}, item.label), item.help && el("p.help", {}, item.help)),
            el(
              "div.row-control",
              {},
              control(item, values[item.key], (v) => setValue(item.key, v)),
            ),
          ),
        ),
      ),
    );
  }

  function setValue(key, value) {
    values[key] = value;
    updateSavebar();
  }

  // What gets saved: the keys whose value differs from config.js / the default
  function changes() {
    return Object.fromEntries(
      items.filter((i) => !same(values[i.key], fileValues[i.key])).map((i) => [i.key, values[i.key]]),
    );
  }

  function updateSavebar(text) {
    const dirty = !same(changes(), saved);
    document.getElementById("savebar").hidden = !dirty && !text;
    document.getElementById("saveText").textContent = text || "Unsaved changes";
  }

  async function save() {
    const body = changes();
    const res = await fetch("api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res?.ok) return updateSavebar(`Not saved (${res ? res.status : "no connection"})`);
    saved = body;
    updateSavebar("Saved. The dashboard reloads within 10 s.");
    setTimeout(() => updateSavebar(), 2500);
  }

  /* ---------- Start ---------- */
  // config.js + defaults, turned back into the panel's form of each value
  function readFileValues() {
    const config = settings.apply(structuredClone(settings.file), null);
    for (const item of items) {
      let value = item.key.split(".").reduce((o, part) => o?.[part], config);
      if (value instanceof RegExp) value = value.source;
      fileValues[item.key] = clone(value ?? null);
    }
    fileValues.SENSORS = config.SENSORS.map((entity) => ({ entity, ...config.SENSOR_OPTIONS[entity] }));
  }

  async function start() {
    readFileValues();
    const res = await fetch("api/settings", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      document
        .getElementById("form")
        .replaceChildren(
          el(
            "section.panel.glass",
            {},
            el("h2", {}, "Needs the dashboard server"),
            el(
              "p.help",
              {},
              "Settings are saved by server.py (the Docker setup). Served as plain files (e.g. from Home Assistant's /config/www), edit config.js instead.",
            ),
          ),
        );
      return;
    }
    saved = await res.json();
    values = { ...clone(fileValues), ...clone(saved) };
    renderForm();
    addEventListener("hashchange", renderForm);
    document.getElementById("save").addEventListener("click", save);
    document.getElementById("discard").addEventListener("click", () => {
      values = { ...clone(fileValues), ...clone(saved) };
      renderForm();
      updateSavebar();
    });
    addEventListener("beforeunload", (e) => {
      if (!same(changes(), saved)) e.preventDefault();
    });
  }

  window.panel = { CONTROLS, el, mdi, control, setValue, values: () => values };
  start();
})();
