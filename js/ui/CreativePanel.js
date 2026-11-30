import { el } from '../core/utils.js';
import { ENEMY_TYPES, BOSS_KEYS, MOB_KEYS } from '../world/Enemy.js';
import { BUILDINGS } from '../kingdom/Buildings.js';
import { bus } from '../core/EventBus.js';

// "Isekai God Mode" sandbox tools: infinite stats, flight, super speed, world spawners.
export class CreativePanel {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'creative-panel panel scroll hidden');
    document.getElementById('ui-root').appendChild(this.root);
    this.horde = 'goblin'; this.hordeN = 12;
    bus.on('creative:changed', () => { if (this.isOpen()) this.render(); });
  }
  isOpen() { return !this.root.classList.contains('hidden'); }
  toggle() { if (this.isOpen()) this.close(); else this.open(); }
  open() { this.render(); this.root.classList.remove('hidden'); }
  close() { this.root.classList.add('hidden'); }
  render() {
    const g = this.game, st = g.state, o = st.creativeOpts;
    const on = st.creative;
    const tog = (k, label) => `<button class="btn ${o[k] ? 'on' : ''}" data-o="${k}" ${on ? '' : 'disabled'}>${label}</button>`;
    this.root.innerHTML = `
      <div class="row" style="justify-content:space-between"><div class="h2">✨ Isekai God Mode</div><button class="btn small" data-x>✕</button></div>
      <button class="btn ${on ? 'on' : 'gold'}" data-master>${on ? 'GOD MODE: ON' : 'Enable God Mode'}</button>
      <div class="grid2">
        ${tog('infinite', '∞ HP/MP/Gold')}${tog('flight', '🕊 Flight (V)')}
        ${tog('speed', '⚡ Super Speed')}${tog('oneHit', '☠ One-Hit Kill')}
      </div>
      <div class="muted" style="font-size:11px">${on ? 'All 1,592 skills unlocked — open the Grimoire to equip & combine any.' : 'Enable to unlock all skills & spawners.'}</div>
      <div class="h2">Time of Day</div>
      <div class="row"><input type="range" min="0" max="1" step="0.01" value="${g.sky.time}" data-time style="flex:1"><button class="btn small ${g.sky.paused ? 'on' : ''}" data-freeze>⏸</button></div>
      <div class="h2">Spawn Boss</div>
      <div class="grid2">${BOSS_KEYS.map((k) => `<button class="btn" data-boss="${k}" ${on ? '' : 'disabled'}>${ENEMY_TYPES[k].name.split(' ').slice(0, 2).join(' ')}</button>`).join('')}</div>
      <div class="h2">Colossal World Bosses</div>
      <div class="grid2">${g.bosses.worlds.map((w) => `<button class="btn" data-wb="${w.id}" ${on ? '' : 'disabled'}>${w.name.split(',')[0]}</button>`).join('')}</div>
      <div class="h2">Mini-Boss</div>
      <div class="row"><button class="btn" data-mb ${on ? '' : 'disabled'}>⭐ Spawn random mini-boss</button><button class="btn" data-siege ${on ? '' : 'disabled'}>🩸 Siege</button></div>
      <div class="h2">Monster Horde</div>
      <div class="row"><select data-horde style="flex:1">${MOB_KEYS.map((k) => `<option value="${k}" ${k === this.horde ? 'selected' : ''}>${ENEMY_TYPES[k].name}</option>`).join('')}</select>
        <select data-hn>${[5, 12, 25, 40].map((n) => `<option ${n === this.hordeN ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <button class="btn" data-spawnhorde ${on ? '' : 'disabled'}>Spawn</button></div>
      <div class="h2">Allies & Kingdom</div>
      <div class="grid2">
        <button class="btn" data-ally ${on ? '' : 'disabled'}>🛡 Ally Squad +4</button>
        <button class="btn" data-clear ${on ? '' : 'disabled'}>🧹 Clear Enemies</button>
        <button class="btn" data-lvl ${on ? '' : 'disabled'}>⬆ Level +10</button>
        <button class="btn ${g.spawner.ambient ? 'on' : ''}" data-amb>🌲 Ambient Spawns</button>
      </div>
      <div class="h2">Build</div>
      <div class="grid2">${Object.entries(BUILDINGS).map(([k, b]) => `<button class="btn" data-build="${k}" ${on ? '' : 'disabled'}>${b.name}</button>`).join('')}</div>`;
    const R = this.root;
    R.querySelector('[data-x]').onclick = () => this.close();
    R.querySelector('[data-master]').onclick = () => { g.setCreative(!st.creative); this.render(); };
    R.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => { o[b.dataset.o] = !o[b.dataset.o]; g.audio.play('ui'); this.render(); });
    R.querySelector('[data-time]').oninput = (e) => { g.sky.time = parseFloat(e.target.value); };
    R.querySelector('[data-freeze]').onclick = () => { g.sky.paused = !g.sky.paused; this.render(); };
    R.querySelectorAll('[data-boss]').forEach((b) => b.onclick = () => g.spawner.spawnBoss(b.dataset.boss));
    R.querySelectorAll('[data-wb]').forEach((b) => b.onclick = () => g.bosses.summonWorldBoss(b.dataset.wb));
    R.querySelector('[data-mb]').onclick = () => { const m = g.bosses.minis[Math.floor(Math.random() * g.bosses.minis.length)]; const pl = g.player; const s2 = { ...m, x: pl.pos.x + Math.sin(pl.facing) * 18, z: pl.pos.z + Math.cos(pl.facing) * 18 }; g.bosses.spawnMini(s2); };
    R.querySelector('[data-siege]').onclick = () => { if (!g.siege.active) g.siege.start('bloodmoon'); };
    R.querySelector('[data-horde]').onchange = (e) => { this.horde = e.target.value; };
    R.querySelector('[data-hn]').onchange = (e) => { this.hordeN = parseInt(e.target.value, 10); };
    R.querySelector('[data-spawnhorde]').onclick = () => g.spawner.spawnHorde(this.horde, this.hordeN);
    R.querySelector('[data-ally]').onclick = () => g.spawner.spawnAllySquad(4);
    R.querySelector('[data-clear]').onclick = () => { g.world.clearEnemies(); bus.emit('toast', { text: 'All enemies banished.' }); };
    R.querySelector('[data-lvl]').onclick = () => { g.player.addXp(g.state.xpToNext() + 1); for (let i = 0; i < 9; i++) g.player.addXp(g.state.xpToNext() + 1); };
    R.querySelector('[data-amb]').onclick = () => { g.spawner.ambient = !g.spawner.ambient; this.render(); };
    R.querySelectorAll('[data-build]').forEach((b) => b.onclick = () => g.spawner.spawnBuilding(b.dataset.build));
    // keep pointer events from reaching the canvas
    R.addEventListener('mousedown', (e) => e.stopPropagation());
  }
}
