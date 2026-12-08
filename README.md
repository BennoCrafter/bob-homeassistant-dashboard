# bob-homeassistant-dashboard

Custom full-kiosk dashboard for Home Assistant, shown full-screen on a wall
tablet or Echo Show: a clock/weather home screen, a door/window sensor overview
with 24h history, and a grid of action buttons (lights, switches, scripts) —
swipeable (touch, mouse, trackpad, arrow keys), no build step, no dependencies. A small server (`server/`, Python
standard library) serves it, keeps its settings and runs the alarm clock.

## Setup

1. `docker compose up -d --build`
2. Open `http://<docker-host>:8004/`: name your first dashboard, then an
   assistant walks through the language, the Home Assistant URL (e.g. `http://192.168.1.10:8123`)
   and a long-lived access token (HA profile → Security), with a connection
   test, the door and window sensors and the alarm speaker. A _First steps_
   banner in the panel shows what's still missing. Without a token the dashboard runs in
   **demo mode** with fake data.
3. Show `http://<docker-host>:8004/` on the tablet. It reloads by itself a
   moment after the panel saves.

Everything is set in the panel; it saves to `./data` (`settings.json`, the
alarm and uploaded backgrounds), a mounted folder that survives rebuilds. Set a
password under _Panel_ to protect the panel. After a `git pull`, run
`docker compose up -d --build` again. Anyone who can reach the port can read
the token (the page needs it to talk to Home Assistant), so keep it on your LAN.

Without Docker: `python3 server/server.py` (port 8004, data in `./data`).

