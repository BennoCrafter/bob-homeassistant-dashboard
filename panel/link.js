// The panel's link builder: dashboard URLs with the options applyLink() in
// core/settings.js and ?date= in index.html read. Builds links, saves nothing.
(() => {
  const { el, mdi, CONTROLS } = panel;
  const T = () => panel.texts().link;
  const options = { view: "home", date: "", demo: false, sensors: "", open: "", alarm: false, ring: false };

  function url() {
    const params = new URLSearchParams();
    if (options.view !== "home") params.set("view", options.view);
    if (options.date) params.set("date", options.date.split("-").reverse().join("-")); // date input's YYYY-MM-DD
    if (options.demo) {
      params.set("demo", "1");
      if (options.sensors !== "") params.set("sensors", options.sensors);
      if (options.open !== "") params.set("open", options.open);
      if (options.alarm) params.set("alarm", "07:30");
      if (options.ring) params.set("ring", "1");
    }
    const query = params.toString();
    return panel.dashboardUrl(query ? `?${query}` : "");
  }

  // navigator.clipboard needs https; the panel usually runs on plain http in the LAN
  function copy(input) {
    input.select();
    if (navigator.clipboard && isSecureContext) return navigator.clipboard.writeText(input.value);
    document.execCommand("copy");
    return Promise.resolve();
  }

  function render() {
    const page = el("section.page");
    const output = el("input.input", { type: "text", readOnly: true });
    const open = el("a.btn.primary", { target: "_blank", rel: "noopener" }, mdi("open-in-new"), T().openLink);
    const copied = el("span.help");
    const update = () => {
      output.value = open.href = url();
      copied.textContent = "";
    };
    const set = (key, redraw) => (value) => {
      options[key] = value;
      redraw ? draw() : update();
    };
    const row = (key, control) =>
      el(
        "div.row",
        {},
        el("div.row-text", {}, el("label", {}, T()[key]), T()[`${key}Help`] && el("p.help", {}, T()[`${key}Help`])),
        el("div.row-control", {}, control),
      );
    const number = (key) =>
      el("input.input.num", {
        type: "number",
        min: 0,
        max: 50,
        value: options[key],
        oninput: (e) => set(key)(e.target.value),
      });

    function draw() {
      // Hidden rows are `false`: the DOM's own replaceChildren() would print them as text
      page.replaceChildren(
        ...[
          el("h2", {}, T().title),
          el("p.help", {}, T().intro),
          row(
            "view",
            CONTROLS.select(
              { options: ["home", "sensors", "actions", "weather"], labels: T().views },
              options.view,
              set("view"),
            ),
          ),
          row(
            "date",
            el("input.input.date", { type: "date", value: options.date, oninput: (e) => set("date")(e.target.value) }),
          ),
          row("demo", CONTROLS.toggle({}, options.demo, set("demo", true))),
          options.demo && row("sensors", number("sensors")),
          options.demo && row("open", number("open")),
          options.demo && row("alarm", CONTROLS.toggle({}, options.alarm, set("alarm"))),
          options.demo && row("ring", CONTROLS.toggle({}, options.ring, set("ring"))),
          el(
            "div.link-out",
            {},
            output,
            el(
              "button.btn",
              { type: "button", onclick: () => copy(output).then(() => (copied.textContent = T().copied)) },
              mdi("content-copy"),
              T().copy,
            ),
            open,
          ),
          copied,
        ].filter(Boolean),
      );
      update();
    }
    draw();
    return page;
  }

  panel.PAGES.push({ id: "link", icon: "link-variant", label: () => T().title, render });
})();
