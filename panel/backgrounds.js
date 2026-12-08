// The panel's background gallery and editor. Value: { selected: id or "" (the painted scene),
// list: [background] }, see core/background.js. The built-in presets aren't in the list: they're
// picked as they are, or duplicated to edit.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const T = () => panel.texts().bg;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const newId = () => Math.random().toString(36).slice(2, 10);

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

  // The painted scene's sky, sun and hills, as index.html draws them
  const SCENE = `<svg viewBox="0 0 960 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="960" height="480" fill="#14130c"/><circle cx="860" cy="30" r="170" fill="#b65b33"/><path d="M0,430 C160,410 320,446 480,428 C640,411 780,448 960,421 L960,480 L0,480 Z" fill="#20291a"/><path d="M0,465 C220,452 540,476 960,458 L960,480 L0,480 Z" fill="#283420"/></svg>`;

  const thumb = (bg, className = "bg-thumb") => {
    const node = el(`div.${className}`);
    if (bg) background.render(node, bg);
    else node.innerHTML = SCENE;
    return node;
  };

  // The real home screen on `bg` (Christmas mode off, or it would hide the background)
  const live = (bg) =>
    panel.livePreview({ config: () => ({ WINTER: false, BACKGROUND: { selected: bg.id, list: [bg] } }) });

  CONTROLS.backgrounds = (item, value, onChange) => {
    const state = clone(value?.list ? value : { selected: "", list: [] });
    state.list = state.list.map(background.migrate);
    const box = el("div.bg-control");
    // Every edit ends here; the change event tells the panel (unsaved bar) about it
    const emit = () => {
      onChange(clone(state));
      box.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const select = (id) => {
      state.selected = id;
      emit();
      draw();
    };
    const duplicate = (bg) => {
      const copy = { ...clone(bg), id: newId(), name: T().copyName(bg.name), image: null };
      state.list.push(copy);
      select(copy.id);
    };

    const tile = (bg) =>
      el(
        "button.bg-tile",
        {
          type: "button",
          className: `bg-tile${state.selected === (bg?.id || "") ? " active" : ""}`,
          onclick: () => select(bg?.id || ""),
        },
        thumb(bg),
        el("span", {}, bg ? bg.name : T().scene),
      );

    function draw() {
      const custom = state.list.find((b) => b.id === state.selected);
      const preset = background.PRESETS.find((b) => b.id === state.selected);
      box.replaceChildren(
        el("h3.bg-heading", {}, T().builtIn),
        el(
          "div.bg-gallery",
          {},
          tile(null),
          background.PRESETS.map((bg) => tile(bg)),
        ),
        el("h3.bg-heading", {}, T().yours),
        el(
          "div.bg-gallery",
          {},
          state.list.map((bg) => tile(bg)),
          el(
            "button.bg-tile",
            {
              type: "button",
              onclick: () => {
                const colors = background.PALETTES[state.list.length % background.PALETTES.length];
                state.list.push({
                  id: newId(),
                  name: T().newName(state.list.length + 1),
                  pattern: "glow",
                  colors: [...colors],
                  grain: 0.35,
                  softness: 0.6,
                  angle: 0,
                  image: null,
                });
                select(state.list.at(-1).id);
              },
            },
            el("div.bg-thumb.bg-new", {}, mdi("plus")),
            el("span", {}, T().new),
          ),
        ),
        custom ? editor(custom) : preset ? presetView(preset) : "",
      );
    }

    function presetView(bg) {
      return el(
        "div.bg-editor",
        {},
        el("div.bg-stage", {}, live(bg).el),
        el(
          "div.bg-fields",
          {},
          el("h3", {}, bg.name),
          el("p.help", {}, T().presetHelp),
          el("button.btn", { type: "button", onclick: () => duplicate(bg) }, mdi("content-copy"), T().duplicate),
        ),
      );
    }

    function editor(bg) {
      const preview = live(bg);
      const tint = () => preview.el.style.setProperty("--glow", bg.colors.at(-1));
      tint();
      // Sliders and colours repaint the preview only; structural edits redraw the editor
      const refresh = () => {
        preview.send();
        tint();
        patterns.replaceChildren(...patternChoices());
        emit();
      };
      // With an image: drag it in the preview to move its focus point, the wheel zooms
      if (bg.image) {
        const drag = el("div.bg-drag", { title: T().dragImage });
        drag.addEventListener("pointerdown", (e) => {
          drag.setPointerCapture(e.pointerId);
          let last = [e.clientX, e.clientY];
          const move = (ev) => {
            const { width, height } = drag.getBoundingClientRect();
            const zoom = bg.image.zoom || 1;
            // The image follows the pointer, so the focus moves the other way
            const clamp = (v) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
            bg.image.x = clamp((bg.image.x ?? 50) - ((ev.clientX - last[0]) / width) * (100 / zoom));
            bg.image.y = clamp((bg.image.y ?? 50) - ((ev.clientY - last[1]) / height) * (100 / zoom));
            last = [ev.clientX, ev.clientY];
            refresh();
          };
          const up = () => drag.removeEventListener("pointermove", move);
          drag.addEventListener("pointermove", move);
          drag.addEventListener("pointerup", up, { once: true });
          drag.addEventListener("pointercancel", up, { once: true });
        });
        drag.addEventListener(
          "wheel",
          (e) => {
            e.preventDefault();
            bg.image.zoom = Math.round(Math.max(1, Math.min(5, (bg.image.zoom || 1) - e.deltaY / 500)) * 100) / 100;
            refresh();
            zoomSlider.querySelector("input").value = bg.image.zoom;
          },
          { passive: false },
        );
        preview.el.append(drag);
      }
      const redraw = () => {
        emit();
        draw();
      };
      const slider = (icon, label, min, max, step, unit, value, set) =>
        el(
          "div.bg-slider",
          {},
          el("span.field-label", {}, mdi(icon), label),
          CONTROLS.range({ min, max, step, unit }, value, (v) => {
            set(v);
            refresh();
          }),
        );

      const patternChoices = () =>
        background.PATTERNS.map((pattern) =>
          el(
            "button.bg-pattern",
            {
              type: "button",
              className: `bg-pattern${bg.pattern === pattern ? " active" : ""}`,
              onclick: () => {
                bg.pattern = pattern;
                refresh();
              },
            },
            thumb({ ...bg, pattern, image: null }, "bg-pattern-thumb"),
            el("span", {}, T().patterns[pattern]),
          ),
        );
      const patterns = el("div.bg-patterns", {}, patternChoices());

      const colors = el(
        "div.bg-colors",
        {},
        bg.colors.map((c, i) =>
          el(
            "span.bg-color",
            {},
            el(
              "label.bg-swatch",
              { title: c, style: `background:${c}` },
              el("input", {
                type: "color",
                value: c,
                oninput: (e) => {
                  bg.colors[i] = e.target.value;
                  e.target.parentNode.style.background = e.target.value;
                  refresh();
                },
              }),
            ),
            bg.colors.length > 2 &&
              el(
                "button.bg-color-remove",
                { type: "button", title: T().removeColour, onclick: () => (bg.colors.splice(i, 1), redraw()) },
                mdi("close"),
              ),
          ),
        ),
        bg.colors.length < 5 &&
          el(
            "button.bg-swatch.bg-add",
            { type: "button", title: T().addColour, onclick: () => (bg.colors.push(bg.colors.at(-1)), redraw()) },
            mdi("plus"),
          ),
        el(
          "button.icon-btn.bg-dice",
          {
            type: "button",
            title: T().randomPalette,
            onclick: () => {
              const others = background.PALETTES.filter((p) => p.join() !== bg.colors.join());
              bg.colors = [...others[Math.floor(Math.random() * others.length)]];
              redraw();
            },
          },
          mdi("dice-5"),
        ),
      );

      let zoomSlider;
      const image = bg.image
        ? el(
            "div.bg-fields",
            {},
            (zoomSlider = slider(
              "magnify-plus-outline",
              T().zoom,
              1,
              5,
              0.05,
              "×",
              bg.image.zoom || 1,
              (v) => (bg.image.zoom = v),
            )),
            el("p.help", {}, T().dragImage),
            slider("blur", T().blur, 0, 40, 1, "px", bg.image.blur, (v) => (bg.image.blur = v)),
            slider("brightness-4", T().darken, 0, 0.9, 0.01, "", bg.image.dim, (v) => (bg.image.dim = v)),
            slider("palette", T().tint, 0, 1, 0.01, "", bg.image.tint ?? 0, (v) => (bg.image.tint = v)),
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
              },
            }),
          );

      const fields = el(
        "div.bg-fields",
        {},
        el(
          "label.field",
          {},
          el("span.field-label", {}, T().name),
          CONTROLS.text({}, bg.name, (v) => ((bg.name = v), emit())),
        ),
        el("div", {}, el("span.field-label", {}, T().pattern), patterns),
        el("div", {}, el("span.field-label", {}, T().colours), colors),
        slider("grain", T().grain, 0, 1, 0.01, "", bg.grain, (v) => (bg.grain = v)),
        slider("blur-radial", T().softness, 0, 1, 0.01, "", bg.softness, (v) => (bg.softness = v)),
        slider("rotate-right", T().angle, -180, 180, 5, "°", bg.angle, (v) => (bg.angle = v)),
        el("div", {}, el("span.field-label", {}, T().image), image),
        el(
          "div.bg-actions",
          {},
          el("button.btn", { type: "button", onclick: () => duplicate(bg) }, mdi("content-copy"), T().duplicate),
          el(
            "button.btn",
            {
              type: "button",
              onclick: async (e) => {
                const sure = await panel.modal(T().confirmDelete(bg.name), {
                  ok: T().delete,
                  cancel: panel.texts().cancel,
                });
                if (!sure) return;
                await panel.leave(e.target.closest(".bg-editor"));
                removeFile(bg.image?.url);
                state.list = state.list.filter((b) => b !== bg);
                select("");
              },
            },
            mdi("delete"),
            T().delete,
          ),
        ),
      );
      return el("div.bg-editor", {}, el("div.bg-stage", {}, preview.el), fields);
    }

    draw();
    return box;
  };

  // Christmas mode's scene (CONFIG.WINTER_SCENE, core/scenes.js): the classic night, each painting, or
  // a different one every day. Hovering a tile shows it in the group's preview.
  const NIGHT = SCENE.replace('fill="#14130c"', 'fill="#172233"')
    .replace('fill="#b65b33"', 'fill="#cfd8e6"')
    .replace('fill="#20291a"', 'fill="#27344a"')
    .replace('fill="#283420"', 'fill="#303f57"');
  CONTROLS.scenes = (item, value, onChange) => {
    const box = el("div.bg-gallery");
    const names = () => panel.texts().settings[item.key].options;
    const hover = (option) =>
      box.dispatchEvent(
        new CustomEvent("preview-hover", { bubbles: true, detail: option && { key: item.key, option } }),
      );
    const tile = (id, picture) => {
      const node = el("div.bg-thumb", {}, picture);
      return el(
        "button.bg-tile",
        {
          type: "button",
          className: `bg-tile${value === id ? " active" : ""}`,
          onclick: () => {
            value = id;
            onChange(id);
            draw();
          },
          onmouseenter: () => hover(id),
          onmouseleave: () => hover(null),
        },
        node,
        el("span", {}, names()[id]),
      );
    };
    function draw() {
      const thumb = el("span");
      thumb.innerHTML = NIGHT;
      box.replaceChildren(
        tile("classic", thumb.firstChild),
        ...scenes.LIST.map((s) =>
          tile(s.id, el("img.scene-thumb", { src: scenes.url(s.id), alt: "", loading: "lazy" })),
        ),
        tile("rotate", mdi("shuffle-variant")),
      );
    }
    draw();
    return box;
  };

  // CONFIG.WINTER_FX: one card per overlay ({ SMOKE, FLICKER, AURORA, STARS }), a switch on each
  const EFFECT_ICONS = { SMOKE: "weather-fog", FLICKER: "candle", AURORA: "aurora", STARS: "star-four-points" };
  CONTROLS.effects = (item, value, onChange) => {
    const state = { ...item.default, ...value };
    const items = () => panel.texts().settings[item.key].items;
    return el(
      "div.effect-grid",
      {},
      Object.keys(item.default).map((key) =>
        el(
          "label.effect-card",
          {},
          mdi(EFFECT_ICONS[key] || "auto-fix"),
          el("span.effect-text", {}, el("strong", {}, items()[key].label), el("span.help", {}, items()[key].help)),
          CONTROLS.toggle({}, state[key], (on) => {
            state[key] = on;
            onChange({ ...state });
          }),
        ),
      ),
    );
  };
})();
