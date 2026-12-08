// Settings panel: a form built from settings.SECTIONS, saved to server.py (data/settings.json).
// Only values that differ from the defaults are saved, so a changed default reaches the rest.
const panel = (() => {
  const items = settings.SECTIONS.flatMap((s) => s.items);
  const defaults = Object.fromEntries(items.map((i) => [i.key, i.default]));
  let saved = {};
  let values = {};
  let lang;
  let T; // i18n.panel in the panel's language

  /* ---------- Helpers ---------- */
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
    node.append(...children.flat().filter((c) => c != null && c !== false && c !== ""));
    return node;
  }
  const mdi = (name) =>
    el(`i.mdi.mdi-${(ICONS[name] || String(name).replace(/^mdi:/, "")).replace(/[^a-z0-9-]/g, "")}`);
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const text = (key) => T.settings[key] || {};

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

    regex: (item, value, onChange) => CONTROLS.text(item, value, onChange),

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
          min: item.min ?? 0,
          max: item.max ?? 1,
          step: item.step ?? 0.01,
          value, // after min and step, or it snaps to the default step's grid (1 -> 1.5 with min 0.5)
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

    // A styled list instead of the browser's <select>; option values may be booleans
    select: (item, value, onChange) => {
      const labels = item.labels || text(item.textKey || item.key).options || {};
      const labelOf = (option) => labels[String(option)] ?? String(option);
      let current = item.options.find((option) => same(option, value)) ?? item.options[0];
      const label = el("span", {}, labelOf(current));
      // mousedown keeps the focus inside: Safari doesn't focus clicked buttons, so focusout would close it first
      const list = el("div.dropdown-list", { role: "listbox", hidden: true, onmousedown: (e) => e.preventDefault() });
      const box = el(
        "div.dropdown",
        {},
        el(
          "button.input.dropdown-button",
          {
            type: "button",
            "aria-haspopup": "listbox",
            onmousedown: (e) => !list.hidden && e.preventDefault(), // an open list closes on the click, not on focusout
            onclick: () => (list.hidden ? open() : close()),
          },
          label,
          mdi("chevron-down"),
        ),
        list,
      );
      const choices = () => [...list.children];
      function open() {
        list.replaceChildren(
          ...item.options.map((option) =>
            el(
              "button.dropdown-option",
              {
                type: "button",
                role: "option",
                "aria-selected": same(option, current),
                onclick: () => {
                  current = option;
                  label.textContent = labelOf(option);
                  close();
                  onChange(option);
                  box.dispatchEvent(new Event("change", { bubbles: true }));
                },
              },
              labelOf(option),
              same(option, current) && mdi("check"),
            ),
          ),
        );
        list.hidden = false;
        box.classList.add("open");
        (choices().find((c) => c.getAttribute("aria-selected") === "true") || choices()[0])?.focus();
      }
      function close() {
        list.hidden = true;
        box.classList.remove("open");
      }
      box.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !list.hidden) {
          e.stopPropagation();
          close();
          box.firstChild.focus();
        }
        if (list.hidden || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const i = choices().indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
        choices()[Math.max(0, Math.min(choices().length - 1, i))].focus();
      });
      box.addEventListener("focusout", (e) => !box.contains(e.relatedTarget) && close());
      return box;
    },

    // The locales the lang/*.js files list; switches the panel's language right away
    locale: (item, value, onChange) => {
      const labels = Object.assign({}, ...Object.values(LANGS).map((l) => l.locales));
      const options = Object.keys(labels);
      // An unlisted value (e.g. "de" from before the list) shows as its language's first locale
      const shown = options.includes(value) ? value : options.find((o) => langOf(o) === langOf(value));
      return CONTROLS.select({ ...item, options, labels }, shown, (v) => {
        onChange(v);
        setLang(langOf(v));
      });
    },

    color: (item, value, onChange) =>
      el("input.color", { type: "color", value: value || "#000000", oninput: (e) => onChange(e.target.value) }),

    list: (item, value, onChange) => {
      const box = el("div.list");
      const rows = clone(value) || [];
      const update = () => {
        onChange(clone(rows));
        draw();
      };
      const move = (from, to) => {
        rows.splice(to, 0, rows.splice(from, 1)[0]);
        update();
      };
      const tool = (icon, title, onclick, disabled = false) =>
        el("button.icon-btn", { type: "button", title, disabled, onclick }, mdi(icon));
      let fresh = -1; // index of the row just added, which slides in
      async function remove(i, rowEl) {
        const row = rows[i];
        if (
          !(await modal(T.confirmRemove(row.name || row.label || row.entity || ""), { ok: T.remove, cancel: T.cancel }))
        )
          return;
        await leave(rowEl);
        rows.splice(i, 1);
        update();
        box.dispatchEvent(new Event("change", { bubbles: true })); // after the modal: the click's own check came too early
      }
      function draw() {
        box.replaceChildren(
          ...rows.map((row, i) =>
            el(
              "div.list-row",
              { className: `list-row${i === fresh ? " enter" : ""}` },
              el(
                "div.list-fields",
                {},
                item.fields.map((f) => {
                  const textKey = `${item.key}.${f.key}`;
                  // A toggle sits at the row's end; a `wide` field (a link) gets the room
                  const kind = typeOf(f) === "toggle" ? " field-toggle" : f.wide ? " wide" : "";
                  return el(
                    "label.field",
                    { className: `field${kind}` },
                    el("span.field-label", {}, text(textKey).label || f.key),
                    control({ ...f, textKey }, row[f.key], (v) => {
                      row[f.key] = v;
                      onChange(clone(rows));
                    }),
                  );
                }),
              ),
              el(
                "div.list-tools",
                {},
                tool("up", T.up, () => move(i, i - 1), i === 0),
                tool("down", T.down, () => move(i, i + 1), i === rows.length - 1),
                tool("delete", T.remove, (e) => remove(i, e.target.closest(".list-row"))),
              ),
            ),
          ),
          el(
            "button.btn.add",
            {
              type: "button",
              onclick: () => {
                rows.push(Object.fromEntries(item.fields.map((f) => [f.key, clone(f.default)])));
                fresh = rows.length - 1;
                update();
                fresh = -1;
              },
            },
            mdi("plus"),
            T.add,
          ),
        );
      }
      draw();
      return box;
    },
  };

  // Plays the .leaving collapse on `node`; resolves when it's done (at once with reduced motion)
  function leave(node) {
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
    node.style.height = `${node.offsetHeight}px`;
    node.offsetHeight; // reflow, so the height transitions from this px value instead of jumping
    node.classList.add("leaving");
    return new Promise((resolve) => setTimeout(resolve, 220));
  }

  const control = (item, value, onChange) => (CONTROLS[typeOf(item)] || CONTROLS.text)(item, value, onChange);

  /* ---------- Pages ---------- */
  // The panel is at /settings/<name>/, that dashboard's page at /<name>/
  const DASHBOARD = location.pathname.split("/")[2];
  const dashboardUrl = (query = "") => new URL(`/${DASHBOARD}/${query}`, location.href).href;

  // { id, label: () => text, render: () => element }, listed after the settings sections; with `top`
  // before them, and `hidden()` true leaves it out of the sidebar (a link to it still works)
  const PAGES = [];
  // A block after a section's settings: { demo: () => element }
  const SECTION_EXTRAS = {};
  // The sidebar in three areas under small headings; a page not listed goes last
  const AREAS = [
    ["setup", ["connection", "general"]],
    ["dashboard", ["start", "nav", "sensors", "actions", "weather", "alarm", "winter"]],
    ["system", ["dashboards", "demo", "about"]],
  ];
  const ORDER = AREAS.flatMap(([area, ids]) => ids.map((id) => [id, area]));
  const rank = (p) => (ORDER.findIndex(([id]) => id === p.id) + ORDER.length + 1) % (ORDER.length + 1);
  const areaOf = (p) => ORDER.find(([id]) => id === p.id)?.[1];
  const allPages = () => [...PAGES, ...sectionPages()].sort((a, b) => rank(a) - rank(b));

  let checks = []; // [item, warning element] for the settings on screen with a check()

  function updateWarnings() {
    for (const [item, warning] of checks) {
      const key = item.check(values, ha.states);
      warning.hidden = !key;
      warning.textContent = key ? T.warnings[key] : "";
      warning.classList.toggle("info", !!key?.startsWith("info."));
    }
  }

  function renderSettings(section, shown = section.items, title = T.sections[section.id]) {
    checks.push(...shown.filter((item) => item.check).map((item) => [item, el("p.warn", { hidden: true })]));
    const warningOf = (item) => checks.find(([checked]) => checked === item)?.[1];
    return el(
      "section.page",
      {},
      el("h2", {}, title),
      shown.map((item) =>
        el(
          "div.row",
          { className: `row row-${typeOf(item)}`, "data-key": item.key },
          el(
            "div.row-text",
            {},
            el("label", {}, text(item.key).label || item.key),
            text(item.key).help && el("p.help", {}, text(item.key).help),
            warningOf(item),
          ),
          el(
            "div.row-control",
            {},
            control(item, values[item.key], (v) => {
              values[item.key] = v;
              if (!item.also) return;
              // It changes other settings too (shown by the render), or refuses with a reason
              const refused = item.also(values, v);
              if (refused) {
                values[item.key] = !v;
                modal(T.refused[refused]);
              }
              render();
            }),
          ),
        ),
      ),
    );
  }

  // Every setting whose label, help or key contains the query, grouped by section
  function renderSearch(query) {
    const q = query.toLowerCase();
    const matches = (item) =>
      [item.key, text(item.key).label, text(item.key).help].some((s) => s?.toLowerCase().includes(q));
    const found = settings.SECTIONS.map((s) => [s, s.items.filter(matches)]).filter(([, shown]) => shown.length);
    if (!found.length) return el("section.page", {}, el("p.help", {}, T.noResults(query)));
    return el("div.results", {}, ...found.map(([s, shown]) => renderSettings(s, shown)));
  }

  const SECTION_ICONS = {
    connection: "home-assistant",
    general: "tune-variant",
    start: "view-dashboard-edit",
    sensors: "door",
    weather: "weather-partly-cloudy",
    nav: "gesture-tap-button",
    actions: "toggle-switch-outline",
    alarm: "alarm",
    winter: "pine-tree",
    demo: "flask-outline",
  };

  // A live preview beside a group's block (panel/livepreview.js). It shows the group's values as
  // they're edited, and an option card's while it's hovered, in the setting's meta.previewView with
  // its meta.previewLink sample data (e.g. demo sensors with one open).
  function withPreview(block, items) {
    let hover = null; // { key, option } from the cards control
    let shown = items.find((i) => i.previewView);
    const preview = panel.livePreview({
      view: shown.previewView,
      extra: shown.previewLink,
      config: () => Object.fromEntries(items.map((i) => [i.key, hover?.key === i.key ? hover.option : values[i.key]])),
    });
    const show = (item) => {
      if (item?.previewView && item.previewLink !== shown.previewLink) {
        shown = item;
        return preview.load(item.previewLink, item.previewView); // sends once loaded
      }
      if (item?.previewView) shown = item;
      preview.send(shown.previewView);
    };
    const itemOf = (key) => items.find((i) => i.key === key);
    block.addEventListener("preview-hover", (e) => {
      hover = e.detail;
      show(itemOf(e.detail?.key));
    });
    for (const type of ["input", "change", "click"])
      block.addEventListener(type, (e) => setTimeout(() => show(itemOf(e.target.closest("[data-key]")?.dataset.key))));
    return el("div.with-preview", {}, block, el("div.with-preview-stage", {}, preview.el));
  }

  // One page per section; a section's groups are blocks on it, and sidebar links under it jump to them
  const sectionPages = () =>
    settings.SECTIONS.map((s) => {
      const subs = s.groups?.map((g) => ({ id: `${s.id}-${g.id}`, label: () => T.groups[`${s.id}.${g.id}`] || g.id }));
      return {
        id: s.id,
        icon: SECTION_ICONS[s.id],
        label: () => T.sections[s.id],
        subs,
        render: () =>
          s.groups
            ? el(
                "div.results",
                {},
                s.groups.map((g, i) => {
                  const block = renderSettings(s, g.items, subs[i].label());
                  return el(
                    "div",
                    { id: subs[i].id, className: "group-anchor" },
                    g.preview ? withPreview(block, g.items) : block,
                  );
                }),
              )
            : SECTION_EXTRAS[s.id]
              ? el("div.results", {}, renderSettings(s), SECTION_EXTRAS[s.id]())
              : renderSettings(s),
      };
    });

  // The page a hash shows ("sensors" or one of its groups, "sensors-look"); null while searching
  function pageFor(hash) {
    const pages = allPages();
    return (
      pages.find((p) => p.id === hash || p.subs?.some((sub) => sub.id === hash)) || pages.find((p) => !p.hidden?.())
    );
  }
  let shownPage = null;

  // Highlights the sidebar link of the group being read: the last one whose top passed under the
  // header, or the last one of all at the bottom of the page
  function watchGroups() {
    const groups = [...document.querySelectorAll(".group-anchor")];
    if (!groups.length) return;
    const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const current = atBottom
      ? groups.at(-1)
      : groups.filter((g) => g.getBoundingClientRect().top <= 140).at(-1) || groups[0];
    document
      .querySelectorAll(".side a.sub")
      .forEach((a) => a.classList.toggle("current", a.getAttribute("href") === `#${current.id}`));
  }

  function scrollToHash() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target?.classList.contains("group-anchor")) return scrollTo({ top: 0, behavior: "smooth" });
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    target.classList.remove("flash");
    target.offsetWidth; // restart the animation on a second click
    target.classList.add("flash");
  }

  function render() {
    const pages = allPages().filter((p) => !p.hidden?.());
    const search = document.getElementById("search");
    const query = search.value.trim();
    const current = query ? null : pageFor(location.hash.slice(1));
    // Another page slides in from where its sidebar link is: below the last one, or above it
    const from = pages.findIndex((p) => p.id === shownPage),
      to = pages.findIndex((p) => p.id === current?.id);
    const slide = current && shownPage && current.id !== shownPage ? (to > from ? "from-below" : "from-above") : "";
    shownPage = current?.id;
    checks = [];
    document.documentElement.lang = lang;
    document
      .getElementById("title")
      .replaceChildren(`${T.title} · `, panel.dashboardMenu ? panel.dashboardMenu() : DASHBOARD);
    document.getElementById("openDashboard").textContent = T.openDashboard;
    document.getElementById("openDashboard").href = dashboardUrl();
    document.getElementById("save").textContent = T.save;
    document.getElementById("discard").textContent = T.discard;
    document.getElementById("unsavedText").textContent = T.unsaved;
    document.getElementById("side").replaceChildren(
      ...pages.flatMap((p, i) => {
        const heading = areaOf(p) !== areaOf(pages[i - 1] || {}) && areaOf(p);
        return heading ? [el("h4.side-heading", {}, T.areas[heading]), sideLink(p)] : [sideLink(p)];
      }),
    );
    function sideLink(p) {
      const active = p.id === current?.id;
      const link = el("a", { href: `#${p.id}`, className: active ? "active" : "" }, p.icon && mdi(p.icon), p.label());
      if (!p.subs) return link;
      return el(
        "div.side-group",
        {},
        link,
        active && p.subs.map((sub) => el("a.sub", { href: `#${sub.id}` }, sub.label())),
      );
    }
    // In the narrow top bar's scrolling row, bring the current tab into view
    const side = document.getElementById("side");
    const tab = side.querySelector("a.active");
    if (tab && side.scrollWidth > side.clientWidth)
      side.scrollLeft +=
        tab.getBoundingClientRect().left - side.getBoundingClientRect().left - (side.clientWidth - tab.offsetWidth) / 2;
    search.placeholder = T.search;
    const form = document.getElementById("form");
    form.replaceChildren(current ? current.render() : renderSearch(query));
    if (slide) {
      form.classList.remove("from-below", "from-above");
      form.offsetWidth; // restart the animation
      form.classList.add(slide);
    }
    updateWarnings();
    watchGroups();
    dispatchEvent(new Event("panel-render")); // e.g. the First steps banner
  }

  function setLang(code) {
    lang = code;
    T = i18nFor(code).panel;
    render();
  }

  /* ---------- Modal ---------- */
  // modal(text) shows a message; with `cancel` it asks, resolving true on OK. Esc or a click beside it cancels.
  function modal(message, { ok = T.ok, cancel } = {}) {
    return new Promise((resolve) => {
      const dialog = el(
        "dialog.modal",
        {},
        el("p", {}, message),
        el(
          "div.modal-buttons",
          {},
          cancel && el("button.btn", { type: "button", onclick: () => dialog.close("") }, cancel),
          el("button.btn.primary", { type: "button", onclick: () => dialog.close("ok") }, ok),
        ),
      );
      dialog.addEventListener("click", (e) => e.target === dialog && dialog.close(""));
      dialog.addEventListener("close", () => {
        dialog.remove();
        resolve(dialog.returnValue === "ok");
      });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  // One step of a wizard modal (the onboarding, a new or renamed dashboard) in a fixed-size frame, so
  // its buttons stay put; `dir` 1 slides the step in from the right (on), -1 from the left (back)
  // `lead`: shown above the title (the welcome steps' logo)
  function wizardStep(dialog, { index = 0, count = 1, lead, title, intro, body, buttons, dir = 0 }) {
    const dots = Array.from({ length: count }, (_, i) =>
      el("span", { className: i < index ? "done" : i === index ? "now" : "" }),
    );
    dialog.replaceChildren(
      count > 1 && el("div.wizard-dots", {}, dots),
      el(
        "div.wizard-step",
        { className: `wizard-step${dir > 0 ? " from-right" : dir < 0 ? " from-left" : ""}` },
        lead,
        el("h3", {}, title),
        intro && el("p.help", {}, intro),
        el("div.wizard-body", {}, body),
      ),
      el("div.modal-buttons", {}, buttons),
    );
  }

  /* ---------- Saving ---------- */
  // The keys whose value differs from the default
  const changes = () =>
    Object.fromEntries(items.filter((i) => !same(values[i.key], defaults[i.key])).map((i) => [i.key, values[i.key]]));
  // Key by key: settings.json may list them in another order than the panel does
  const dirty = () => {
    const now = changes();
    return [...new Set([...Object.keys(now), ...Object.keys(saved)])].some((key) => !same(now[key], saved[key]));
  };

  // The bottom bar with Discard / Save shows while something isn't saved
  function updateSave() {
    const isDirty = dirty();
    document.getElementById("unsaved").classList.toggle("show", isDirty);
    document.getElementById("unsaved").inert = !isDirty;
    if (isDirty && document.getElementById("status").classList.contains("ok")) setStatus("", "");
  }

  function discard() {
    values = { ...clone(defaults), ...clone(saved) };
    if (langOf(values.LOCALE) !== lang) setLang(langOf(values.LOCALE));
    else render();
    updateSave();
  }

  function setStatus(state, message) {
    const status = document.getElementById("status");
    status.className = `status ${state}`;
    status.textContent = message;
  }

  let saving = Promise.resolve(); // one save at a time, in order
  function save() {
    saving = saving.then(async () => {
      if (!dirty()) return;
      const body = changes();
      setStatus("busy", T.saving);
      const res = await fetch("api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
        body: JSON.stringify(body),
      }).catch(() => null);
      if (!res?.ok) return setStatus("error", T.notSaved(res ? res.status : T.noConnection));
      saved = body;
      setStatus("ok", T.saved);
      updateSave();
    });
  }

  /* ---------- Start ---------- */
  async function start() {
    lang = LANG; // CONFIG.LOCALE, which already has the saved settings
    T = i18nFor(lang).panel;
    const res = await fetch("api/settings", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      document.getElementById("title").textContent = T.title;
      document
        .getElementById("form")
        .replaceChildren(el("section.page", {}, el("h2", {}, T.needsServer), el("p.help", {}, T.needsServerHelp)));
      return;
    }
    saved = await res.json();
    values = { ...clone(defaults), ...clone(saved) };
    render();
    addEventListener("hashchange", () => {
      const search = document.getElementById("search");
      // A group of the page on screen: just scroll there
      if (!search.value && pageFor(location.hash.slice(1)).id === shownPage) return scrollToHash();
      search.value = ""; // picking a section leaves the search
      render();
      scrollToHash();
    });
    const search = document.getElementById("search");
    search.addEventListener("input", render);
    // The section already in the hash doesn't fire hashchange
    document.getElementById("side").addEventListener("click", () => {
      if (!search.value) return;
      search.value = "";
      render();
    });
    search.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      search.value = "";
      render();
    });
    // Narrow screens: the section tabs take the title's place in the sticky top bar, so they stay in view
    const narrow = matchMedia("(max-width: 760px)");
    const placeTabs = () => {
      const side = document.getElementById("side");
      if (narrow.matches) document.getElementById("title").after(side);
      else document.querySelector(".side-wrap").append(side);
    };
    narrow.addEventListener("change", placeTabs);
    placeTabs();
    // Saved only by the Save button or Cmd/Ctrl+S; any edit (typing, a choice, a list button) enables it
    const form = document.getElementById("form");
    form.addEventListener("input", () => {
      updateWarnings();
      updateSave();
    });
    form.addEventListener("change", updateSave);
    form.addEventListener("click", (e) => e.target.closest("button") && setTimeout(updateSave));
    document.getElementById("save").addEventListener("click", save);
    document.getElementById("discard").addEventListener("click", discard);
    updateSave();
    // Cmd/Ctrl+S saves, Cmd/Ctrl+F searches the settings
    addEventListener("keydown", (e) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s") save();
      else if (key === "f") search.select();
      else return;
      e.preventDefault();
    });
    addEventListener("beforeunload", (e) => dirty() && e.preventDefault());
    scrollToHash(); // a link straight to a group
    const frost = () => document.documentElement.classList.toggle("scrolled", scrollY > 8);
    addEventListener("scroll", frost, { passive: true });
    addEventListener("scroll", watchGroups, { passive: true });
    frost();
    dispatchEvent(new Event("panel-ready")); // e.g. the onboarding opens now
  }

  return {
    CONTROLS,
    PAGES,
    SECTION_EXTRAS,
    el,
    mdi,
    modal,
    wizardStep,
    leave,
    control,
    start,
    updateWarnings,
    texts: () => T,
    saved: () => saved,
    setLang,
    render,
    // The onboarding saves step by step: these values, saved at once
    commit(patch) {
      Object.assign(values, clone(patch));
      render();
      save();
      return saving;
    },
    dashboardUrl,
    values: () => values,
  };
})();
