// A live preview: the real dashboard (?preview=1) in a frame scaled to fit, shown with the panel's
// unsaved settings. config() gives the CONFIG keys to show; send() after every change, load(extra)
// to reload it with more link options (e.g. "&demo=1&open=3" for sample sensors).
(() => {
  const { el } = panel;

  panel.livePreview = ({ view = "home", config }) => {
    const frame = el("iframe.live-frame", { title: panel.texts().livePreview, tabindex: -1 });
    const stage = el("div.live-stage", {}, frame, el("span.live-label", {}, panel.texts().livePreview));
    const send = () => frame.contentWindow?.postMessage({ type: "preview", config: config() }, location.origin);
    frame.addEventListener("load", send); // dash.start() has run by then
    const load = (extra = "") => (frame.src = `./?view=${view}&preview=1${extra}`);
    load();
    // The frame is a 1280×800 screen scaled to the stage's width
    new ResizeObserver(() => stage.style.setProperty("--scale", stage.clientWidth / 1280)).observe(stage);
    return { el: stage, send, load };
  };
})();
