// The panel's dashboards page: every dashboard on this server (e.g. one per Echo), and copying,
// renaming or deleting this one through server.py's /api/dashboards.
(() => {
  const { el, mdi, modal } = panel;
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
    const copyName = nameInput();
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
          copyName,
          el(
            "button.btn.primary",
            {
              type: "button",
              onclick: async () => {
                const res = await send("POST", "api/dashboards", { name: copyName.value.trim() });
                res.ok ? (location.href = res.url) : fail(res);
              },
            },
            mdi("content-copy"),
            T().create,
          ),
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

  panel.PAGES.push({ id: "dashboards", icon: "view-dashboard-variant", label: () => T().title, render });
})();
