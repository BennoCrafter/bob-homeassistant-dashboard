// Option cards: a choice shown as small sketches of what each option looks like (meta.type "cards").
(() => {
  const { CONTROLS, el } = panel;

  // Sketch building blocks on a 120×80 canvas; open sensors are orange, closed ones grey.
  const tile = (x, y, w, h, open) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${open ? "#f0a64a" : "rgba(255,255,255,.22)"}"/>`;
  const line = (x, y, w, o = 0.5) =>
    `<rect x="${x}" y="${y}" width="${w}" height="4" rx="2" fill="rgba(255,255,255,${o})"/>`;
  const svg = (body) => `<svg viewBox="0 0 120 80" aria-hidden="true">${body}</svg>`;

  const SKETCHES = {
    SENSOR_LAYOUT: {
      wide: svg(
        tile(8, 8, 50, 26, true) +
          tile(62, 8, 50, 26, true) +
          [0, 1, 2].map((i) => tile(8 + i * 36, 40, 32, 14) + tile(8 + i * 36, 58, 32, 14)).join(""),
      ),
      grid: svg(
        [0, 1, 2]
          .map(
            (i) =>
              tile(8 + i * 36, 8, 32, 20, i === 0) +
              tile(8 + i * 36, 32, 32, 20, i === 2) +
              tile(8 + i * 36, 56, 32, 16),
          )
          .join(""),
      ),
      flow: svg(
        tile(8, 8, 46, 18, true) +
          tile(58, 8, 30, 18) +
          tile(92, 8, 20, 18) +
          tile(8, 30, 26, 18) +
          tile(38, 30, 50, 18, true) +
          tile(8, 52, 38, 18) +
          tile(50, 52, 26, 18),
      ),
    },
    BADGE_STYLE: {
      list: svg(
        `<rect x="20" y="8" width="80" height="64" rx="8" fill="rgba(255,255,255,.12)"/>` +
          `<text x="32" y="38" font-size="22" font-weight="700" fill="#f0a64a">2</text>` +
          line(32, 48, 50) +
          line(32, 58, 38),
      ),
      compact: svg(
        `<rect x="14" y="24" width="86" height="32" rx="16" fill="rgba(255,255,255,.12)"/>` +
          `<circle cx="30" cy="40" r="7" fill="#f0a64a"/>` +
          line(44, 38, 40, 0.7) +
          `<circle cx="98" cy="26" r="9" fill="#f0a64a"/><text x="94.5" y="30" font-size="11" font-weight="700" fill="#1d1a18">2</text>`,
      ),
    },
  };

  // Value: one of item.options. Labels come from the setting's texts, like a select's.
  CONTROLS.cards = (item, value, onChange) => {
    const labels = panel.texts().settings[item.key]?.options || {};
    const box = el("div.cards", { role: "radiogroup" });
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
              onclick: () => {
                value = option;
                onChange(option);
                draw();
              },
              innerHTML: SKETCHES[item.key]?.[option] || "",
            },
            el("span", {}, labels[option] ?? option),
          ),
        ),
      );
    draw();
    return box;
  };
})();
