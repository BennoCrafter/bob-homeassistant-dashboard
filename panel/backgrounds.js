// The panel's background gallery and editor. Value: { selected: id or ""
// (the painted scene), list: [background] }, see core/background.js.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const T = () => panel.texts().bg;
  const clone = (value) => JSON.parse(JSON.stringify(value));

  // Starting points for "New": a base colour, two gradient stops, three blobs
  const PALETTES = [
    ["#1d2438", "#2b3a67", "#0f1424", ["#7c5cff", "#ff7aa8", "#38bdf8"]],
    ["#2a2420", "#c9a992", "#2a2420", ["#f0a64a", "#b65b33", "#7fc79a"]],
    ["#0f1f1a", "#1f4d3f", "#0b1512", ["#5eead4", "#a3e635", "#22d3ee"]],
    ["#2a1430", "#6b2d5c", "#1a0d1f", ["#fb7185", "#f59e0b", "#c084fc"]],
  ];
  function newBackground(n) {
    const [base, from, to, spots] = PALETTES[n % PALETTES.length];
    return {
      id: Math.random().toString(36).slice(2, 10),
      name: T().newName(n + 1),
      base,
      gradient: { type: "linear", angle: 160, stops: [from, to] },
      blobs: spots.map((color, i) => ({ color, x: [20, 80, 45][i], y: [25, 30, 85][i], size: 45 })),
      grain: 0.25,
      grainSize: 1,
      image: null,
    };
  }

  // Scaled to fit 2560 px and re-encoded, WebP where the browser can
  async function upload(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement("canvas"), {
      width: Math.round(bitmap.width * scale),
      height: Math.round(bitmap.height * scale),
    });
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    if (blob?.type !== "image/webp") blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    const res = await fetch("api/backgrounds", {
      method: "POST",
      headers: { "Content-Type": blob.type, "X-Dashboard": "1" },
      body: blob,
    });
    if (!res.ok) throw new Error(res.status);
    return (await res.json()).url;
  }
  // shortcut: an image uploaded but never saved stays in data/backgrounds; sweep on save if it piles up
  const removeFile = (url) =>
    url && fetch(`api/backgrounds/${url.split("/").pop()}`, { method: "DELETE", headers: { "X-Dashboard": "1" } });

  CONTROLS.backgrounds = (item, value, onChange) => {
    const state = clone(value?.list ? value : { selected: "", list: [] });
    const box = el("div.bg-control");
    const emit = () => onChange(clone(state));

    function tile(bg) {
      const thumb = el("div.bg-thumb");
      if (bg) background.render(thumb, bg);
      else thumb.classList.add("bg-scene");
      return el(
        "button.bg-tile",
        {
          type: "button",
          className: `bg-tile${state.selected === (bg?.id || "") ? " active" : ""}`,
          onclick: () => {
            state.selected = bg?.id || "";
            emit();
            draw();
          },
        },
        thumb,
        el("span", {}, bg ? bg.name : T().scene),
      );
    }

    function draw() {
      const bg = state.list.find((b) => b.id === state.selected);
      box.replaceChildren(
        el(
          "div.bg-gallery",
          {},
          tile(null),
          state.list.map(tile),
          el(
            "button.bg-tile",
            {
              type: "button",
              onclick: () => {
                const created = newBackground(state.list.length);
                state.list.push(created);
                state.selected = created.id;
                emit();
                draw();
              },
            },
            el("div.bg-thumb.bg-new", {}, mdi("plus")),
            el("span", {}, T().new),
          ),
        ),
        bg ? editor(bg) : "",
      );
    }

    function editor(bg) {
      const preview = el("div.bg-preview");
      const refresh = () => {
        background.render(preview, bg);
        emit();
      };
      const redraw = () => {
        emit();
        draw();
      };
      const field = (label, ...controls) => el("div", {}, el("span.field-label", {}, label), ...controls);
      const range = (min, max, step, unit, value, set) =>
        CONTROLS.range({ min, max, step, unit }, value, (v) => {
          set(v);
          refresh();
        });
      const color = (value, set) =>
        CONTROLS.color({}, value, (v) => {
          set(v);
          refresh();
        });
      background.render(preview, bg);
      const g = bg.gradient;

      const fields = el(
        "div.bg-fields",
        {},
        field(
          T().name,
          CONTROLS.text({}, bg.name, (v) => ((bg.name = v), emit())),
        ),
        field(
          T().base,
          color(bg.base, (v) => (bg.base = v)),
        ),
        field(
          T().gradient,
          CONTROLS.select(
            { options: ["linear", "radial"], labels: { linear: T().linear, radial: T().radial } },
            g.type,
            (v) => ((g.type = v), redraw()),
          ),
        ),
        g.type === "linear" &&
          field(
            T().angle,
            range(0, 360, 1, "°", g.angle, (v) => (g.angle = v)),
          ),
        field(
          T().colours,
          el(
            "div.stops",
            {},
            g.stops.map((stop, i) =>
              el(
                "span.with-unit",
                {},
                color(stop, (v) => (g.stops[i] = v)),
                g.stops.length > 2 &&
                  el(
                    "button.icon-btn",
                    { type: "button", title: T().removeColour, onclick: () => (g.stops.splice(i, 1), redraw()) },
                    mdi("close"),
                  ),
              ),
            ),
            g.stops.length < 5 &&
              el(
                "button.icon-btn",
                { type: "button", title: T().addColour, onclick: () => (g.stops.push(g.stops.at(-1)), redraw()) },
                mdi("plus"),
              ),
          ),
        ),
        field(
          T().spots,
          ...bg.blobs.map((b, i) =>
            el(
              "div.blob",
              {},
              color(b.color, (v) => (b.color = v)),
              el(
                "div.ranges",
                {},
                range(0, 100, 1, "% x", b.x, (v) => (b.x = v)),
                range(0, 100, 1, "% y", b.y, (v) => (b.y = v)),
                range(5, 100, 1, "% size", b.size, (v) => (b.size = v)),
              ),
              el(
                "button.icon-btn",
                { type: "button", title: T().removeSpot, onclick: () => (bg.blobs.splice(i, 1), redraw()) },
                mdi("delete"),
              ),
            ),
          ),
          el(
            "button.btn",
            {
              type: "button",
              onclick: () => {
                bg.blobs.push({
                  color: "#ffffff",
                  x: Math.round(Math.random() * 100),
                  y: Math.round(Math.random() * 100),
                  size: 40,
                });
                redraw();
              },
            },
            mdi("plus"),
            T().addSpot,
          ),
        ),
        field(
          T().grain,
          range(0, 1, 0.01, "", bg.grain, (v) => (bg.grain = v)),
        ),
        field(
          T().grainSize,
          range(0.5, 4, 0.1, "px", bg.grainSize, (v) => (bg.grainSize = v)),
        ),
        field(
          T().image,
          bg.image
            ? el(
                "div.bg-fields",
                {},
                field(
                  T().blur,
                  range(0, 40, 1, "px", bg.image.blur, (v) => (bg.image.blur = v)),
                ),
                field(
                  T().darken,
                  range(0, 0.9, 0.01, "", bg.image.dim, (v) => (bg.image.dim = v)),
                ),
                field(
                  T().tint,
                  range(0, 1, 0.01, "", bg.image.tint ?? 0, (v) => (bg.image.tint = v)),
                ),
                el(
                  "button.btn",
                  { type: "button", onclick: () => (removeFile(bg.image.url), (bg.image = null), redraw()) },
                  mdi("image-remove"),
                  T().removeImage,
                ),
              )
            : el(
                "label.btn",
                {},
                mdi("image-plus"),
                T().upload,
                el("input", {
                  type: "file",
                  accept: "image/*",
                  hidden: true,
                  onchange: async (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    e.target.closest("label").append(" …");
                    try {
                      bg.image = { url: await upload(file), blur: 0, dim: 0.25, tint: 0 };
                    } catch (error) {
                      panel.modal(T().uploadFailed(error.message));
                    }
                    redraw();
                    box.dispatchEvent(new Event("change", { bubbles: true })); // like any finished edit
                  },
                }),
              ),
        ),
        el(
          "div.bg-actions",
          {},
          el(
            "button.btn",
            {
              type: "button",
              onclick: () => {
                const copy = {
                  ...clone(bg),
                  id: Math.random().toString(36).slice(2, 10),
                  name: T().copyName(bg.name),
                  image: null,
                };
                state.list.push(copy);
                state.selected = copy.id;
                redraw();
              },
            },
            mdi("content-copy"),
            T().duplicate,
          ),
          el(
            "button.btn",
            {
              type: "button",
              onclick: async () => {
                const sure = await panel.modal(T().confirmDelete(bg.name), {
                  ok: T().delete,
                  cancel: panel.texts().cancel,
                });
                if (!sure) return;
                removeFile(bg.image?.url);
                state.list = state.list.filter((b) => b !== bg);
                state.selected = "";
                redraw();
                box.dispatchEvent(new Event("change", { bubbles: true })); // after the click's own check
              },
            },
            mdi("delete"),
            T().delete,
          ),
        ),
      );
      return el("div.bg-editor", {}, preview, fields);
    }

    draw();
    return box;
  };
})();
