// The page at / and /settings/ when it can't just open one dashboard (server.py choose()): with
// several, their cards; with none, the setup screen that makes the first one and opens its onboarding.
(() => {
  const T = i18n.panel.choose;
  const box = document.getElementById("choose");
  const toPanel = location.pathname.startsWith("/settings");
  document.documentElement.lang = LANG;
  const ONBOARDING_STEPS = 5; // panel/onboarding.js STEPS, which go on after this name (step 1)

  function setup() {
    document.title = T.setupTitle;
    box.className = "setup-screen";
    box.innerHTML = `
      <div class="setup-card">
        <div class="wizard-dots"><span class="now"></span>${"<span></span>".repeat(ONBOARDING_STEPS)}</div>
        <i class="mdi mdi-pine-tree setup-icon"></i>
        <h1></h1>
        <p class="help intro"></p>
        <label class="wizard-field"><span class="wizard-label"></span>
          <input class="input" maxlength="32" autocomplete="off" spellcheck="false" value="zuhause" />
          <span class="help name-help"></span></label>
        <p class="help wizard-result error" role="alert"></p>
        <button class="btn primary big" type="button"><i class="mdi mdi-arrow-right"></i><span></span></button>
      </div>`;
    const [title, intro, label, input, nameHelp, error, button] = [
      "h1",
      ".intro",
      ".wizard-label",
      "input",
      ".name-help",
      ".error",
      "button",
    ].map((s) => box.querySelector(s));
    title.textContent = T.setupTitle;
    intro.textContent = T.setupIntro;
    label.textContent = i18n.panel.dashboards.name;
    nameHelp.textContent = i18n.panel.dashboards.nameHelp;
    button.querySelector("span").textContent = i18n.panel.onboarding.setUp;
    const create = async () => {
      button.disabled = true;
      const res = await fetch("/api/dashboards", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
        body: JSON.stringify({ name: input.value.trim() }),
      }).catch(() => null);
      const body = await res?.json().catch(() => ({}));
      if (res?.ok) return (location.href = `${body.url}?setup=language`); // the onboarding goes on full page
      button.disabled = false;
      error.textContent = body?.error === "name taken" ? i18n.panel.dashboards.taken : i18n.panel.dashboards.nameHelp;
    };
    button.onclick = create;
    input.addEventListener("keydown", (e) => e.key === "Enter" && create()); // onkeydown's false would cancel typing
    input.select();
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
