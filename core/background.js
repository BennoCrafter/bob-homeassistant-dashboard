// Custom backgrounds (CONFIG.BACKGROUND), made in the settings panel. Drawn
// by render() into any element: the kiosk's full-screen layer and the
// panel's previews use the same code. Christmas mode keeps its own night
// scene (style.css hides the custom layer under .winter).
//
// A background: { id, name, base, gradient: { type, angle, stops: [colour] },
//   blobs: [{ color, x, y, size }] (soft spots, in %), grain: 0-1,
//   grainSize: px, image: { url, blur: px, dim: 0-1, tint: 0-1 } | null }
//   With an image, the gradient and blobs lie over it at `tint` opacity.
const background = (() => {
  // Fine noise as an SVG turbulence tile; bigger grainSize = coarser
  const noise = (size) =>
    `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 40}" height="${size * 40}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${(0.9 / size).toFixed(3)}" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 1.4 -0.2"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`,
    )}")`;

  function paint(bg) {
    const { gradient = {}, blobs = [] } = bg;
    const stops = (gradient.stops || []).join(", ");
    const main =
      (gradient.stops || []).length < 2
        ? null
        : gradient.type === "radial"
          ? `radial-gradient(circle at 50% 35%, ${stops})`
          : `linear-gradient(${gradient.angle ?? 160}deg, ${stops})`;
    const spots = blobs.map((b) => `radial-gradient(circle at ${b.x}% ${b.y}%, ${b.color} 0%, transparent ${b.size}%)`);
    return [...spots, main].filter(Boolean).join(", ") || "none";
  }

  // Draws `bg` into `el` (made position: relative/absolute by the caller)
  function render(el, bg) {
    const image = bg.image?.url;
    el.classList.add("custom-bg");
    el.style.backgroundColor = bg.base || "#2a2420";
    el.innerHTML =
      (image
        ? `<div class="cbg-image" style="background-image:url('${encodeURI(image)}');filter:blur(${bg.image.blur || 0}px)"></div>` +
          `<div class="cbg-layer" style="background:rgba(0,0,0,${bg.image.dim || 0})"></div>`
        : "") +
      `<div class="cbg-layer" style="background:${paint(bg)};opacity:${image ? (bg.image.tint ?? 0) : 1}"></div>` +
      (bg.grain
        ? `<div class="cbg-layer cbg-grain" style="background-image:${noise(bg.grainSize || 1)};opacity:${bg.grain}"></div>`
        : "");
  }

  // The kiosk: the chosen background over the painted scene
  function applyToPage() {
    const { selected, list = [] } = CONFIG.BACKGROUND || {};
    const bg = list.find((b) => b.id === selected);
    if (!bg) return;
    const el = document.createElement("div");
    el.className = "page-bg";
    el.setAttribute("aria-hidden", "true");
    render(el, bg);
    document.body.prepend(el);
    document.documentElement.classList.add("has-custom-bg");
  }

  return { render, applyToPage };
})();
