// Christmas mode (CONFIG.WINTER): falling snow, snow settling on the cards, a
// night scene with a moon, a sleigh with two reindeer flying past now and
// then, and a snowman on the home view who does a trick when tapped. While
// the weather entity reports real snow, the flakes turn into crystals and
// drift with the real wind. Has no page of its own, only overlays.
(() => {
  const { byId, esc } = ui;

  const PALETTE = {
    snow: "#ffffff",
    snowShade: "#d1e0f5",
    outline: "rgba(51, 77, 115, 0.3)",
    ink: "#292e3d",
    carrot: "#f58c33",
    cheek: "rgba(255, 140, 153, 0.55)",
    red: "#d6403d",
    redDark: "#a8292e",
    fur: "#9a6645",
    furLight: "#c29166",
    antler: "#e0bf8f",
    gold: "#ffcc59",
    present: "#5c9e7a",
  };
  const REAL_SNOW = ["snowy", "snowy-rainy"];

  /* ---------- Drawings (flat SVG, ported from the Timetable app) ---------- */
  function reindeer(x, y, redNose, delay) {
    const p = PALETTE;
    const legs = [
      [-6, 1],
      [-3.5, -1],
      [5, -1],
      [7.5, 1],
    ]
      .map(([lx, dir]) => `<line x1="${lx}" y1="2" x2="${lx + 2 * dir}" y2="9"/>`)
      .join("");
    const antlers = [0, 2.6]
      .map(
        (o) =>
          `<line x1="${-11 + o}" y1="-11" x2="${-9.5 + o}" y2="-16.5"/><line x1="${-10.2 + o}" y1="-14" x2="${-12.6 + o}" y2="-16"/>`,
      )
      .join("");
    return `<g transform="translate(${x} ${y})"><g class="deer" style="animation-delay:${delay}s">
      <g class="legs" stroke="${p.fur}" stroke-width="2" stroke-linecap="round" style="animation-delay:${delay}s">${legs}</g>
      <g stroke="${p.antler}" stroke-width="1.3" stroke-linecap="round">${antlers}</g>
      <line x1="-6" y1="-1" x2="-10" y2="-6" stroke="${p.fur}" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="0.5" cy="0" rx="9.5" ry="4.5" fill="${p.fur}"/>
      <ellipse cx="0.5" cy="1.75" rx="5.5" ry="2.25" fill="${p.furLight}"/>
      <ellipse cx="-10.5" cy="-8" rx="4.5" ry="4" fill="${p.fur}"/>
      <ellipse cx="-15" cy="-7.25" rx="3" ry="2.25" fill="${p.furLight}"/>
      <ellipse cx="-5.75" cy="-10.9" rx="1.75" ry="1.1" fill="${p.furLight}"/>
      <ellipse cx="10.25" cy="-3.5" rx="1.75" ry="1.5" fill="${p.snow}"/>
      <ellipse cx="-11.7" cy="-8.8" rx="0.9" ry="1" fill="${p.ink}"/>
      ${redNose ? `<circle class="nose-glow" cx="-18" cy="-7.6" r="2.9" fill="${p.red}" opacity="0.25"/>` : ""}
      <circle cx="-18" cy="-7.6" r="1.4" fill="${redNose ? p.red : p.ink}"/>
    </g></g>`;
  }

  // Faces left: it flies right to left. Lead reindeer at x 20, second at 48, sleigh from 66.
  function sleighSvg() {
    const p = PALETTE;
    return `<svg viewBox="-2 -20 100 32" aria-hidden="true">
      <path d="M68 -2 L52 -1 M40 -3 L24 -1" stroke="${p.gold}" stroke-opacity="0.9" stroke-width="0.9"/>
      <g transform="translate(66 2)">
        <rect x="10" y="-12" width="10" height="9" rx="1.5" fill="${p.present}"/>
        <rect x="14" y="-12" width="2" height="9" fill="${p.gold}"/>
        <ellipse cx="13.25" cy="-13" rx="1.75" ry="1.5" fill="${p.gold}"/>
        <ellipse cx="16.75" cy="-13" rx="1.75" ry="1.5" fill="${p.gold}"/>
        <path d="M0 -6 Q-2 1 4 2 L25 2 Q29 -4 28 -12 Q23 -9 22 -6 Z" fill="${p.red}"/>
        <rect x="3" y="-2.5" width="21" height="1.6" rx="0.8" fill="${p.gold}" opacity="0.9"/>
        <path d="M27 6 L1 6 Q-4 6 -2 1 M8 2 L8 6 M20 2 L20 6" fill="none" stroke="${p.gold}" stroke-width="1.3" stroke-linecap="round"/>
      </g>
      ${reindeer(48, 0, false, -0.4)}
      ${reindeer(20, 0, true, 0)}
    </svg>`;
  }

  // The hat is its own group so tricks can tip and toss it.
  function snowmanSvg() {
    const p = PALETTE;
    return `<svg viewBox="0 -2 26 42" aria-hidden="true">
      <defs><linearGradient id="snowmanSnow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${p.snow}"/><stop offset="1" stop-color="${p.snowShade}"/></linearGradient></defs>
      <g class="sway"><g transform="translate(0 8)">
        <ellipse cx="13" cy="22.5" rx="11" ry="9.5" fill="url(#snowmanSnow)" stroke="${p.outline}" stroke-width="0.6"/>
        <ellipse cx="13" cy="8" rx="7.5" ry="7" fill="url(#snowmanSnow)" stroke="${p.outline}" stroke-width="0.6"/>
        <ellipse class="eye" cx="10" cy="7.1" rx="1" ry="1.1" fill="${p.ink}"/>
        <ellipse class="eye" cx="15.5" cy="7.1" rx="1" ry="1.1" fill="${p.ink}"/>
        <ellipse cx="8" cy="10" rx="1.6" ry="1" fill="${p.cheek}"/>
        <ellipse cx="18" cy="10" rx="1.6" ry="1" fill="${p.cheek}"/>
        <path d="M12.6 8.6 L12.6 10.6 L8.2 10 Z" fill="${p.carrot}"/>
        <rect x="5" y="13" width="16" height="3.6" rx="1.8" fill="${p.red}"/>
        <rect class="scarf-tail" x="15.5" y="14.5" width="3.6" height="8" rx="1.6" fill="${p.redDark}"/>
        <circle cx="13" cy="21" r="1" fill="${p.ink}" opacity="0.7"/>
        <circle cx="13" cy="26" r="1" fill="${p.ink}" opacity="0.7"/>
      </g>
      <g class="hat-tilt"><g class="hat">
        <rect x="8.5" y="0" width="9" height="9" rx="1.5" fill="${p.ink}"/>
        <rect x="8.5" y="5.6" width="9" height="2" fill="${p.red}"/>
        <rect x="5" y="8.4" width="16" height="2.4" rx="1.2" fill="${p.ink}"/>
      </g></g></g>
    </svg>`;
  }

  const view = dash.addView({
    name: "winter",

    template: {
      overlay: `
        <div class="sleigh" id="sleigh" aria-hidden="true">${sleighSvg()}</div>
        <canvas class="snowfall" id="snowfall" aria-hidden="true"></canvas>
        <div class="snowman-spot" id="snowmanSpot">
          <div class="snow-bubble glass" id="snowBubble" hidden></div>
          <button class="snowman" id="snowman" type="button">${snowmanSvg()}</button>
        </div>`,
    },

    strings: {
      en: {
        snowman: "Snowman",
        hohoho: "Ho ho ho!",
        daysLeft: (n) => (n === 1 ? "Christmas Eve is tomorrow!" : `${n} days until Christmas Eve!`),
        merry: "Merry Christmas!",
        newYear: "Happy New Year!",
        goodSlide: "Have a great New Year's Eve!",
        chat: ["Nice and cold today!", "Have you seen my carrot?", "I'll stay right here. Promise."],
        realSnow: "Real snow, finally!",
      },
      de: {
        snowman: "Schneemann",
        hohoho: "Ho ho ho!",
        daysLeft: (n) => (n === 1 ? "Morgen ist Heiligabend!" : `Noch ${n} Tage bis Heiligabend!`),
        merry: "Frohe Weihnachten!",
        newYear: "Frohes neues Jahr!",
        goodSlide: "Guten Rutsch!",
        chat: ["Schön kalt heute!", "Hast du meine Karotte gesehen?", "Ich bleib hier stehen. Versprochen."],
        realSnow: "Endlich echter Schnee!",
      },
    },

    init() {
      byId("snowman").setAttribute("aria-label", this.t.snowman);
      byId("snowman").addEventListener("click", doTrick);
      initStars();
      snow.init(byId("snowfall"));
      apply();
      setInterval(apply, 10 * 60 * 1000); // the kiosk runs for weeks: switch on/off on 1 Dec and 7 Jan
    },

    render() {
      const weather = ha.states[CONFIG.WEATHER];
      const real = !!weather && REAL_SNOW.includes(weather.state);
      document.documentElement.classList.toggle("real-snow", real);
      snow.setWeather(real, real ? windPxPerSecond(weather.attributes) : null);
    },
  });

  /* ---------- On / off ---------- */
  function isOn() {
    const setting = CONFIG.WINTER ?? "auto";
    if (setting !== "auto") return !!setting;
    const now = new Date();
    return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
  }

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let sleighTimer;

  function apply() {
    const on = isOn();
    document.documentElement.classList.toggle("winter", on);
    snow.run(on && !reducedMotion.matches);
    clearTimeout(sleighTimer);
    if (on) scheduleSleigh();
  }

  /* ---------- Scene ---------- */
  // Deterministic, so the stars don't move when the page reloads.
  function seeded(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }

  function initStars() {
    const random = seeded(7);
    let stars = "";
    for (let i = 0; i < 90; i++) {
      const x = random() * 960,
        y = random() * 380,
        r = 0.6 + random() * 1.4;
      stars += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" opacity="${(0.25 + random() * 0.5).toFixed(2)}"/>`;
    }
    byId("stars").innerHTML = stars;
  }

  /* ---------- Sleigh ---------- */
  function scheduleSleigh() {
    sleighTimer = setTimeout(
      () => {
        flySleigh();
        scheduleSleigh();
      },
      (4 + Math.random() * 6) * 60 * 1000,
    );
  }

  function flySleigh() {
    const sleigh = byId("sleigh");
    if (reducedMotion.matches || sleigh.classList.contains("flying")) return;
    sleigh.classList.add("flying");
    sleigh.addEventListener("animationend", () => sleigh.classList.remove("flying"), { once: true });
  }

  /* ---------- Snowman tricks ---------- */
  const TRICKS = ["hop", "tipHat", "tossHat", "flurry", "sleigh", "countdown", "chat"];
  let lastTrick = null,
    bubbleTimer;

  function doTrick() {
    const tricks = TRICKS.filter((trick) => trick !== lastTrick);
    const trick = tricks[Math.floor(Math.random() * tricks.length)];
    lastTrick = trick;
    if (trick === "hop") animate(byId("snowman"), "hop");
    if (trick === "tipHat") animate(byId("snowman"), "tip-hat");
    if (trick === "tossHat") animate(byId("snowman"), "toss-hat");
    if (trick === "flurry") {
      const box = byId("snowman").getBoundingClientRect();
      snow.burst(box.left + box.width / 2, box.top + box.height * 0.3);
      animate(byId("snowman"), "hop");
    }
    if (trick === "sleigh") {
      say(view.t.hohoho);
      flySleigh();
    }
    if (trick === "countdown") say(seasonGreeting());
    if (trick === "chat") {
      const lines = document.documentElement.classList.contains("real-snow")
        ? [view.t.realSnow]
        : view.t.chat;
      say(lines[Math.floor(Math.random() * lines.length)]);
    }
  }

  function animate(el, className) {
    el.classList.remove(className);
    void el.offsetWidth; // restart the animation when the same trick comes again
    el.classList.add(className);
    el.addEventListener("animationend", () => el.classList.remove(className), { once: true });
  }

  function say(text) {
    const bubble = byId("snowBubble");
    bubble.innerHTML = esc(text);
    bubble.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => (bubble.hidden = true), 4000);
  }

  function seasonGreeting() {
    const now = new Date();
    const month = now.getMonth(),
      day = now.getDate();
    if (month === 0) return view.t.newYear;
    if (month === 11 && day >= 24 && day <= 26) return view.t.merry;
    if (month === 11 && day > 26) return view.t.goodSlide;
    const today = new Date(now.getFullYear(), month, day);
    const eve = new Date(now.getFullYear(), 11, 24);
    return view.t.daysLeft(Math.round((eve - today) / 86400000));
  }

  /* ---------- Real wind ---------- */
  // shortcut: assumes the screen faces north (east = right); add a CONFIG
  // setting if the tablet hangs on another wall and the drift looks wrong.
  function windPxPerSecond(attrs) {
    const toKmh = { "m/s": 3.6, mph: 1.609, kn: 1.852, "ft/s": 1.097 };
    const kmh = (attrs.wind_speed ?? 0) * (toKmh[attrs.wind_speed_unit] || 1);
    const bearing = ((attrs.wind_bearing ?? 270) * Math.PI) / 180; // where the wind comes from
    return Math.max(-160, Math.min(160, -Math.sin(bearing) * kmh * 4));
  }

  /* ---------- Falling snow ---------- */
  const snow = (() => {
    let canvas, ctx;
    let flakes = [],
      bursts = [];
    let running = false,
      lastTime = 0,
      realSnow = false,
      realWind = null;

    function init(el) {
      canvas = el;
      ctx = canvas.getContext("2d");
      addEventListener("resize", resize);
      resize();
    }

    function resize() {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      fill();
    }

    // Flakes per screen area; real snow falls thicker.
    function fill() {
      const target = Math.round(((innerWidth * innerHeight) / 9000) * (realSnow ? 1.4 : 1));
      while (flakes.length < target) flakes.push(newFlake(Math.random() * innerHeight));
      flakes.length = target;
    }

    function newFlake(y = -10) {
      const r = 1 + Math.random() * 2.2;
      return {
        x: Math.random() * innerWidth,
        y,
        r,
        vy: 18 + r * 14 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
        sway: 6 + Math.random() * 14,
        spin: Math.random() * Math.PI,
        vspin: (Math.random() - 0.5) * 1.2,
      };
    }

    function run(on) {
      if (on === running) return;
      running = on;
      if (on) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function setWeather(real, windPx) {
      realWind = windPx;
      if (real !== realSnow) {
        realSnow = real;
        fill();
      }
    }

    // A handful of flakes thrown up from (x, y) that fall back down.
    function burst(x, y) {
      for (let i = 0; i < 40; i++) {
        const flake = newFlake(y);
        Object.assign(flake, { x, vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 220 });
        bursts.push(flake);
      }
    }

    function frame(time) {
      if (!running) return;
      requestAnimationFrame(frame);
      const dt = Math.min(0.1, (time - lastTime) / 1000);
      if (dt < 1 / 30) return; // 30 fps is plenty and spares the Echo Show
      lastTime = time;

      const wind = realWind ?? 10 * Math.sin(time / 7000);
      const w = canvas.width,
        h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (const flake of flakes) {
        flake.phase += dt;
        flake.spin += flake.vspin * dt;
        flake.y += flake.vy * dt;
        flake.x += (wind + Math.sin(flake.phase) * flake.sway) * dt;
        if (flake.y > h + 10) Object.assign(flake, newFlake());
        if (flake.x > w + 10) flake.x = -10;
        if (flake.x < -10) flake.x = w + 10;
        draw(flake);
      }
      bursts = bursts.filter((flake) => flake.y < h + 10);
      for (const flake of bursts) {
        flake.vy = Math.min(flake.vy + 320 * dt, 60);
        flake.vx *= 1 - 1.5 * dt;
        flake.x += (flake.vx + wind) * dt;
        flake.y += flake.vy * dt;
        draw(flake);
      }
    }

    function draw(flake) {
      ctx.globalAlpha = 0.45 + flake.r / 6;
      if (!realSnow) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      // Real snow: a six-armed crystal
      const size = flake.r * 2.4;
      ctx.save();
      ctx.translate(flake.x, flake.y);
      ctx.rotate(flake.spin);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 0.8 + flake.r * 0.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let arm = 0; arm < 6; arm++) {
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -size);
        ctx.moveTo(0, -size * 0.55);
        ctx.lineTo(-size * 0.3, -size * 0.8);
        ctx.moveTo(0, -size * 0.55);
        ctx.lineTo(size * 0.3, -size * 0.8);
        ctx.rotate(Math.PI / 3);
      }
      ctx.stroke();
      ctx.restore();
    }

    return { init, run, setWeather, burst };
  })();
})();
