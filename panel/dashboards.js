// The panel's dashboards: every dashboard on this server (e.g. one per Echo) as cards with a live
// preview, a new one (a modal: name, then a copy of one or an empty start with the onboarding),
// renaming or deleting this one, and the switcher behind the dashboard's name in the header; all
// through server.py's /api/dashboards.
(() => {
  const { el, mdi, modal, wizardStep } = panel;
  const T = () => panel.texts().dashboards;
  const W = () => panel.texts().onboarding;
  const current = location.pathname.split("/")[2];
  const send = (method, path, body) =>
    fetch(path, {
      method,
      headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
      body: body && JSON.stringify(body),
    }).then(async (res) => ({ ok: res.ok, ...(await res.json().catch(() => ({}))) }));
  let names; // fetched once: the page and the switcher both need them
  const loadNames = () =>
    (names ||= fetch("api/dashboards", { cache: "no-store" })
      .then((res) => res.json())
      .then((body) => body.names));

  function render() {
    const page = el("section.page", {}, el("h2", {}, T().title), el("p.help", {}, T().intro));
    loadNames().then(
      (all) => draw(page, all),
      () => {},
    );
    return page;
  }

  function draw(page, all) {
    const error = el("p.help.wizard-result.error");
    // One row of buttons per scope, coloured by how much they undo; their help as the tooltip
    const button = (icon, label, help, onclick, kind = "") =>
      el(`button.btn${kind}`, { type: "button", title: help, onclick }, mdi(icon), label);
    const group = (title, help, ...buttons) =>
      el("div.dash-group", {}, el("h3", {}, title), el("p.help", {}, help), el("div.btn-row", {}, buttons));
    page.append(
      dashboardCards(all, { open: (name) => `/settings/${name}/`, current, texts: T() }),
      el(
        "div.dash-actions",
        {},
        group(
          T().copy,
          T().copyHelp,
          button("plus", T().create, T().copyHelp, () => newDashboard(all), ".primary"),
        ),
        group(
          T().thisOne(current),
          T().thisOneHelp,
          button("pencil", T().renameButton, T().renameHelp, () => rename(all)),
          button("flag-checkered", T().setupAgainButton, T().setupAgainHelp, () => (location.href = "?setup")),
          button(
            "restore",
            T().reset,
            T().resetHelp,
            async () => {
              if (!(await modal(T().confirmReset(current), { ok: T().resetButton, cancel: panel.texts().cancel })))
                return;
              const res = await send("POST", "api/dashboards/reset");
              res.ok ? (location.href = res.url) : (error.textContent = res.error || T().failed);
            },
            ".caution",
          ),
          button(
            "delete",
            T().delete,
            T().deleteHelp,
            async () => {
              if (!(await modal(T().confirmDelete(current), { ok: T().delete, cancel: panel.texts().cancel }))) return;
              const res = await send("DELETE", "api/dashboards");
              res.ok ? (location.href = res.url) : (error.textContent = res.error || T().failed);
            },
            ".danger",
          ),
        ),
        el(
          "div.dash-group.danger-zone",
          {},
          el("h3", {}, T().deleteAll),
          el("p.help", {}, T().deleteAllHelp),
          el(
            "div.btn-row",
            {},
            button(
              "delete-forever",
              T().deleteAllButton,
              T().deleteAllHelp,
              async () => {
                const ok = { ok: T().deleteAllButton, cancel: panel.texts().cancel };
                if (!(await modal(T().confirmDeleteAll(all.length), ok))) return;
                // Each through its own panel, so one with a password asks for it; this one last
                for (const name of [...all.filter((n) => n !== current), current]) {
                  const res = await send("DELETE", `/settings/${name}/api/dashboards`);
                  if (!res.ok) return (error.textContent = `${name}: ${res.error || T().failed}`);
                }
                location.href = "/";
              },
              ".danger",
            ),
          ),
        ),
        error,
      ),
    );
  }

  // A name field that checks itself: "" when fine, else why not
  function nameField(all, value = "") {
    const input = el("input.input", { type: "text", maxLength: 32, autocomplete: "off", spellcheck: false, value });
    const check = () => {
      const name = input.value.trim();
      if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(name)) return T().nameHelp;
      return all.includes(name) && name !== value ? T().taken : "";
    };
    const field = el(
      "label.wizard-field",
      {},
      el("span.wizard-label", {}, T().name),
      input,
      el("span.help", {}, T().nameHelp),
    );
    return { input, field, check };
  }

  function openDialog() {
    const dialog = el("dialog.modal.wizard");
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }
  const cancelButton = (dialog) =>
    el("button.btn", { type: "button", onclick: () => dialog.close() }, panel.texts().cancel);

  function rename(all) {
    const dialog = openDialog();
    const { input, field, check } = nameField(all, current);
    const error = el("p.help.wizard-result.error");
    const go = async () => {
      if (input.value.trim() === current) return dialog.close();
      if ((error.textContent = check())) return;
      const res = await send("POST", "api/dashboards/rename", { name: input.value.trim() });
      res.ok ? (location.href = res.url) : (error.textContent = res.error || T().failed);
    };
    input.addEventListener("keydown", (e) => e.key === "Enter" && go());
    wizardStep(dialog, {
      title: T().rename,
      intro: T().renameHelp,
      body: [field, error],
      buttons: [cancelButton(dialog), el("button.btn.primary", { type: "button", onclick: go }, T().renameButton)],
    });
    input.select();
  }

  // Step 1 the name, step 2 what it starts from; then its own panel (an empty one opens the onboarding)
  function newDashboard(all) {
    const dialog = openDialog();
    const { input, field, check } = nameField(all);
    const error = el("p.help.wizard-result.error");
    let from = current; // a dashboard's name, or null: empty
    let copyOf = current;
    const step = (index, dir, body, buttons) =>
      wizardStep(dialog, { index, count: 2, dir, title: T().newTitle, body: [...body, error], buttons });

    function first(dir = 0) {
      error.textContent = "";
      const next = () => {
        if (!(error.textContent = check())) second();
      };
      input.onkeydown = (e) => void (e.key === "Enter" && next()); // a false return would cancel typing
      step(
        0,
        dir,
        [field],
        [cancelButton(dialog), el("button.btn.primary", { type: "button", onclick: next }, W().next)],
      );
      input.focus();
    }

    function second() {
      error.textContent = "";
      const radios = [];
      const choice = (value, icon, label, help, extra) => {
        const radio = el("input", {
          type: "radio",
          name: "from",
          checked: (from === null) === (value === null),
          onchange: () => (from = value === null ? null : copyOf),
        });
        radios.push(radio);
        return el(
          "label.choice-card",
          {},
          radio,
          el("span.radio-dot"),
          mdi(icon),
          el("strong", {}, label),
          el("span.help", {}, help),
          extra,
        );
      };
      // One chip per dashboard to copy; picking one picks the copy too
      const chips = el(
        "div.chips",
        {},
        all.map((name) =>
          el(
            "button.chip",
            {
              type: "button",
              "aria-pressed": String(name === copyOf),
              onclick: (e) => {
                copyOf = from = name;
                radios[0].checked = true;
                chips.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c === e.target)));
              },
            },
            name,
          ),
        ),
      );
      step(
        1,
        1,
        [
          el(
            "div.choice-cards",
            {},
            choice(current, "content-copy", T().fromCopy, T().fromCopyHelp, chips),
            choice(null, "creation", T().fromEmpty, T().fromEmptyHelp),
          ),
        ],
        [
          el("button.btn", { type: "button", onclick: () => first(-1) }, W().back),
          el(
            "button.btn.primary",
            {
              type: "button",
              onclick: async () => {
                const res = await send("POST", "api/dashboards", { name: input.value.trim(), from });
                res.ok ? (location.href = res.url) : (error.textContent = res.error || T().failed);
              },
            },
            T().create,
          ),
        ],
      );
    }
    first();
  }

  // The dashboard's name in the header: a menu to switch to another one, or make a new one
  panel.dashboardMenu = () => {
    const menu = el("div.dash-menu", { hidden: true, role: "menu" });
    const button = el(
      "button.dash-switch",
      { type: "button", "aria-haspopup": "menu", onclick: () => toggle() },
      current,
      mdi("chevron-down"),
    );
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !menu.contains(e.target) && !button.contains(e.target))
        toggle(false);
    };
    async function toggle(show = menu.hidden) {
      menu.hidden = !show;
      removeEventListener("click", close, true);
      removeEventListener("keydown", close);
      if (!show) return;
      addEventListener("click", close, true);
      addEventListener("keydown", close);
      const all = await loadNames();
      menu.replaceChildren(
        ...all.map((name) =>
          el("a", { href: `/settings/${name}/`, role: "menuitem" }, name, name === current && mdi("check")),
        ),
        el("hr"),
        el(
          "button",
          {
            type: "button",
            role: "menuitem",
            onclick: () => {
              toggle(false);
              newDashboard(all);
            },
          },
          mdi("plus"),
          T().copy,
        ),
      );
    }
    return el("span", {}, button, menu);
  };

  panel.PAGES.push({ id: "dashboards", icon: "view-dashboard-variant", label: () => T().title, render });
})();
