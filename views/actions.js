// Actions view: big buttons for CONFIG.ACTIONS (toggle lights, run scripts, ...).
addView({
  name: "actions",

  init() {
    byId("actionsTitle").textContent = i18n.actionsTitle;
    byId("actionsGrid").addEventListener("click", (e) => {
      const tile = e.target.closest(".action[data-id]");
      if (!tile) return;
      callAction(tile.dataset.id);
      if (isMomentary(tile.dataset.id)) {
        // No state to flip, so flash the tile as tap feedback instead.
        tile.classList.add("is-pressed");
        setTimeout(() => tile.classList.remove("is-pressed"), 400);
      }
    });
  },

  render() {
    const actions = CONFIG.ACTIONS || [];
    byId("actionsGrid").innerHTML = actions.length
      ? actions.map((action) => {
          const state = states[action.entity];
          const on = !isMomentary(action.entity) && state?.state === "on";
          const iconName = action.icon || defaultActionIcon(action.entity, state?.state);
          return `<button type="button" class="action tile ${on ? "is-on" : ""} ${state ? "" : "is-unavailable"}" data-id="${esc(action.entity)}">
            <span class="icon">${icon(iconName)}</span>
            <span class="label">${esc(action.label || nameOf(action.entity))}</span></button>`;
        }).join("")
      : `<div class="empty">${esc(i18n.noActions)}</div>`;
  },
});

// Icon shown when an action entry doesn't set its own `icon`.
function defaultActionIcon(id, state) {
  const domain = domainOf(id);
  if (domain === "lock") return state === "locked" ? "lock" : "unlock";
  if (domain === "light") return "bulb";
  if (isMomentary(id)) return "bolt";
  return "toggle";
}
