// The panel's dashboards page: every dashboard on this server (e.g. one per Echo), a new one (a modal:
// name, then a copy of one or an empty start with the onboarding), renaming or deleting this one,
// through server.py's /api/dashboards.
(() => {
  const { el, mdi, modal, CONTROLS } = panel;
  const T = () => panel.texts().dashboards;
  const send = (method, path, body) =>
    fetch(path, {
      method,
      headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
      body: body && JSON.stringify(body),
    }).then(async (res) => ({ ok: res.ok, ...(await res.json().catch(() => ({}))) }));

  function render() {
    const page = el("section.page", {}, el("h2", {}, T().title), el("p.help", {}, T().intro));
    fetch("api/dashboards", { cache: "no-store" })
      .then((res) => res.json())
      .then(
        ({ names, current }) => draw(page, names, current),
        () => {},
      );
    return page;
  }

  function draw(page, names, current) {
    const error = el("p.help");
    const nameInput = () => el("input.input", { type: "text", maxLength: 32, pattern: "[a-z0-9][a-z0-9\\-]*" });
    const fail = (res) => (error.textContent = res.error || T().failed);
    const newName = nameInput();
    const base = (name) => `/${name}/`;
    const list = el(
      "div",
      {},
      names.map((name) =>
        el(
          "div.row",
          {},
          el("div.row-text", {}, el("label", {}, name === current ? `${name} · ${T().current}` : name)),
          el(
            "div.row-control",
            {},
            el("a.btn", { href: base(name), target: "_blank", rel: "noopener" }, mdi("open-in-new"), T().open),
            name !== current && el("a.btn", { href: `/settings/${name}/` }, mdi("cog"), T().settings),
          ),
        ),
      ),
    );
    const row = (label, help, control) =>
      el(
        "div.row",
        {},
        el("div.row-text", {}, el("label", {}, label), el("p.help", {}, help)),
        el("div.row-control", {}, el("div.link-out", {}, ...control)),
      );
    // Hidden rows are `false`: the DOM's own append() would print them as text
    page.append(
      ...[
        list,
        row(T().copy, T().copyHelp, [
          el(
            "button.btn.primary",
            { type: "button", onclick: () => newDashboard(names, current) },
            mdi("plus"),
            T().create,
          ),
        ]),
        row(panel.texts().onboarding.title, T().setupHelp, [
          el("a.btn", { href: "#setup" }, mdi("flag-checkered"), panel.texts().onboarding.start),
        ]),
        current !== "default" &&
          row(T().rename, T().renameHelp, [
            newName,
            el(
              "button.btn",
              {
                type: "button",
                onclick: async () => {
                  const res = await send("POST", "api/dashboards/rename", { name: newName.value.trim() });
                  res.ok ? (location.href = res.url) : fail(res);
                },
              },
              T().renameButton,
            ),
          ]),
        current !== "default" &&
          row(T().delete, T().deleteHelp, [
            el(
              "button.btn",
              {
                type: "button",
                onclick: async () => {
                  if (!(await modal(T().confirmDelete(current), { ok: T().delete, cancel: panel.texts().cancel })))
                    return;
                  const res = await send("DELETE", "api/dashboards");
                  res.ok ? (location.href = res.url) : fail(res);
                },
              },
              mdi("delete"),
              T().delete,
            ),
          ]),
        error,
      ].filter(Boolean),
    );
  }

  // Step 1 the name, step 2 what it starts from; then its own panel (an empty one opens the onboarding)
  function newDashboard(names, current) {
    const dialog = el("dialog.modal.wizard");
    const name = el("input.input", { type: "text", maxLength: 32, autocomplete: "off", spellcheck: false });
    const error = el("p.help.wizard-result.error");
    let from = current; // a dashboard's name, or null: empty
    const step = (n, body, buttons) =>
      dialog.replaceChildren(
        el("p.wizard-progress", {}, panel.texts().onboarding.progress(n, 2)),
        el("h3", {}, T().newTitle),
        el("div.wizard-body", {}, ...body),
        error,
        el("div.modal-buttons", {}, ...buttons),
      );
    const cancel = el("button.btn", { type: "button", onclick: () => dialog.close() }, panel.texts().cancel);
    const choice = (value, label, help, extra) =>
      el(
        "label.wizard-choice",
        {},
        el("input", {
          type: "radio",
          name: "from",
          checked: (from === null) === (value === null),
          onchange: () => (from = value === null ? null : copyOf),
        }),
        el("span", {}, el("strong", {}, label), el("span.help", {}, help), extra),
      );
    let copyOf = current;
    function first() {
      error.textContent = "";
      step(
        1,
        [el("label.wizard-field", {}, el("span.wizard-label", {}, T().name), name, el("span.help", {}, T().nameHelp))],
        [
          cancel,
          el(
            "button.btn.primary",
            {
              type: "button",
              onclick: () => {
                const value = name.value.trim();
                if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(value)) return (error.textContent = T().nameHelp);
                if (names.includes(value)) return (error.textContent = T().taken);
                second();
              },
            },
            panel.texts().onboarding.next,
          ),
        ],
      );
      name.focus();
    }
    function second() {
      error.textContent = "";
      const select = CONTROLS.select({ options: names, labels: {} }, copyOf, (v) => {
        copyOf = v;
        if (from !== null) from = v;
      });
      step(
        2,
        [choice(current, T().fromCopy, T().fromCopyHelp, select), choice(null, T().fromEmpty, T().fromEmptyHelp)],
        [
          el("button.btn", { type: "button", onclick: first }, panel.texts().onboarding.back),
          el(
            "button.btn.primary",
            {
              type: "button",
              onclick: async () => {
                const res = await send("POST", "api/dashboards", { name: name.value.trim(), from });
                res.ok ? (location.href = res.url) : (error.textContent = res.error || T().failed);
              },
            },
            T().create,
          ),
        ],
      );
    }
    name.addEventListener("keydown", (e) => e.key === "Enter" && dialog.querySelector(".btn.primary").click());
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    first();
    dialog.showModal();
  }

  panel.PAGES.push({ id: "dashboards", icon: "view-dashboard-variant", label: () => T().title, render });
})();
