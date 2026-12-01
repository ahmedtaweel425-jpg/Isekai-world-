// ================================================================================================
// Expansion Update 8 · Collapsible top-right HUD toolbar.
// Every HUD icon moves into one sliding row behind a single ☰ toggle (collapsed by default).
// The pause-menu button inside the row becomes ⏸ so the two never get confused. Built last,
// after every other module has added its buttons.
// ================================================================================================
export class HudToolbar {
  constructor(game) {
    const bar = document.querySelector('#ui-root .hud-buttons'); if (!bar) return;
    const items = document.createElement('div'); items.className = 'hud-items';
    while (bar.firstChild) items.appendChild(bar.firstChild);
    bar.appendChild(items);
    const menu = items.querySelector('[data-a="menu"]'); if (menu) { menu.textContent = '⏸'; menu.title = 'Pause menu (Esc)'; }
    const tog = document.createElement('button'); tog.className = 'btn hud-toggle'; tog.textContent = '☰'; tog.title = 'Show / hide the toolbar';
    bar.appendChild(tog);
    this.bar = bar; this.items = items; this.tog = tog;
    const set = (open) => {
      this.open = open;
      items.style.maxWidth = open ? items.scrollWidth + 'px' : '0px';   // animate to the bar's exact full length
      bar.classList.toggle('collapsed', !open); tog.classList.toggle('on', open);
    };
    tog.addEventListener('click', (e) => { e.stopPropagation(); game.audio?.play('ui'); set(!this.open); });
    window.addEventListener('resize', () => { if (this.open) items.style.maxWidth = items.scrollWidth + 'px'; });
    set(false);
  }
}
