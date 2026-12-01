// The start screen editor (meta.type "home"): the home view's items in a list to drag into order,
// each with show/hide, size and alignment, beside a live preview that shows every change at once.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const T = () => panel.texts().home;
  const ICONS = {
    clock: "clock-outline",
    date: "calendar",
    alarm: "alarm",
    weather: "weather-partly-cloudy",
    badge: "door-open",
  };
  const clone = (value) => JSON.parse(JSON.stringify(value));

  // Every known item exactly once, in the saved order
  function normalize(layout) {
    const items = (layout?.items || []).filter((i) => ICONS[i.id]);
    for (const id of Object.keys(ICONS))
      if (!items.some((i) => i.id === id)) items.push({ id, show: true, size: 1, align: "center" });
    return { position: layout?.position || "auto", items };
  }

  // A row of buttons that picks one value
  const segmented = (options, value, onPick) =>
    el(
      "div.segmented",
      { role: "radiogroup" },
      options.map(([option, icon, label]) =>
        el(
          "button",
          {
            type: "button",
            role: "radio",
            title: label,
            "aria-checked": option === value,
            className: option === value ? "on" : "",
            onclick: () => onPick(option),
          },
          icon ? mdi(icon) : label,
        ),
      ),
    );

  CONTROLS.home = (item, value, onChange) => {
    let layout = normalize(clone(value));
    const preview = panel.livePreview({ config: () => ({ HOME_LAYOUT: layout }) });
    // Sample data for the preview only: open sensors and a set alarm (both need demo mode)
    const sample = { open: "real", alarm: false };
    const reload = () => {
      const demo = sample.open !== "real" || sample.alarm;
      preview.load(
        (demo ? "&demo=1" : "") +
          (sample.open !== "real" ? `&sensors=4&open=${sample.open}` : "") +
          (sample.alarm ? "&alarm=07:30" : ""),
      );
    };
    const samples = el("div.live-samples");
    const list = el("div.home-items");
    const position = el("div.home-position");
    const box = el(
      "div.home-editor",
      {},
      el(
        "div.home-controls",
        {},
        el("span.field-label", {}, T().position),
        position,
        list,
        el(
          "button.btn.home-reset",
          {
            type: "button",
            onclick: async () => {
              if (!(await panel.modal(T().confirmReset, { ok: T().reset, cancel: panel.texts().cancel }))) return;
              layout = normalize(clone(item.default));
              update();
            },
          },
          mdi("restore"),
          T().reset,
        ),
      ),
      el("div.home-preview", {}, samples, preview.el),
    );
    const update = () => {
      onChange(clone(layout));
      preview.send();
      box.dispatchEvent(new Event("change", { bubbles: true }));
      draw();
    };

    // Drag by the handle: the row follows the pointer, the others glide aside, the drop reorders
    function startDrag(e, index) {
      e.preventDefault();
      const rows = [...list.children];
      const row = rows[index];
      const step = row.offsetHeight + parseFloat(getComputedStyle(list).rowGap || 6);
      const startY = e.clientY;
      let target = index;
      row.classList.add("lifted");
      row.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dy = ev.clientY - startY;
        row.style.transform = `translateY(${dy}px)`;
        target = Math.max(0, Math.min(rows.length - 1, index + Math.round(dy / step)));
        rows.forEach((other, i) => {
          if (other === row) return;
          const shift = i > index && i <= target ? -step : i < index && i >= target ? step : 0;
          other.style.transform = shift ? `translateY(${shift}px)` : "";
        });
      };
      const drop = () => {
        row.removeEventListener("pointermove", move);
        row.removeEventListener("pointerup", drop);
        row.removeEventListener("pointercancel", drop);
        if (target !== index) layout.items.splice(target, 0, layout.items.splice(index, 1)[0]);
        update();
      };
      row.addEventListener("pointermove", move);
      row.addEventListener("pointerup", drop);
      row.addEventListener("pointercancel", drop);
    }

    function draw() {
      position.replaceChildren(
        segmented(
          ["auto", "top", "center", "bottom"].map((p) => [p, null, T().positions[p]]),
          layout.position,
          (p) => ((layout.position = p), update()),
        ),
      );
      samples.replaceChildren(
        el("span.field-label", {}, T().sampleSensors),
        segmented(
          ["real", "0", "1", "3"].map((n) => [n, null, T().samples[n]]),
          sample.open,
          (n) => ((sample.open = n), reload(), draw()),
        ),
        el(
          "label.switch-label",
          {},
          el(
            "span.switch",
            {},
            el("input", {
              type: "checkbox",
              checked: sample.alarm,
              onchange: (e) => ((sample.alarm = e.target.checked), reload()),
            }),
            el("span"),
          ),
          T().sampleAlarm,
        ),
      );
      list.replaceChildren(
        ...layout.items.map((entry, i) =>
          el(
            "div.home-item",
            { className: `home-item${entry.show ? "" : " off"}` },
            el("span.home-handle", { title: T().drag, onpointerdown: (e) => startDrag(e, i) }, mdi("drag-vertical")),
            el("span.home-name", {}, mdi(ICONS[entry.id]), T().items[entry.id]),
            el(
              "label.switch",
              { title: T().show },
              el("input", {
                type: "checkbox",
                checked: entry.show,
                onchange: (e) => ((entry.show = e.target.checked), update()),
              }),
              el("span"),
            ),
            el(
              "div.home-size",
              {},
              CONTROLS.range({ min: 0.5, max: 1.6, step: 0.05, unit: "×" }, entry.size, (v) => {
                entry.size = v;
                onChange(clone(layout));
                preview.send(); // the slider stays as it is: no redraw under the mouse
              }),
            ),
            segmented(
              [
                ["left", "format-align-left", T().left],
                ["center", "format-align-center", T().center],
                ["right", "format-align-right", T().right],
              ],
              entry.align,
              (a) => ((entry.align = a), update()),
            ),
          ),
        ),
      );
    }
    draw();
    return box;
  };
})();
