// The Demo page's link block: a dashboard link in demo mode with the options applyLink() in
// core/settings.js reads. Builds links, saves nothing.
(() => {
  const { el, mdi, CONTROLS } = panel;
  const T = () => panel.texts().link;
  const options = { sensors: "", open: "", alarm: false, ring: false };

  function url() {
    const params = new URLSearchParams({ demo: "1" });
    if (options.sensors !== "") params.set("sensors", options.sensors);
    if (options.open !== "") params.set("open", options.open);
    if (options.alarm) params.set("alarm", "07:30");
    if (options.ring) params.set("ring", "1");
    return panel.dashboardUrl(`?${params}`);
  }

  // navigator.clipboard needs https; the panel usually runs on plain http in the LAN
  function copy(input) {
    input.select();
    if (navigator.clipboard && isSecureContext) return navigator.clipboard.writeText(input.value);
    document.execCommand("copy");
    return Promise.resolve();
  }

  function render() {
    const output = el("input.input", { type: "text", readOnly: true });
    const open = el("a.btn.primary", { target: "_blank", rel: "noopener" }, mdi("open-in-new"), T().openLink);
    const copied = el("span.help");
    const update = () => {
      output.value = open.href = url();
      copied.textContent = "";
    };
    const set = (key) => (value) => {
      options[key] = value;
      update();
    };
    const row = (key, control) =>
      el(
        "div.row",
        {},
        el("div.row-text", {}, el("label", {}, T()[key]), el("p.help", {}, T()[`${key}Help`])),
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
    const page = el(
      "section.page",
      {},
      el("h2", {}, T().title),
      el("p.help", {}, T().intro),
      row("sensors", number("sensors")),
      row("open", number("open")),
      row("alarm", CONTROLS.toggle({}, options.alarm, set("alarm"))),
      row("ring", CONTROLS.toggle({}, options.ring, set("ring"))),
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
    );
    update();
    return page;
  }

  panel.SECTION_EXTRAS.demo = render;
})();
