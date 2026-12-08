// Speakers in the panel: one preview button, used by
//   "speaker": a media_player picker plus Probehören (meta.volumeKey, meta.sound(values) -> { media, type, shuffle }),
//   "volume":  a slider and a percent field (value 0–1) that also turns a playing preview up or down,
//   "media":   a link field (in a list row) plus ▶ for that link (meta.playerKey, meta.volumeKey).
// Plays through the panel's own Home Assistant connection (ha.play), unsaved values included.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const T = () => panel.texts().speaker;
  const PREVIEW_SECONDS = 10;

  // The one preview playing: { player, stop() }. A new one ends it first.
  let current = null;
  addEventListener("pagehide", () => current?.stop());

  // A button that plays what play() returns ({ player, volume, media, ... }) for PREVIEW_SECONDS:
  // a spinner while Home Assistant takes it, then Stop with the seconds left.
  function previewButton(what, { compact = false } = {}) {
    const note = el("span.help.preview-note");
    const button = el("button.btn.preview-btn", { type: "button" });
    let timer = null;
    const show = (state, seconds) => {
      button.dataset.state = state;
      button.disabled = state === "loading";
      const label = { idle: T().play, loading: T().loading, playing: T().stop(seconds) }[state];
      const icon = { idle: "play", loading: "loading", playing: "stop" }[state];
      button.replaceChildren(mdi(icon), compact ? "" : label);
      button.title = label;
    };
    function stop(callHA = true) {
      clearInterval(timer);
      if (callHA && current?.button === button) ha.callService("media_player", "media_stop", current.player);
      if (current?.button === button) current = null;
      show("idle");
    }
    button.addEventListener("click", async () => {
      if (button.dataset.state === "playing") return stop();
      current?.stop();
      note.textContent = "";
      const options = await what();
      if (!options?.player || !options.media) return (note.textContent = T().missing);
      show("loading");
      try {
        const tooSlow = new Promise((_, reject) => setTimeout(() => reject(new Error(T().noAnswer)), 30000));
        await Promise.race([ha.play(options.player, options), tooSlow]);
      } catch (error) {
        show("idle");
        return (note.textContent = `${T().failed} ${error?.message || ""}`.trim());
      }
      current = { button, player: options.player, stop };
      let left = PREVIEW_SECONDS;
      show("playing", left);
      timer = setInterval(() => (--left > 0 ? show("playing", left) : stop()), 1000);
    });
    show("idle");
    return [button, note];
  }

  CONTROLS.speaker = (item, value, onChange) => {
    // Without Home Assistant there's no speaker to pick or play on (demo mode has none either)
    if (!CONFIG.TOKEN) {
      const input = CONTROLS.entity(item, value, onChange);
      input.disabled = true;
      return el(
        "div.speaker-field.no-ha-speaker",
        {},
        input,
        el("span.help", {}, mdi("lan-disconnect"), " ", T().noHA),
        el("button.btn", { type: "button", onclick: () => panel.openWizard("connection") }, panel.texts().noHASetUp),
      );
    }
    const preview = previewButton(async () => {
      const values = panel.values();
      return { player: values[item.key], volume: values[item.volumeKey], ...(await item.sound(values)) };
    });
    return el("div.speaker-field", {}, CONTROLS.entity(item, value, onChange), ...preview);
  };

  // Shown and typed in percent (any whole number, e.g. 32 %), saved as 0–1
  CONTROLS.volume = (item, value, onChange) => {
    const percent = Math.round((value ?? 0) * 100);
    const set = (p) => {
      p = Math.min(100, Math.max(0, Math.round(p)));
      slider.value = number.value = p;
      onChange(p / 100);
      if (current) ha.callService("media_player", "volume_set", current.player, { volume_level: p / 100 });
    };
    const slider = el("input.range", {
      type: "range",
      min: 0,
      max: 100,
      step: 1,
      value: percent,
      oninput: (e) => set(+e.target.value),
    });
    const number = el("input.input.num.percent", {
      type: "number",
      min: 0,
      max: 100,
      step: 1,
      value: percent,
      oninput: (e) => e.target.value !== "" && set(+e.target.value),
    });
    return el("span.with-unit", {}, slider, number, el("span.unit", {}, "%"));
  };

  CONTROLS.media = (item, value, onChange) => {
    const [button, note] = previewButton(
      () => {
        const values = panel.values();
        return { player: values[item.playerKey], volume: values[item.volumeKey], media: input.value.trim() };
      },
      { compact: true },
    );
    const input = CONTROLS.text(item, value, onChange);
    return el("span.media-field", {}, input, button, note);
  };
})();
