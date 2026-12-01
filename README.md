# bob-homeassistant-dashboard

Custom full-kiosk dashboard for Home Assistant. A single static page meant to
be dropped into `/config/www` and shown full-screen on a wall tablet or
Echo Show: a clock/weather home screen, a door/window sensor overview with
24h history, and a grid of action buttons (lights, switches, scripts) —
swipeable, no build step, no dependencies.

## Setup

1. Clone this repo into Home Assistant's `/config/www/`.
2. Copy `config.example.js` to `config.js` and fill in:
   - `TOKEN` — a long-lived access token (HA profile → Security). Leave empty
     to run in **demo mode** with fake data, no Home Assistant needed.
   - `WEATHER`, `SENSORS`, `ACTIONS`, `NAV`, `LOCALE`, `ALARM`, `WINTER`, `WINTER_MUSIC` — see comments in
     `config.example.js` for what each does.
   - For the alarm clock (tap the clock), install `homeassistant/alarm.yaml`
     as a package and set your speaker + sound URLs in it.
3. Open `http://<home-assistant>/local/bob-homeassistant-dashboard/index.html`
4. To view it in kiosk mode, install the [kiosk-mode integration](https://github.com/NemesisRE/kiosk-mode) and create a dashboard like this:

```yml
kiosk_mode:
  hide_header: true
  hide_sidebar: true
views:
  - title: Bob homeassistant dashboard
    path: bob-dashboard
    panel: true
    cards:
      - type: iframe
        url: /local/bob-homeassistant-dashboard/index.html
```

### Alternative: own website (Docker)

Instead of `/config/www`, serve it as a separate site with nginx:

1. Copy `config.example.js` to `config.js`, set `HA_URL` to your Home Assistant
   (e.g. `"http://192.168.1.10:8123"`) and `TOKEN`.
2. `docker compose up -d --build`, then open `http://<docker-host>:8004/`.

`config.js` is mounted, not baked in: edit it and reload the page. After a
`git pull`, run `docker compose up -d --build` again.
Anyone who can reach the port can read the token in `config.js`, so keep it on
your LAN.

## Development

Plain HTML, CSS and JavaScript: no build step, no runtime dependencies. Edit a
file and reload the page.

### Project layout

```
index.html          page shell + SCRIPTS (the script load order)
config.example.js   documented settings; copy to config.js (git-ignored)
core/
  i18n.js           LANG + shared UI strings (de/en)
  ui.js             ui.*       DOM/HTML helpers, icons, time formatting
  entities.js       entities.* what HA entities mean: sensors, names, action domains
  ha-client.js      ha.*       Home Assistant websocket: states, forecast, history, services
  demo.js           demo.*     fake data when TOKEN is empty
  dash.js           dash.*     view registry, navigation, startup
views/              one self-contained file per view: home, weather, sensors, actions, alarm, winter
assets/             style.css, icon tables, weather icons, vendored MDI font
homeassistant/      HA packages (alarm.yaml)
```

Every file is a classic script that exposes one namespace (`ui`, `entities`,
`ha`, `demo`, `dash`) and keeps everything else private in an IIFE.
`index.html` loads the files in `SCRIPTS` order, each with a `?v=` cache-buster,
then calls `dash.start()`.

### Adding a view

1. Create `views/<name>.js`:

   ```js
   // Plants view: soil moisture per plant.
   (() => {
     const { byId } = ui;

     const view = dash.addView({
       name: "plants",

       // `view` fills the view's page; `overlay` (optional) is added to <body>.
       template: {
         view: `
           <div class="panel glass">
             <h2 id="plantsTitle"></h2>
             <div class="grid" id="plantsGrid"></div>
           </div>`,
       },

       // Read as this.t / view.t; English fills in missing keys.
       strings: {
         en: { title: "Plants" },
         de: { title: "Pflanzen" },
       },

       init() {
         // Once at startup: static texts, event listeners, timers.
         byId("plantsTitle").textContent = this.t.title;
       },

       render() {
         // On every state change (and every 30s): redraw from ha.states.
         byId("plantsGrid").innerHTML = "...";
       },

       // reset() { ... }        optional, on every view switch
       // onConnected() { ... }  optional, after every (re)connect
     });
   })();
   ```

2. Add `"views/<name>.js"` to `SCRIPTS` in `index.html`.
3. Add a `NAV` entry (`{ icon: "...", view: "<name>", label: "..." }`) to
   `config.example.js`. Only views listed in `NAV` become pages.
4. Add styles as a new view block in `assets/style.css`.

A view with only an `overlay` and no `view` (like `views/alarm.js`) never gets a
page. It can still react to state and open its overlay itself.

### Other extension points

- **Action domains**: `MOMENTARY_DOMAINS` in `core/entities.js` lists the domains
  that fire a service once instead of toggling.
- **Icons**: short aliases in `ICONS` (`assets/icons.js`). Any
  [MDI](https://pictogrammers.com/library/mdi/) name works as well.
- **Live data** (another subscription, a service call): add it to
  `core/ha-client.js` (plus a fake in `core/demo.js`), expose it on `ha`, and
  notify the views through the listeners passed to `ha.start()`.
- **A UI language**: copy the `en` block in `core/i18n.js` and in each view's
  `strings`. Views fall back to English for any key a language lacks.

### Formatting

```sh
npm run format        # Prettier, pinned and run via npx
npm run format:check
```

Nothing gets installed into the repo, which matters because it sits in Home
Assistant's web-served `www` folder.

### Testing

There are no automated tests. Open `index.html` through any static server with
an empty `TOKEN` (demo mode), e.g. `python3 -m http.server`.

## License

MIT, see [LICENSE](LICENSE).
