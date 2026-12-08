// Christmas scenes (CONFIG.WINTER_SCENE): painted SVGs in assets/scenes/, drawn once into a canvas so
// nothing is re-rasterised while snow and views move over them. "classic" keeps index.html's night
// scene, "rotate" picks one per day. CONFIG.WINTER_FX switches the cheap overlays (opacity and
// transform only): SMOKE, AURORA, FLICKER, STARS.
//
// A scene: { id, indoor, window: [x, y, w, h] | null, smoke: [[x, y]], glow: [[x, y, r]],
//   aurora: [x, y, w, h] | null, stars: [x, y, w, h] | null }, all in the SVGs' 960×480 space.
//   Indoors the room is drawn twice: behind the snow, and again in front of it with the window cut
//   out, so snow and sleigh are only seen through the glass.
const scenes = (() => {
  const W = 960,
    H = 480;
  // Anchors as the painters reported them (assets/scenes/*.svg)
  const LIST = [
    {
      id: "village",
      indoor: false,
      window: null,
      smoke: [
        [66, 295],
        [248, 311],
        [368, 321],
        [468, 330],
        [588, 316],
        [698, 324],
        [818, 278],
      ],
      glow: [
        [66, 369, 24],
        [144, 235, 20],
        [173, 357, 24],
        [280, 346, 34],
        [369, 383, 22],
        [468, 389, 20],
        [562, 379, 22],
        [698, 385, 20],
        [794, 357, 24],
      ],
      aurora: null,
      stars: [0, 0, 960, 60],
    },
    {
      id: "forest",
      indoor: false,
      window: null,
      smoke: [[163, 292]],
      glow: [
        [94, 383, 32],
        [166, 383, 32],
        [130, 325, 20],
        [632, 389, 36],
      ],
      aurora: [0, 20, 960, 200],
      stars: [0, 0, 960, 60],
    },
    {
      id: "market",
      indoor: false,
      window: null,
      smoke: [[30, 196]],
      glow: [
        [150, 72, 46],
        [797, 152, 34],
        [232, 335, 40],
        [716, 335, 40],
        [344, 376, 59],
        [480, 371, 66],
        [616, 376, 59],
      ],
      aurora: null,
      stars: [0, 0, 960, 60],
    },
    {
      id: "window",
      indoor: true,
      window: [182, 44, 596, 326],
      smoke: [
        [300, 328],
        [330, 348],
        [352, 364],
      ],
      glow: [
        [300, 344, 44],
        [330, 364, 36],
        [352, 380, 28],
        [100, 285, 70],
        [626, 396, 26],
        [214, 300, 18],
        [543, 327, 18],
      ],
      aurora: null,
      stars: [182, 44, 596, 60],
    },
    {
      id: "fireplace",
      indoor: true,
      window: [728, 118, 90, 150],
      smoke: [
        [36, 186],
        [54, 198],
        [214, 192],
      ],
      glow: [
        [127, 378, 90],
        [36, 196, 36],
        [214, 200, 30],
        [755, 260, 40],
      ],
      aurora: null,
      stars: [728, 118, 90, 80],
    },
  ];
  const url = (id) => `assets/scenes/${id}.svg`;
  const DAY = 86400000;

  function seeded(seed) {
    seed = (seed % 2147483646) + 1;
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }
  // The days run through shuffled rounds of every scene; a round never starts with the last one's end,
  // so a scene never shows two days running. The same on every screen: only the date counts.
  function order(round) {
    const random = seeded(round + 1);
    const ids = LIST.map((s) => s.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  }
  function forDay(day) {
    const round = Math.floor(day / LIST.length);
    const ids = order(round);
    const before = round > 0 && order(round - 1).at(-1);
    if (ids[0] === before) [ids[0], ids[1]] = [ids[1], ids[0]];
    return ids[day % LIST.length];
  }
  // The scene id to show, or null for the classic one
  function current(date = new Date()) {
    const setting = CONFIG.WINTER_SCENE || "classic";
    if (setting === "rotate") {
      const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
      return forDay(Math.floor(local / DAY));
    }
    return LIST.some((s) => s.id === setting) ? setting : null;
  }

  // One image per scene, decoded once (a preview may switch back and forth)
  const images = new Map();
  function image(id) {
    if (!images.has(id)) {
      const img = new Image();
      img.src = url(id);
      images.set(
        id,
        img.decode().then(() => img),
      );
    }
    return images.get(id);
  }

  // The scene's box covers the screen the way the SVG's "slice" would: 2:1, centred, cut at the sides
  function layer(className) {
    const el = document.createElement("div");
    el.className = `scene ${className}`;
    el.setAttribute("aria-hidden", "true");
    return el;
  }

  async function paint(canvas, scene, cutWindow) {
    const img = await image(scene.id);
    const box = canvas.parentElement.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (cutWindow && scene.window) {
      const [x, y, w, h] = scene.window;
      const k = canvas.width / W;
      ctx.clearRect(x * k, y * k, w * k, h * k);
    }
  }

  const pct = (x, y) => `left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%`;
  function effects(scene, fx = {}) {
    let html = "";
    if (fx.SMOKE)
      for (const [x, y] of scene.smoke)
        html += `<div class="fx-smoke" style="${pct(x, y)}"><i></i><i></i><i></i></div>`;
    if (fx.FLICKER)
      scene.glow.forEach(([x, y, r], i) => {
        const size = ((2 * r) / W) * 100;
        html += `<div class="fx-glow" style="${pct(x, y)};width:${size.toFixed(2)}%;animation-delay:${-i * 0.7}s"></div>`;
      });
    if (fx.AURORA && scene.aurora) {
      const [x, y, w, h] = scene.aurora;
      html += `<div class="fx-aurora" style="${pct(x, y)};width:${(w / W) * 100}%;height:${(h / H) * 100}%"></div>`;
    }
    if (fx.STARS && scene.stars) {
      // Three groups that each fade as one: three animations, not one per star
      const [x, y, w, h] = scene.stars;
      const random = seeded(x + y);
      for (let g = 0; g < 3; g++) {
        let stars = "";
        for (let i = 0; i < 10; i++) stars += `<i style="${pct(x + random() * w, y + random() * h)}"></i>`;
        html += `<div class="fx-stars" style="animation-delay:${-g * 1.3}s">${stars}</div>`;
      }
    }
    return html;
  }

  let shown = ""; // what's on the page: id + effects, so a repeated apply() leaves it alone
  // Again on every Christmas-mode apply (and preview message): replaces the layers drawn before
  function applyToPage(on) {
    const scene = on && LIST.find((s) => s.id === current());
    const key = scene ? `${scene.id}${JSON.stringify(CONFIG.WINTER_FX || {})}${innerWidth}x${innerHeight}` : "";
    document.documentElement.classList.toggle("has-scene", !!scene);
    if (key === shown) return;
    shown = key;
    document.querySelectorAll(".scene").forEach((el) => el.remove());
    if (!scene) return;
    // Behind the snow and sleigh: the whole scene
    const back = layer("scene-back");
    back.innerHTML = "<canvas></canvas>";
    document.body.prepend(back);
    paint(back.firstChild, scene, false).catch(() => document.documentElement.classList.remove("has-scene"));
    // In front of them (still behind the views): the room around the window, and the effects
    const front = layer("scene-front");
    front.innerHTML = (scene.indoor ? "<canvas></canvas>" : "") + effects(scene, CONFIG.WINTER_FX);
    document.body.append(front);
    if (scene.indoor) paint(front.firstChild, scene, true).catch(() => {});
  }
  // The canvases match the screen's pixels: drawn anew when it changes size (rare on a kiosk)
  let resizeTimer;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => shown && applyToPage(true), 300);
  });

  return { LIST, url, current, forDay, applyToPage };
})();