Inside Home Assistant, show it with an iframe card, e.g. in a dashboard with the
[kiosk-mode integration](https://github.com/NemesisRE/kiosk-mode):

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
        url: http://<docker-host>:8004/
```

### Alarm clock

Tap the clock on the home screen to set the time, switch it on and pick a
sound. The server keeps the alarm (`data/alarm.json`) and rings it every day at
that time (`TZ` in `compose.yml`, default Europe/Berlin): it plays the sound on
the speaker chosen in the panel under _Alarm_ through Home Assistant's REST API
(needs `HA_URL` and `TOKEN`). Ringing ends with _Stop_, when the speaker stops
by itself, or after 30 minutes; _Snooze_ rings again after the panel's snooze time (9 minutes).
_Probehören_ next to the panel's alarm speaker plays the alarm's sound for 10
seconds (▶ beside each sound plays that one); moving the volume meanwhile
changes it at once. The Christmas speaker has the same.
Under _Alarm → On the dashboard_ the panel sets how the home screen shows the
alarm (a card in the corner, a line under the clock or an icon) and the texts for
it, for snoozing and for the optional sleep time, with placeholders like
`{{time}}`, `{{day}}` and `{{in}}`.

### Several dashboards

One server can run several dashboards, e.g. one per Echo, each with its own
settings, password, alarm and backgrounds. Make one in the panel under
_Dashboards_ (a copy of any dashboard, or empty with the assistant) and open it at
`http://<docker-host>:8004/<name>/`, its panel at `/settings/<name>/`. Each
lives in `./data/dashboards/<name>/`. Plain `/` opens `?dashboard=<name>`, else the
dashboard that browser opened last, else the only one, else a chooser with
live previews; `/settings` likewise for the panels. With none, both lead to
the setup of the first one.

### Links with options

They work on any dashboard URL; the _Demo-Link_ block on the panel's _Demo_ page builds the demo ones:

| Parameter          | Effect                                                         |
| ------------------ | -------------------------------------------------------------- |
| `?view=sensors`    | Start on that view (and go back to it when idle)               |
| `?date=24-12-2026` | Run on that day, e.g. to preview Christmas Eve                 |
| `?demo=1`          | Demo mode (fake data), even with a token                       |
| `?sensors=8`       | With demo: that many fake sensors                              |
| `?open=3`          | With demo: exactly that many open, none changing by themselves |

Demo mode itself (fake sensors, weather, how often one opens) is set up under
_Demo_ in the panel. Its sample sensors and, while no actions are set, sample
action buttons follow the panel's language.

### Christmas music

Holding the snowman plays `WINTER_MUSIC` on `WINTER_MUSIC.PLAYER` (panel:
_Christmas_):

- **A radio stream** works on most speakers: media type `music`, media a
  stream URL (the default is a Christmas station).
- **An Apple Music playlist** needs Music Assistant: install the _Music
  Assistant_ add-on and its integration in Home Assistant, link Apple Music
  under its providers, and add your speaker as a player. Then pick Music
  Assistant's entity for that speaker as the music speaker and paste the
  `music.apple.com` playlist link as media. The dashboard plays through
  `music_assistant.play_media` for such players.
- Without a token or speaker, the page plays a stream link itself (the
  default station plays songs like Last Christmas), and its own Jingle Bells
  music box for other media or when the stream won't play.

The panel warns when the chosen speaker can't play an Apple Music link.

## Development

Plain HTML, CSS and JavaScript: no build step, no runtime dependencies. Edit a
file and reload the page.

### Project layout

```
index.html          page shell + SCRIPTS (the script load order)
settings.html       settings panel page (needs server.py)
server/
  server.py         serves the page, stores the panel's settings and uploads in ./data
  alarm.py          the alarm clock: rings the speaker through HA's REST API, /api/alarm
  tests/            the server's tests
lang/               every UI text, one file per language (en.js is the fallback)
core/
  settings.js       settings.*  every setting, declared once; builds CONFIG
  i18n.js           LANG, i18n  picks the language from LOCALE
  ui.js             ui.*       DOM/HTML helpers, icons, time formatting
  entities.js       entities.* what HA entities mean: sensors, names, action domains
  ha-client.js      ha.*       Home Assistant websocket: states, forecast, history, services
  demo.js           demo.*     fake data without a token (or forced), set up by CONFIG.DEMO
  background.js     background.* draws custom backgrounds (kiosk and panel previews)
  dash.js           dash.*     view registry, navigation, startup
panel/              the settings panel: form builder, pickers, background editor, demo link,
                    dashboards page, alarm preview
views/              one self-contained file per view: home, weather, sensors, actions, alarm, winter
assets/             style.css, icon tables, weather icons, vendored MDI font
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

2. Add its texts to each `lang/*.js` under its name (`plants: { title: "Plants" }`);
   the view reads them as `this.t` / `view.t`.
3. Add `"views/<name>.js"` to `SCRIPTS` in `index.html`.
4. Add a side button for it (panel: _Knöpfe_). Only
   views with a button become pages.
5. Add styles as a new view block in `assets/style.css`.

A view with only an `overlay` and no `view` (like `views/alarm.js`) never gets a
page. It can still react to state and open its overlay itself.

### Adding a setting

Add one `setting(...)` line to a section in `core/settings.js`, and its label
and help text to `panel.settings` in each `lang/*.js`:

```js
setting("NIGHT_DIM", 0.4, { type: "range", min: 0, max: 1 }),
```

```js
NIGHT_DIM: { label: "Dim at night", help: "How dark the screen gets after sunset." },
```

It shows up in the panel with a matching control (the default's type picks
it, or `meta.type`: entity, icon, color, range, list, ...), and its value is
`CONFIG.NIGHT_DIM` everywhere. Then use it where it should make a difference.
A new kind of control is one function in `CONTROLS` (`panel/panel.js`); a new
panel page that isn't settings goes into `panel.PAGES` (see `panel/dashboards.js`), a block after a
section's settings into `panel.SECTION_EXTRAS` (see `panel/link.js`).

### Other extension points

- **Action domains**: `MOMENTARY_DOMAINS` in `core/entities.js` lists the domains
  that fire a service once instead of toggling.
- **Icons**: short aliases in `ICONS` (`assets/icons.js`). Any
  [MDI](https://pictogrammers.com/library/mdi/) name works as well.
- **Live data** (another subscription, a service call): add it to
  `core/ha-client.js` (plus a fake in `core/demo.js`), expose it on `ha`, and
  notify the pages through an event of `ha.on()` (`states`, `forecast`, `status`, `connected`).
- **A UI language**: copy `lang/en.js` to `lang/<code>.js`, translate it, and
  add it to `SCRIPTS` in `index.html` and to `settings.html`. Keys it lacks fall
  back to English. Its `locales` (e.g. `{ "fr-FR": "Français" }`) are what the
  panel offers for `LOCALE`, which picks the language.

### Formatting

```sh
npm run format        # Prettier, pinned and run via npx
npm run format:check
```

Nothing gets installed into the repo, which the server would otherwise serve.

### Testing

`python3 -m unittest discover server/tests` tests the server (saving, password,
uploads, alarm). For the page, run `python3 server/server.py` with an empty `TOKEN` (demo
mode) and open `/` and `/settings`.

### Releasing

```sh
npm run release minor -- --dry-run   # what would go into CHANGELOG.md
npm run release minor                # patch | minor | major | x.y.z
git push origin HEAD vX.Y.Z          # as printed at the end
```

The script bumps `package.json`, adds the commit subjects since the last tag to
`CHANGELOG.md` (edit them before pressing Enter), commits and tags. The pushed tag
runs `.github/workflows/release.yml`: a GitHub release with that section, and the
image `ghcr.io/bennocrafter/bob-homeassistant-dashboard:X.Y.Z` (and `:latest`). The
panel's _About_ page shows the version, the changelog and whether a newer release is out.

## License

MIT, see [LICENSE](LICENSE).
