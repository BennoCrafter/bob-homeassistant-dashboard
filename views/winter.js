// Christmas mode (CONFIG.WINTER): falling snow, snow settling on the cards, a
// night scene with a moon, a sleigh with two reindeer flying past now and
// then, and a snowman on the home view who does a trick when tapped. While
// the weather entity reports real snow, the flakes turn into crystals and
// drift with the real wind. Holding the snowman charges him up: at full
// charge a Christmas show plays and the music (CONFIG.WINTER_MUSIC) starts;
// holding again stops it. On 24 December a tree, fairy lights and a greeting
// stay all day. Has no page of its own, only overlays.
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
      </g></g>
      <g class="santa-hat">
        <path d="M6 10 Q9 0 17 1 Q22 2 23 8 Q20 5 17 5.5 Q19 8 20 10 Z" fill="${p.red}"/>
        <rect x="5" y="8.4" width="16" height="2.8" rx="1.4" fill="${p.snow}"/>
        <circle cx="23" cy="8.5" r="1.8" fill="${p.snow}"/>
      </g></g>
    </svg>`;
  }

  // Christmas tree with presents, stood next to the snowman on 24 December.
  function treeSvg() {
    const p = PALETTE;
    const bulbs = [
      [14, 17, p.red],
      [22, 21, p.gold],
      [11, 27, p.gold],
      [21, 30, p.red],
      [8, 37, "#6fa8ff"],
      [17, 36, "#ff8fd0"],
      [26, 40, "#6fa8ff"],
      [13, 44, p.red],
    ]
      .map(([x, y, c], i) => `<circle class="tree-bulb" cx="${x}" cy="${y}" r="1.4" fill="${c}" style="animation-delay:${-i * 0.37}s"/>`)
      .join("");
    return `<svg viewBox="0 0 34 56" aria-hidden="true">
      <rect x="15" y="44" width="4" height="6" fill="#6b4630"/>
      <path d="M17 6 L27 22 L22 22 L30 34 L24 34 L33 46 L1 46 L10 34 L4 34 L12 22 L7 22 Z" fill="#2f6b4a"/>
      <path d="M17 6 L22 14 L12 14 Z M7 22 L12 22 L10 25 Z" fill="#3d8a5e"/>
      ${bulbs}
      <path d="M17 1.5 L18.3 4.3 L21.3 4.5 L19 6.4 L19.8 9.3 L17 7.7 L14.2 9.3 L15 6.4 L12.7 4.5 L15.7 4.3 Z" fill="${p.gold}" class="tree-star"/>
      <rect x="1" y="47" width="10" height="8" rx="1" fill="${p.red}"/><rect x="5" y="47" width="2" height="8" fill="${p.gold}"/>
      <rect x="23" y="48.5" width="9" height="6.5" rx="1" fill="${p.present}"/><rect x="26.5" y="48.5" width="2" height="6.5" fill="${p.gold}"/>
    </svg>`;
  }

  const view = dash.addView({
    name: "winter",

    template: {
      overlay: `
        <div class="sleigh" id="sleigh" aria-hidden="true">${sleighSvg()}</div>
        <canvas class="snowfall" id="snowfall" aria-hidden="true"></canvas>
        <div class="snowman-spot" id="snowmanSpot">
          <div class="xmas-tree eve-only">${treeSvg()}</div>
          <div class="snow-bubble glass" id="snowBubble" aria-live="polite"></div>
          <svg class="charge-ring" viewBox="0 0 100 24" aria-hidden="true">
            <ellipse cx="50" cy="12" rx="46" ry="9" pathLength="1"/>
          </svg>
          <button class="snowman" id="snowman" type="button">${snowmanSvg()}</button>
        </div>
        <div class="greeting glass" id="greeting" aria-hidden="true"></div>`,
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
        musicOn: "Let's dance!",
        musicOff: "See you next time!",
        musicFailed: "The speaker isn't answering.",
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
        musicOn: "Jetzt wird getanzt!",
        musicOff: "Bis zum nächsten Mal!",
        musicFailed: "Der Lautsprecher antwortet nicht.",
      },
    },

    init() {
      byId("snowman").setAttribute("aria-label", this.t.snowman);
      initHold(byId("snowman"));
      byId("greeting").innerHTML = `<span>${esc(this.t.merry)}</span>`;
      byId("date").insertAdjacentHTML("afterend", `<div class="eve-greeting eve-only">${esc(this.t.merry)}</div>`);
      addEventListener("resize", () => lights.update());
      initStars();
      setTimeout(() => document.documentElement.classList.add("snow-settled"), 30000);
      snow.init(byId("snowfall"));
      apply();
      setInterval(apply, 10 * 60 * 1000); // the kiosk runs for weeks: switch on/off on 1 Dec and 7 Jan
    },

    render() {
      const weather = ha.states[CONFIG.WEATHER];
      const real = !!weather && REAL_SNOW.includes(weather.state);
      document.documentElement.classList.toggle("real-snow", real);
      snow.setWeather(real, real ? windPxPerSecond(weather.attributes) : null);
      lights.update(); // the badge and views can appear or change size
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
    const now = new Date();
    document.documentElement.classList.toggle("winter", on);
    document.documentElement.classList.toggle("christmas-eve", on && now.getMonth() === 11 && now.getDate() === 24);
    lights.update();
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
    // Christmas Eve: a golden star, top left, clear of the clock
    stars += `<path class="eve-only eve-star" d="M160 22 L166 36 L181 37 L169 46 L173 61 L160 52 L147 61 L151 46 L139 37 L154 36 Z" fill="#ffcc59"/>`;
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

  // `trail`: gold sparkles behind it (during the Christmas show).
  function flySleigh(trail = false) {
    const sleigh = byId("sleigh");
    if (reducedMotion.matches || sleigh.classList.contains("flying")) return;
    sleigh.classList.add("flying");
    const sparkles = trail
      ? setInterval(() => {
          const box = sleigh.querySelector("svg").getBoundingClientRect();
          if (box.right > 0 && box.left < innerWidth) spark("sparkle", box.right - box.width * 0.12, box.top + box.height * 0.65);
        }, 70)
      : null;
    sleigh.addEventListener("animationend", function landed(e) {
      if (e.target !== sleigh) return; // the reindeer's own animations bubble up too
      sleigh.removeEventListener("animationend", landed);
      sleigh.classList.remove("flying");
      clearInterval(sparkles);
    });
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
    bubble.textContent = text;
    bubble.classList.add("show");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove("show"), 4000);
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

  /* ---------- Secret: hold to charge ---------- */
  // A tap does a trick. Held past HOLD_START he charges up for CHARGE_TIME;
  // let go early and he shakes it off, hold to the end and the music toggles.
  const HOLD_START = 400,
    CHARGE_TIME = 2000; // ms

  function initHold(button) {
    let press = null; // { id, startedAt, charging, done }
    button.style.touchAction = "none";
    button.addEventListener("contextmenu", (e) => e.preventDefault()); // no long-press menu
    button.addEventListener("pointerdown", (e) => {
      if (press) return;
      button.setPointerCapture(e.pointerId);
      press = { id: e.pointerId, startedAt: performance.now(), charging: false, done: false };
      music.unlock(); // the in-page music box needs a user gesture to make sound
      requestAnimationFrame(function tick() {
        if (!press || press.done) return;
        const held = performance.now() - press.startedAt;
        if (held >= HOLD_START && !press.charging) {
          press.charging = true;
          button.classList.add("charging");
        }
        const charge = Math.min(1, Math.max(0, (held - HOLD_START) / CHARGE_TIME));
        byId("snowmanSpot").style.setProperty("--charge", charge.toFixed(3));
        if (charge >= 1) {
          press.done = true;
          endCharge();
          toggleMusic();
          return;
        }
        requestAnimationFrame(tick);
      });
    });
    const release = (e) => {
      if (!press || e.pointerId !== press.id) return;
      const { charging, done } = press;
      press = null;
      if (done) return;
      endCharge();
      if (charging) animate(button, "shake-off");
      else if (e.type === "pointerup") doTrick();
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("click", (e) => {
      if (e.detail === 0) doTrick(); // keyboard: Enter / Space
    });

    function endCharge() {
      button.classList.remove("charging");
      byId("snowmanSpot").style.setProperty("--charge", 0);
    }
  }

  /* ---------- Music + the Christmas show ---------- */
  let musicOn = false;

  function toggleMusic() {
    musicOn = !musicOn;
    document.documentElement.classList.toggle("music-on", musicOn);
    lights.update();
    if (musicOn) {
      say(view.t.musicOn);
      music.play().catch(() => say(view.t.musicFailed));
      celebrate();
    } else {
      say(view.t.musicOff);
      music.stop();
      endShow();
    }
  }

  // ~45 s: a blizzard, the sleigh flies its usual route twice trailing
  // sparkles, then the greeting appears out of a star shower.
  let showTimers = [];

  function celebrate() {
    if (reducedMotion.matches) return;
    snow.blizzard(18);
    showTimers = [
      setTimeout(() => flySleigh(true), 3000),
      setTimeout(() => flySleigh(true), 20000),
      setTimeout(greet, 21000),
    ];
  }

  // Music off: the show stops too, the blizzard calms down.
  function endShow() {
    showTimers.forEach(clearTimeout);
    showTimers = [];
    snow.calm();
    byId("greeting").classList.remove("show");
  }

  function greet() {
    const greeting = byId("greeting");
    greeting.classList.add("show");
    for (let i = 0; i < 46; i++) {
      const angle = Math.random() * Math.PI * 2,
        distance = 20 + Math.random() * 40;
      const star = spark("burst-star", innerWidth / 2, innerHeight / 2);
      star.style.setProperty("--dx", `${Math.cos(angle) * distance}vw`);
      star.style.setProperty("--dy", `${Math.sin(angle) * distance * 0.7}vh`);
      star.style.animationDelay = `${Math.random() * 0.25}s`;
    }
    showTimers.push(setTimeout(() => greeting.classList.remove("show"), 22000));
  }

  // A short-lived decoration at (x, y) that removes itself when its animation ends.
  function spark(className, x, y) {
    const el = document.createElement("div");
    el.className = className;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.addEventListener("animationend", () => el.remove(), { once: true });
    document.body.appendChild(el);
    return el;
  }

  // Through Home Assistant on CONFIG.WINTER_MUSIC.PLAYER; in demo mode or
  // without a player, a Jingle Bells music box synthesized in the page.
  const music = (() => {
    const DEFAULTS = {
      PLAYER: "media_player.bedroom",
      TYPE: "music",
      ID: "https://s1-webradio.antenne.de/weihnachts-hits",
    };
    const settings = () => ({ ...DEFAULTS, ...CONFIG.WINTER_MUSIC });
    const useSpeaker = () => !!CONFIG.TOKEN && !!settings().PLAYER;

    // Resolves once Home Assistant accepted the call, so a failure can be shown.
    function play() {
      if (!useSpeaker()) return musicBox.start();
      const { PLAYER, TYPE, ID } = settings();
      return Promise.resolve()
        .then(() =>
          ha.request({
            type: "call_service",
            domain: "media_player",
            service: "play_media",
            service_data: { media_content_type: TYPE, media_content_id: ID },
            target: { entity_id: PLAYER },
          }),
        )
        .catch((error) => {
          ha.logError(`Christmas music on ${PLAYER} failed: ${error?.message || error?.code || error}`);
          throw error;
        });
    }

    function stop() {
      if (!useSpeaker()) return musicBox.stop();
      ha.callService("media_player", "media_stop", settings().PLAYER);
    }

    return { play, stop, unlock: () => useSpeaker() || musicBox.unlock() };
  })();

  // Jingle Bells (traditional, public domain) as a music box: [note, beats].
  const musicBox = (() => {
    const FREQ = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 };
    const BAR_A = "E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5";
    const TUNE = `${BAR_A} E1 D1 D1 E1 D2 G2 ${BAR_A} G1 G1 F1 D1 C4`
      .split(" ")
      .map((token) => [FREQ[token[0]], parseFloat(token.slice(1))]);
    const BEAT = 0.28; // s
    let ctx, loopTimer;

    function unlock() {
      ctx ??= new AudioContext();
      ctx.resume();
    }

    function start() {
      unlock();
      let time = ctx.currentTime + 0.1;
      const playOnce = () => {
        for (const [freq, beats] of TUNE) {
          bell(freq, time);
          time += beats * BEAT;
        }
        time += 2 * BEAT;
        loopTimer = setTimeout(playOnce, (time - ctx.currentTime - 1) * 1000);
      };
      playOnce();
      return Promise.resolve();
    }

    function bell(freq, at) {
      for (const [ratio, level] of [
        [1, 0.22],
        [2, 0.07],
        [3, 0.03],
      ]) {
        const osc = ctx.createOscillator(),
          gain = ctx.createGain();
        osc.frequency.value = freq * ratio;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(level, at + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
        osc.connect(gain).connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 1.2);
      }
    }

    function stop() {
      clearTimeout(loopTimer);
      ctx?.close();
      ctx = null;
    }

    return { unlock, start, stop };
  })();

  /* ---------- Fairy lights ---------- */
  // Strung along the top of every card and down the sidebar, and circling the
  // clock, while the music plays and all day on 24 December. The strings are
  // rebuilt only when a card's size changes; the blink pattern changes every
  // few seconds (CSS, [data-lights] on <html>).
  const lights = (() => {
    const COLORS = ["#ff5a5a", "#ffcc59", "#6fdc8c", "#6fa8ff", "#ff8fd0"];
    const SPACING = 44; // px, half a wave of the wire (assets/lights-wire.svg)
    const PATTERNS = ["chase", "alternate", "wave", "twinkle"];
    const RING_BULBS = 28,
      RING_TURN = 40000; // ms per lap around the clock
    let patternTimer,
      ringFrame,
      lastSpin = 0;

    const bulb = (i, position = "") =>
      `<i style="${position}--bulb:${COLORS[i % COLORS.length]};--i:${i};--r:${(Math.random() * 3).toFixed(2)}"></i>`;

    function targets() {
      return [
        ...document.querySelectorAll('.view:not([data-view="home"]):not([hidden])'),
        byId("badge"),
        byId("nav"),
      ];
    }

    function update() {
      const root = document.documentElement;
      const on =
        root.classList.contains("winter") &&
        (root.classList.contains("music-on") || root.classList.contains("christmas-eve"));
      if (!on) {
        clearInterval(patternTimer);
        patternTimer = null;
        return document.querySelectorAll(".lights").forEach((el) => el.remove());
      }
      if (!patternTimer) {
        let next = 0;
        const cycle = () => (root.dataset.lights = PATTERNS[next++ % PATTERNS.length]);
        cycle();
        patternTimer = setInterval(cycle, 9000);
      }
      targets().forEach((el) => {
        const vertical = el.id === "nav";
        const length = vertical ? el.offsetHeight : el.offsetWidth;
        const count = Math.floor((length - 30) / SPACING);
        let string = el.querySelector(":scope > .lights");
        if (count < 1) return string?.remove();
        if (string?.dataset.count === `${count}`) return;
        string?.remove();
        string = document.createElement("div");
        string.className = `lights${vertical ? " vertical" : ""}`;
        string.dataset.count = count;
        string.setAttribute("aria-hidden", "true");
        let bulbs = "";
        for (let i = 0; i < count; i++) {
          const along = 15 + i * SPACING + SPACING / 2;
          const across = i % 2 ? 1 : 10; // the wire's peaks and dips
          bulbs += bulb(i, vertical ? `top:${along}px;left:${across}px;` : `left:${along}px;top:${across}px;`);
        }
        string.innerHTML = bulbs;
        el.appendChild(string);
      });
      updateRing();
    }

    function updateRing() {
      const home = document.querySelector('.view[data-view="home"]');
      if (!home.querySelector(":scope > .ring")) {
        const ring = document.createElement("div");
        ring.className = "lights ring";
        ring.setAttribute("aria-hidden", "true");
        ring.innerHTML = Array.from({ length: RING_BULBS }, (_, i) => bulb(i)).join("");
        home.appendChild(ring);
      }
      ringFrame ??= requestAnimationFrame(spinRing);
    }

    // Moves the ring's bulbs along an ellipse around the clock, ~30 fps.
    function spinRing(time) {
      const ring = document.querySelector(".lights.ring");
      if (!ring) return (ringFrame = null);
      ringFrame = requestAnimationFrame(spinRing);
      if (time - lastSpin < 33) return;
      lastSpin = time;
      const clock = byId("clock").getBoundingClientRect(),
        home = ring.parentElement.getBoundingClientRect();
      if (!clock.width) return;
      const cx = clock.left - home.left + clock.width / 2,
        cy = clock.top - home.top + clock.height / 2;
      const rx = clock.width / 2 + 40,
        ry = clock.height / 2 + 8;
      const turn = ((time % RING_TURN) / RING_TURN) * Math.PI * 2;
      ring.querySelectorAll("i").forEach((el, i) => {
        const angle = turn + (i / RING_BULBS) * Math.PI * 2;
        el.style.left = `${cx + Math.cos(angle) * rx}px`;
        el.style.top = `${cy + Math.sin(angle) * ry}px`;
      });
    }

    return { update };
  })();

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
      realWind = null,
      storm = null; // { start, end } of a snow-globe blizzard, in rAF time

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
      flakes = flakes.filter((flake) => !flake.extra);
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

    // Snow-globe blizzard: twice the flakes swirl for `seconds`, then calm
    // down over the last 40% and the extra ones fall out of the picture.
    function blizzard(seconds) {
      const now = performance.now();
      storm = { start: now, end: now + seconds * 1000 };
      fadeStart = null;
      const extra = flakes.filter((flake) => !flake.extra).length * 2;
      for (let i = 0; i < extra; i++) flakes.push({ ...newFlake(Math.random() * innerHeight), extra: true });
    }

    // Ends a blizzard early: the extra flakes fade out over 1.5 s.
    let fadeStart = null;
    function calm() {
      storm = null;
      fadeStart = performance.now();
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

      let swirl = 0;
      if (storm) {
        const progress = (time - storm.start) / (storm.end - storm.start);
        swirl = progress < 0.6 ? 1 : Math.max(0, (1 - progress) / 0.4);
        if (progress >= 1) storm = null;
      }
      const wind = (realWind ?? 10 * Math.sin(time / 7000)) + swirl * 170 * Math.sin(time / 900);
      const w = canvas.width,
        h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (const flake of flakes) {
        flake.phase += dt * (1 + swirl * 2);
        flake.spin += flake.vspin * dt;
        flake.y += (flake.vy - swirl * 110 * Math.sin(flake.phase * 1.7)) * dt;
        flake.x += (wind + Math.sin(flake.phase) * flake.sway * (1 + swirl * 4)) * dt;
        if (flake.y < -20) flake.y = h; // swirled out of the top
        if (flake.y > h + 10) {
          if (flake.extra && !storm) flake.dead = true;
          else Object.assign(flake, newFlake(), { extra: flake.extra });
        }
        if (flake.x > w + 10) flake.x = -10;
        if (flake.x < -10) flake.x = w + 10;
        draw(flake);
      }
      flakes = flakes.filter((flake) => !flake.dead);
      if (fadeStart !== null && time - fadeStart > 1500) {
        flakes = flakes.filter((flake) => !flake.extra);
        fadeStart = null;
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
      if (flake.extra && fadeStart !== null) ctx.globalAlpha *= Math.max(0, 1 - (performance.now() - fadeStart) / 1500);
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

    return { init, run, setWeather, burst, blizzard, calm };
  })();
})();
