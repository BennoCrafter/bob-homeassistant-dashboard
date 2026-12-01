// The start screen editor (meta.type "home"): the home view's items in a list to drag into order,
// each with show/hide, size and alignment, beside a live preview of the dashboard that gets every
// change by postMessage (views/home.js), saved or not.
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

  // A row of icon buttons that picks one value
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
    const layout = normalize(clone(value));
    const frame = el("iframe.home-frame", { src: "./?view=home&preview=1", title: T().preview, tabindex: -1 });
    const send = () => frame.contentWindow?.postMessage({ type: "home-layout", layout }, location.origin);
    frame.addEventListener("load", () => setTimeout(send, 300)); // after dash.start() has run
    const stage = el("div.home-stage", {}, frame);
    // The frame is a 1280×800 screen scaled to the stage's width
    new ResizeObserver(() => stage.style.setProperty("--scale", stage.clientWidth / 1280)).observe(stage);

    const list = el("div.home-items");
    const box = el(
      "div.home-editor",
      {},
      el("div.home-controls", {}, el("span.field-label", {}, T().position), el("div.home-position"), list),
      stage,
    );
    const update = () => {
      onChange(clone(layout));
      send();
      box.dispatchEvent(new Event("change", { bubbles: true }));
      draw();
    };

    let dragged = null; // index of the row being dragged
    function draw() {
      box.querySelector(".home-position").replaceChildren(
        segmented(
          ["auto", "top", "center", "bottom"].map((p) => [p, null, T().positions[p]]),
          layout.position,
          (p) => ((layout.position = p), update()),
        ),
      );
      list.replaceChildren(
        ...layout.items.map((entry, i) => {
          const row = el(
            "div.home-item",
            {
              className: `home-item${entry.show ? "" : " off"}`,
              ondragstart: (e) => {
                dragged = i;
                e.dataTransfer.effectAllowed = "move";
                row.classList.add("dragging");
              },
              ondragend: () => {
                row.draggable = false;
                dragged = null;
                update();
              },
              ondragover: (e) => {
                if (dragged === null || dragged === i) return;
                e.preventDefault();
                // Live reorder while dragging over another row
                layout.items.splice(i, 0, layout.items.splice(dragged, 1)[0]);
                dragged = i;
                draw();
                list.children[i].classList.add("dragging");
              },
            },
            // Only the handle starts a drag, so the size slider still slides
            el(
              "span.home-handle",
              { title: T().drag, onpointerdown: () => (row.draggable = true) },
              mdi("drag-vertical"),
            ),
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
                send(); // just the preview: the slider keeps its place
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
          );
          return row;
        }),
      );
    }
    draw();
    return box;
  };
})();
