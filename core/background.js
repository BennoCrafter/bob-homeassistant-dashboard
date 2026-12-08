// Custom backgrounds (CONFIG.BACKGROUND), drawn into the kiosk layer and the panel's previews.
// Christmas mode keeps its own scene (style.css hides this layer under .winter).
//
// A background: { id, name, pattern: glow | aurora | orbs | linear, colors: [2-5 colours, the first
//   is the backdrop], grain: 0-1, softness: 0-1, angle: -180..180,
//   image: { url, blur: px, dim: 0-1, tint: 0-1, x, y: focus 0-100 %, zoom: 1-5 } | null }. With an image, the pattern lies over
//   it at `tint` opacity. Soft shapes are radial gradients, not blur filters: nothing to recompute
//   while the views move over them.
const background = (() => {
  const PATTERNS = ["glow", "aurora", "orbs", "linear"];

  // Built in, can't be edited or deleted (the panel duplicates them); palettes from the Timetable app
  const preset = (id, name, pattern, colors) => ({ id, name, pattern, colors, grain: 0.35, softness: 0.6, angle: 0 });
  const PRESETS = [
    preset("preset-neon", "Neon", "glow", ["#2F5BEA", "#B84FE0", "#F2547D", "#FFA21F"]),
    preset("preset-aurora", "Aurora Night", "aurora", ["#0B1026", "#3A1C71", "#D76D77", "#FFAF7B"]),
    preset("preset-ocean", "Ocean", "linear", ["#00C6FF", "#0072FF", "#7F00FF"]),
    preset("preset-lagoon", "Lagoon", "glow", ["#134E5E", "#71B280", "#E8F5C8"]),
    preset("preset-peach", "Peach Orbs", "orbs", ["#FF5F6D", "#FFC371", "#FFF1C1"]),
    preset("preset-midnight", "Midnight", "aurora", ["#1A1A2E", "#16213E", "#0F3460", "#E94560"]),
    preset("preset-pastel", "Pastel", "orbs", ["#F8C8DC", "#B5DEFF", "#CAB8FF", "#FCFFA6"]),
    preset("preset-graphite", "Graphite", "linear", ["#000000", "#434343", "#C9D6FF"]),
    // Christmas
    preset("preset-tannengruen", "Tannengrün", "glow", ["#0B1F14", "#1F5C3A", "#3E8E5B", "#E8C15A"]),
    preset("preset-gluehwein", "Glühwein", "aurora", ["#1A0508", "#6B1424", "#B3302F", "#E8873A"]),
    preset("preset-candycane", "Candy Cane", "linear", ["#B3122E", "#F4EDE1", "#D7263D"]),
    preset("preset-frost", "Frost", "orbs", ["#0E1A2B", "#9CCBEB", "#DCE6F0", "#C3B3E0"]),
  ];
  const PALETTES = PRESETS.map((p) => p.colors);

  // Backgrounds saved before patterns: a gradient becomes linear, soft spots become orbs
  function migrate(bg) {
    if (bg.colors) return bg;
    const spots = (bg.blobs || []).map((b) => b.color);
    const colors = [bg.base || "#2a2420", ...(spots.length ? spots : bg.gradient?.stops || [])].slice(0, 5);
    if (colors.length < 2) colors.push("#000000");
    return {
      id: bg.id,
      name: bg.name,
      pattern: spots.length ? "orbs" : "linear",
      colors,
      grain: bg.grain ?? 0.35,
      softness: 0.6,
      angle: 0,
      image: bg.image || null,
    };
  }

  // Fine noise as an SVG turbulence tile, light and dark grey (overlay blending leaves mid-grey unchanged,
  // so the speckles have to vary in brightness to show)
  // Single quotes: it goes into a style="…" attribute
  const noise = `url('data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="1.5 0 0 0 -0.25 1.5 0 0 0 -0.25 1.5 0 0 0 -0.25 0 0 0 0 1"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`,
  )}')`;

  // A colour fading out from its centre; softness moves where the fade starts
  const spot = (w, h, x, y, color, softness) =>
    `radial-gradient(${w}% ${h}% at ${x}% ${y}%, ${color} ${Math.round((1 - softness) * 45)}%, transparent 100%)`;

  // The pattern's CSS background (top layer first), over the backdrop colour
  function paint({ pattern, colors, softness = 0.6, angle = 0 }) {
    const extra = colors.slice(1);
    if (pattern === "linear") return `linear-gradient(${180 + angle}deg, ${colors.join(", ")})`;
    if (pattern === "orbs") {
      const at = [
        [20, 25],
        [85, 45],
        [35, 85],
        [75, 10],
      ];
      // shortcut: orbs are circles on a 16:10 screen; other shapes stretch them a little
      return at
        .slice(0, Math.max(extra.length, 3))
        .map(([x, y], i) => spot(45, 72, x, y, extra[i % extra.length], softness))
        .reverse()
        .join(", ");
    }
    if (pattern === "aurora") {
      const at = [
        [0, 0],
        [100, 10],
        [15, 100],
        [90, 95],
      ];
      return extra.map((c, i) => spot(85, 85, ...at[i % at.length], c, softness)).join(", ");
    }
    // glow: stacked ellipses rising from the bottom, the later colours smaller and on top
    return extra
      .map((c, i) => {
        const t = (i + 1) / extra.length;
        return spot(55 * (1.1 - 0.45 * t), 50 * (1 - 0.35 * t), 50, 50 + 100 * (0.15 + 0.2 * t), c, softness);
      })
      .reverse()
      .join(", ");
  }

  // The image cropped around its focus point (x, y in %), zoomed in from there
  function imageStyle({ url, blur = 0, x = 50, y = 50, zoom = 1 }) {
    return (
      `background-image:url('${encodeURI(url)}');filter:blur(${blur}px);background-position:${x}% ${y}%;` +
      `transform-origin:${x}% ${y}%;transform:scale(${(1.08 * zoom).toFixed(3)})` // 1.08: the blur's soft edges off-screen
    );
  }

  // Draws `bg` into `el` (made position: relative/absolute by the caller)
  function render(el, bg) {
    bg = migrate(bg);
    const image = bg.image?.url;
    // Rotated patterns get an oversized layer so the corners stay covered
    const rotate = bg.pattern !== "linear" && bg.angle ? `inset:-30%;transform:rotate(${bg.angle}deg);` : "";
    el.classList.add("custom-bg");
    el.style.backgroundColor = bg.colors[0];
    el.innerHTML =
      (image
        ? `<div class="cbg-image" style="${imageStyle(bg.image)}"></div>` +
          `<div class="cbg-layer" style="background:rgba(0,0,0,${bg.image.dim || 0})"></div>`
        : "") +
      `<div class="cbg-layer" style="${rotate}background:${paint(bg)};opacity:${image ? (bg.image.tint ?? 0) : 1}"></div>` +
      (bg.grain ? `<div class="cbg-layer cbg-grain" style="background-image:${noise};opacity:${bg.grain}"></div>` : "");
  }

  const find = (id, list = []) => PRESETS.find((p) => p.id === id) || list.find((b) => b.id === id);

  // Again on every preview message: replaces the layer drawn before
  function applyToPage() {
    document.querySelector(".page-bg")?.remove();
    document.documentElement.classList.remove("has-custom-bg");
    const { selected, list = [] } = CONFIG.BACKGROUND || {};
    const bg = find(selected, list);
    if (!bg) return;
    const el = document.createElement("div");
    el.className = "page-bg";
    el.setAttribute("aria-hidden", "true");
    render(el, bg);
    document.body.prepend(el);
    document.documentElement.classList.add("has-custom-bg");
  }

  return { PATTERNS, PRESETS, PALETTES, migrate, render, find, applyToPage };
})();
