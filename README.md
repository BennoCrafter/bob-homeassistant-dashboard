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
   - `WEATHER`, `SENSORS`, `ACTIONS`, `NAV`, `LOCALE`, `ALARM` — see comments in
     `config.example.js` for what each does.
   - For the alarm clock (tap the clock), install `homeassistant/alarm.yaml`
     as a package and set your speaker + sound URLs in it.
3. Open `http://<home-assistant>/local/bob-homeassistant-dashboard/index.html`
4. Tso view it in kiosk mode install [kiosk-mode intergration](https://github.com/NemesisRE/kiosk-mode) and create a dashboard like this:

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

### Adding things

- **A new view** (e.g. `alarm`):
  1. Markup: a `<section class="view" data-view="alarm">` in `index.html`.
  2. Code: `views/alarm.js`, added to the script list in `index.html`
     (before `app.js`):
     ```js
     addView({
       name: "alarm",
       init() {
         /* once: texts, event listeners, timers */
       },
       render() {
         /* redraw from `states`; runs on every change */
       },
       // reset() { ... }        optional, on every view switch
       // onConnected() { ... }  optional, after every (re)connect
     });
     ```
  3. UI strings in both languages in `i18n.js`, a `NAV` entry in
     `config.example.js` (only views listed in `NAV` are shown), and styles in
     `style.css`.
     Nothing else needs to change.
- **New live data** (another subscription, a service call): add it to
  `ha-client.js` (plus a fake in `demo.js`) and notify the views through the
  callbacks passed to `startData()`.
- **A UI language**: copy the `en` block in `i18n.js`.

### Testing

There are no automated tests. Open `index.html` with an empty `TOKEN` (demo mode) via
any static server, e.g. `python3 -m http.server`.

## License

MIT, see [LICENSE](LICENSE).
