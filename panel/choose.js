// The page at / and /settings/ when it can't just open one dashboard (server.py choose()): with
// several, their cards; with none, the setup screen that makes the first one and opens its onboarding.
(() => {
  const T = i18n.panel.choose; // the chooser; the setup screen follows the language picked on it
  const box = document.getElementById("choose");
  const toPanel = location.pathname.startsWith("/settings");
  document.documentElement.lang = LANG;
  const ONBOARDING_STEPS = 6; // these two and panel/onboarding.js's full page from "connection" on

  // Language, then name: the first two steps of the onboarding, in its frame (panel.css .modal.wizard.page)
  // so the page it goes on to (?setup=connection) looks and sizes the same
  function setup() {
    const locales = Object.assign({}, ...Object.values(LANGS).map((l) => l.locales));
    let locale =
      Object.keys(locales).find((l) => l === navigator.language) ||
      Object.keys(locales).find((l) => langOf(l) === langOf(navigator.language)) ||
      "en-US";
    let step = 0;
    let name = "zuhause";
    box.className = "setup-screen";
    const frame = document.createElement("div");
    frame.className = "modal wizard page setup-frame";
    box.replaceChildren(frame);

    const h = (tag, className, text) =>
      Object.assign(document.createElement(tag), { className, textContent: text ?? "" });
    function draw(dir = 0) {
      const t = i18nFor(langOf(locale)).panel;
      document.documentElement.lang = langOf(locale);
      document.title = t.choose.setupTitle;
      const dots = h("div", "wizard-dots");
      for (let i = 0; i < ONBOARDING_STEPS; i++) dots.append(h("span", i < step ? "done" : i === step ? "now" : ""));
      const body = h("div", "wizard-body");
      const buttons = h("div", "modal-buttons");
      const next = h("button", "btn primary", step ? t.onboarding.setUp : t.onboarding.next);
      next.type = "button";
      if (step === 0) {
        const list = h("div", "lang-list");
        for (const [code, label] of Object.entries(locales)) {
          const option = h("button", `lang-option${code === locale ? " active" : ""}`, label);
          option.type = "button";
          option.onclick = () => {
            locale = code;
            draw();
          };
          list.append(option);
        }
        list.append(addLanguage(t.choose));
        body.append(list);
        next.onclick = () => ((step = 1), draw(1));
      } else {
        const field = h("label", "wizard-field");
        const input = Object.assign(h("input", "input"), {
          maxLength: 32,
          autocomplete: "off",
          spellcheck: false,
          value: name,
        });
        input.oninput = () => (name = input.value.trim());
        input.addEventListener("keydown", (e) => e.key === "Enter" && create()); // onkeydown's false would cancel typing
        field.append(h("span", "wizard-label", t.dashboards.name), input, h("span", "help", t.dashboards.nameHelp));
        const error = h("p", "help wizard-result error");
        error.role = "alert";
        body.append(field, error);
        const back = h("button", "btn", t.onboarding.back);
        back.type = "button";
        back.onclick = () => ((step = 0), draw(-1));
        buttons.append(back);
        const create = async () => {
          next.disabled = true;
          const send = (url, value) =>
            fetch(url, {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
              body: JSON.stringify(value),
            }).catch(() => null);
          const res = await send("/api/dashboards", { name });
          const answer = await res?.json().catch(() => ({}));
          if (!res?.ok) {
            next.disabled = false;
            return (error.textContent = answer?.error === "name taken" ? t.dashboards.taken : t.dashboards.nameHelp);
          }
          await send(`${answer.url}api/settings`, { LOCALE: locale }); // the language picked here
          location.href = `${answer.url}?setup=connection`; // the onboarding goes on full page
        };
        next.onclick = create;
        setTimeout(() => input.select());
      }
      buttons.append(next);
      const content = h("div", `wizard-step${dir > 0 ? " from-right" : dir < 0 ? " from-left" : ""}`);
      const logo = Object.assign(h("img", "setup-logo"), { src: "/assets/logo.svg", alt: "" });
      content.append(
        logo,
        h("h3", "", step ? t.choose.nameTitle : t.choose.setupTitle),
        h("p", "help", step ? t.choose.setupIntro : t.choose.languageIntro),
        body,
      );
      frame.replaceChildren(dots, content, buttons);
    }
    draw();
  }

  // The last language card: asks for another one on GitHub
  function addLanguage(texts) {
    const link = Object.assign(document.createElement("a"), {
      className: "lang-option lang-add",
      target: "_blank",
      rel: "noopener",
    });
    link.innerHTML = '<i class="mdi mdi-plus"></i>';
    link.append(texts.addLanguage);
    languageRequestUrl(texts).then(
      (url) => (link.href = url),
      () => link.remove(),
    );
    return link;
  }

  function chooser(names) {
    document.title = T.title;
    box.className = "chooser";
    const title = document.createElement("h1");
    title.textContent = T.title;
    box.append(
      title,
      dashboardCards(names, {
        open: (name) => (toPanel ? `/settings/${name}/` : `/${name}/`),
        settings: !toPanel,
        texts: i18n.panel.dashboards,
      }),
    );
  }

  fetch("/api/dashboards", { cache: "no-store" })
    .then((res) => res.json())
    .then(({ names }) => (names.length ? chooser(names) : setup()));
})();
