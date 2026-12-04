// The alarm volume (meta.type "alarmVolume"): the slider, and a button that plays the alarm's sound on
// the chosen speaker at that volume for a few seconds (server.py's /api/alarm/preview), unsaved values too.
(() => {
  const { CONTROLS, el, mdi } = panel;
  const T = () => panel.texts().alarmPreview;
  const send = (path) => {
    const values = panel.values();
    const body = Object.fromEntries(["ALARM.PLAYER", "ALARM.VOLUME", "ALARM.SOUNDS"].map((k) => [k, values[k]]));
    return fetch(`api/alarm/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
      body: JSON.stringify(body),
    }).then(async (res) => ({ ok: res.ok, ...(await res.json().catch(() => ({}))) }));
  };

  CONTROLS.alarmVolume = (item, value, onChange) => {
    let timer = null;
    const note = el("span.help");
    const button = el("button.btn", { type: "button" });
    const playing = (on) => {
      clearTimeout(timer);
      button.replaceChildren(mdi(on ? "stop" : "play"), on ? T().stop : T().play);
      button.dataset.playing = on ? "1" : "";
    };
    button.addEventListener("click", async () => {
      if (button.dataset.playing) return send("preview/stop").then(() => playing(false));
      note.textContent = "";
      const res = await send("preview");
      if (!res.ok) return (note.textContent = res.error || T().failed);
      playing(true);
      timer = setTimeout(() => playing(false), res.seconds * 1000);
    });
    playing(false);
    return el("div.link-out", {}, CONTROLS.range(item, value, onChange), button, note);
  };
})();
