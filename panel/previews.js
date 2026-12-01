// Option cards (meta.type "cards"): a choice shown as large labelled buttons. Hovering one tells a
// live preview around them to show that option (a "preview-hover" event, see panel.js withPreview).
(() => {
  const { CONTROLS, el } = panel;

  // Value: one of item.options. Labels come from the setting's texts, like a select's.
  CONTROLS.cards = (item, value, onChange) => {
    const labels = panel.texts().settings[item.key]?.options || {};
    const box = el("div.cards", { role: "radiogroup" });
    const hover = (option) =>
      box.dispatchEvent(
        new CustomEvent("preview-hover", { bubbles: true, detail: option === null ? null : { key: item.key, option } }),
      );
    box.addEventListener("mouseleave", () => hover(null));
    const draw = () =>
      box.replaceChildren(
        ...item.options.map((option) =>
          el(
            "button.card",
            {
              type: "button",
              role: "radio",
              "aria-checked": option === value,
              className: `card${option === value ? " selected" : ""}`,
              onmouseenter: () => hover(option),
              onclick: () => {
                value = option;
                onChange(option);
                draw();
              },
            },
            el("span", {}, labels[option] ?? option),
          ),
        ),
      );
    draw();
    return box;
  };
})();
