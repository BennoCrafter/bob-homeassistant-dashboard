// Dashboard cards, each with a live mini preview: on the chooser (choose.html) and the panel's
// Dashboards page. `open(name)` is where a card leads; `settings` adds a cog to the dashboard's panel.
function dashboardCards(names, { open, current, settings, texts }) {
  const make = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className, ...props });
  const grid = make("div", "dash-cards");
  for (const name of names) {
    const frame = make("iframe", "live-frame", { src: `/${name}/?preview=1`, tabIndex: -1, title: name });
    const stage = make("div", "live-stage");
    stage.append(frame);
    // The frame is a 1280×800 screen scaled to the card's width, as panel/livepreview.js does
    new ResizeObserver(() => stage.style.setProperty("--scale", stage.clientWidth / 1280)).observe(stage);
    const label = make("span", "dash-card-name", { textContent: name });
    if (name === current) label.append(make("span", "badge", { textContent: texts.current }));
    const main = make("a", "dash-card-main", { href: open(name) });
    main.append(stage, label);
    const card = make("div", `dash-card${name === current ? " current" : ""}`);
    card.append(main);
    if (settings && name !== current) {
      const cog = make("a", "icon-btn dash-card-cog", { href: `/settings/${name}/`, title: texts.settings });
      cog.append(make("i", "mdi mdi-cog"));
      card.append(cog);
    }
    grid.append(card);
  }
  return grid;
}
