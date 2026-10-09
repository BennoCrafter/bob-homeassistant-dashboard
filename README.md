# bob-homeassistant-dashboard

Custom full-kiosk dashboard for Home Assistant. A single static page meant to
be dropped into `/config/www` and shown full-screen on a wall tablet or
Echo Show: a clock/weather home screen, a door/window sensor overview with
24h history, and a grid of action buttons (lights, switches, scripts) —
swipeable, no build step, no dependencies.

## Setup

1. Copy this folder into Home Assistant's `/config/www/`.
2. Copy `config.example.js` to `config.js` and fill in:
   - `TOKEN` — a long-lived access token (HA profile → Security). Leave empty
     to run in **demo mode** with fake data, no Home Assistant needed.
   - `WEATHER`, `SENSORS`, `ACTIONS`, `NAV`, `LOCALE` — see comments in
     `config.example.js` for what each does.
3. Open `http://<home-assistant>/local/bob-homeassistant-dashboard/index.html`
   (create a dashboard like this: 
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
)

## How it works

- `ha-client.js` opens a Home Assistant websocket connection and keeps a
  local `states` object in sync (or fakes the same shape in `demo()` if no
  token is set).
- `render.js` owns the DOM and redraws from `states` whenever it changes.
- `app.js` wires up navigation, swipe gestures, and the idle timer that
  returns to the home view.
- `i18n.js` / `icons.js` / `weather-icons.js` provide translated strings and
  inline SVG icons, picked by `CONFIG.LOCALE`.

Plain JS, no framework, no bundler — edit the files directly. `index.html`
cache-busts itself on load so changes show up immediately on devices (like
the Echo Show) that aggressively cache the page.

## License

MIT, see [LICENSE](LICENSE).
