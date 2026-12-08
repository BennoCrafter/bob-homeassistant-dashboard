// The panel's About page: version (package.json), whether GitHub has a newer release, the changelog
// (CHANGELOG.md, written by tools/release.mjs), feedback as a GitHub issue and debug info to copy.
(() => {
  const { el, mdi } = panel;
  const T = () => panel.texts().about;
  // Fetched once: the page and its re-renders all need them
  let meta;
  const loadMeta = () => (meta ||= fetch("/package.json", { cache: "no-store" }).then((res) => res.json()));
  const repoOf = (pkg) => pkg.repository.url.replace(/^git\+/, "").replace(/\.git$/, "");
  const newer = (a, b) => {
    const [x, y] = [a, b].map((v) => v.replace(/^v/, "").split(".").map(Number));
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  };

  // Without the token and panel password: meant to be pasted into a public issue
  function debugInfo(version) {
    const { TOKEN, PANEL_PASSWORD, ...settings } = panel.saved();
    return JSON.stringify(
      {
        version,
        page: location.pathname,
        browser: navigator.userAgent,
        screen: `${screen.width}×${screen.height} @${devicePixelRatio}`,
        window: `${innerWidth}×${innerHeight}`,
        language: navigator.language,
        homeAssistant: TOKEN ? "token set" : "no token",
        settings,
      },
      null,
      2,
    );
  }

  // The few lines of Markdown the release script writes: "## v1.2.0 (date)" and "- change"
  function changelog(text) {
    const box = el("div.changelog");
    let list;
    for (const line of text.split("\n").slice(0, 120)) {
      if (line.startsWith("## ")) box.append(el("h3", {}, line.slice(3)), (list = el("ul")));
      else if (line.startsWith("- ") && list) list.append(el("li", {}, line.slice(2)));
    }
    return box;
  }

  function render() {
    const page = el("section.page", {}, el("h2", {}, T().title));
    const update = el("p.help");
    const log = el("div", {}, el("p.help", {}, T().loading));
    loadMeta().then((pkg) => {
      const version = `v${pkg.version}`;
      const repo = repoOf(pkg);
      const debug = el("textarea.input.debug-info", { readOnly: true, rows: 8, value: debugInfo(version) });
      const copied = el("span.help");
      const issue = `${repo}/issues/new?body=${encodeURIComponent(
        `\n\n---\n${version} · ${navigator.userAgent} · ${innerWidth}×${innerHeight}`,
      )}`;
      const row = (label, help, control) =>
        el(
          "div.row",
          {},
          el("div.row-text", {}, el("label", {}, label), help && el("p.help", {}, help)),
          el("div.row-control", {}, control),
        );
      page.append(
        row(T().version, update, el("strong.about-version", {}, version)),
        row(
          T().feedback,
          T().feedbackHelp,
          el(
            "a.btn",
            { href: issue, target: "_blank", rel: "noopener" },
            mdi("message-alert-outline"),
            T().feedbackButton,
          ),
        ),
        row(
          T().debug,
          T().debugHelp,
          el(
            "button.btn",
            {
              type: "button",
              // navigator.clipboard needs https; the panel usually runs on plain http in the LAN
              onclick: () => {
                debug.select();
                if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(debug.value);
                else document.execCommand("copy");
                copied.textContent = T().copied;
              },
            },
            mdi("content-copy"),
            T().debugButton,
          ),
        ),
        debug,
        copied,
        el("h2.about-changelog", {}, T().changelog),
        log,
      );
      update.textContent = T().checking;
      fetch(`${repo.replace("github.com", "api.github.com/repos")}/releases/latest`)
        // 404: no release yet, so none newer
        .then((res) => (res.status === 404 ? { tag_name: "v0.0.0" } : res.ok ? res.json() : Promise.reject()))
        .then((release) => {
          if (!newer(release.tag_name, version)) return (update.textContent = T().upToDate);
          update.replaceChildren(
            T().updateAvailable(release.tag_name),
            " ",
            el("a", { href: release.html_url, target: "_blank", rel: "noopener" }, T().whatsNew),
          );
        })
        .catch(() => (update.textContent = T().checkFailed));
    });
    fetch("/CHANGELOG.md", { cache: "no-store" })
      .then((res) => (res.ok ? res.text() : Promise.reject()))
      .then((text) => log.replaceChildren(changelog(text)))
      .catch(() => log.replaceChildren(el("p.help", {}, T().noChangelog)));
    return page;
  }

  panel.PAGES.push({ id: "about", icon: "information-outline", label: () => T().title, render });
})();
