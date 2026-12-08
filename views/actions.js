// Actions view: big buttons for CONFIG.ACTIONS (toggle lights, run scripts, ...).
(() => {
  const { byId, esc, icon } = ui;

  dash.addView({
    name: "actions",

    template: {
      view: `
        <div class="panel glass">
          <h2 id="actionsTitle"></h2>
          <div class="grid" id="actionsGrid"></div>
        </div>`,
    },

    init() {
      byId("actionsTitle").textContent = this.t.title;
      byId("actionsGrid").addEventListener("click", (e) => {
        const tile = e.target.closest(".action[data-id]");
        if (!tile) return;
        const id = tile.dataset.id;
        ha.callService(entities.domainOf(id), entities.actionService(id), id);
        if (entities.isMomentary(id)) {
          // No state to flip, so flash the tile as tap feedback instead.
          tile.classList.add("is-pressed");
          setTimeout(() => tile.classList.remove("is-pressed"), 400);
        }
      });
    },

    render() {
      const actions = (ha.isDemo() ? demo.actions() : CONFIG.ACTIONS) || [];
      byId("actionsGrid").innerHTML = actions.length
        ? actions
            .map((action) => {
              const state = ha.states[action.entity];
              const on = !entities.isMomentary(action.entity) && entities.isActive(state);
              const cover = entities.domainOf(action.entity) === "cover" && state && this.t.cover[state.state];
              const iconName = action.icon || defaultActionIcon(action.entity, state?.state);
              return `<button type="button" class="action tile ${on ? "is-on" : ""} ${state ? "" : "is-unavailable"}" data-id="${esc(action.entity)}">
              <span class="icon">${icon(iconName)}</span>
              <span class="label">${esc(action.label || entities.nameOf(action.entity))}</span>${
                cover ? `<span class="state">${esc(cover)}</span>` : ""
              }</button>`;
            })
            .join("")
        : `<div class="empty">${esc(this.t.noActions)}</div>`;
    },
  });

  // Icon shown when an action entry doesn't set its own `icon`.
  function defaultActionIcon(id, state) {
    const domain = entities.domainOf(id);
    if (domain === "lock") return state === "locked" ? "lock" : "unlock";
    if (domain === "light") return "bulb";
    if (domain === "cover") {
      const open = state === "open" || state === "opening";
      if (ha.states[id]?.attributes?.device_class === "garage") return open ? "garage-open" : "garage";
      return open ? "window-shutter-open" : "window-shutter";
    }
    if (entities.isMomentary(id)) return "bolt";
    return "toggle";
  }
})();
