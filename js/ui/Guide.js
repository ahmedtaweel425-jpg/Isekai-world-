import * as THREE from 'three';
import { el } from '../core/utils.js';
import { bus } from '../core/EventBus.js';
import { planRoute } from '../world/Pathing.js';

// ================================================================================================
// First Steps — a short hands-on guide for brand-new Story heroes: one instruction at a time, an
// on-screen arrow to the target, and controls named for the device in use. It can be skipped, it is
// remembered in the save (exp.d.guide), and heroes from older saves never see it.
// ================================================================================================
const STEPS = {
  move: { t: 'Move around', touch: 'Drag the <b>left side</b> of the screen to walk. Drag the <b>right side</b> to look.', pc: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk. Move the <b>mouse</b> to look (click the game first).' },
  attack: { t: 'Defeat a monster', touch: 'Follow the arrow, then tap <b>ATK</b> repeatedly.', pc: 'Follow the arrow, then <b>left-click</b> repeatedly to attack.' },
  skill: { t: 'Use your skill', touch: 'Tap the round <b>skill button</b> next to ATK. It costs blue mana.', pc: 'Press <kbd>1</kbd> to cast your skill. It costs blue mana.' },
  dodge: { t: 'Dodge', touch: 'Tap <b>DASH</b> to roll away from attacks and red circles.', pc: 'Press <kbd>Shift</kbd> to roll away from attacks and red circles.' },
  hunt: { t: 'Defeat 3 more monsters', touch: 'Low on health? Tap <b>🧪</b> to drink a potion.', pc: 'Low on health? Press <kbd>Z</kbd> to drink a potion.' },
  guild: { t: 'Join the Adventurer\'s Guild', touch: 'Follow the arrow into the city and tap <b>USE</b> at the guild desk. It unlocks quests and rewards.', pc: 'Follow the arrow into the city and press <kbd>E</kbd> at the guild desk. It unlocks quests and rewards.' },
};
const _p = new THREE.Vector3();

export class Guide {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.walk = 0; this.last = null; this.t = 0; this.idle = 0;
    this.root = el('div', 'guide hidden'); this.arrow = el('div', 'guide-arrow hidden', '<i>➤</i><span></span>');
    document.getElementById('ui-root').append(this.arrow, this.root);
    this.root.addEventListener('click', (e) => { if (e.target.closest('[data-skip]')) this.finish(true); });
    const mine = () => { const d = this.d; return d && !d.done ? d : null; };
    bus.on('kill', (e) => { const d = mine(); if (d && e?.team === 'enemy' && e.lastHitBy?.team === 'player') { d.kills++; } });
    bus.on('skill:cast', () => { const d = mine(); if (d) d.casts++; });
  }
  get d() { return this.exp.d.guide; }
  // called once, when a new Story hero enters the world
  begin(guildFirst) {
    if (this.game.state.worldMode === 'creative') return;
    this.exp.d.guide = { done: false, i: 0, kills: 0, casts: 0, dash: 0, base: 0, list: guildFirst ? ['move', 'guild', 'attack', 'skill', 'dodge'] : ['move', 'attack', 'skill', 'dodge', 'hunt', 'guild'] };
    this.walk = 0; this.last = null; this.render();
  }
  get key() { const d = this.d; return d && !d.done ? d.list[d.i] : null; }
  check(k) {
    const d = this.d, g = this.game;
    switch (k) {
      case 'move': return this.walk > 7;
      case 'attack': return d.kills >= 1;
      case 'skill': return d.casts >= 1;
      case 'dodge': return d.dash >= 1;
      case 'hunt': return d.kills >= d.base + 3;
      case 'guild': return !!g.guild.registered;
      default: return true;
    }
  }
  // the open meadow just outside Aurelia's walls: used by the quick start and as the "go here to fight" marker
  meadow() {
    if (this._m) return this._m;
    const R = this.exp.rules, T = this.game.terrain, C = R.cities.find((c) => c.key === 'aurelia') || R.cities[0];
    let best = null;
    for (const G of C.gates) for (const off of [30, 40, 50]) for (const da of [0, 0.12, -0.12, 0.24, -0.24]) {
      const at = (r) => { const x = C.x + Math.cos(G.a + da) * (C.R + r), z = C.z + Math.sin(G.a + da) * (C.R + r); return new THREE.Vector3(x, T.getHeight(x, z), z); };
      const a = at(off - 14), b = at(off + 6), ok = (p) => p.y > 1.2 && T.slopeAt(p.x, p.z) < 0.35 && !R.safeAt(p.x, p.z, 2);
      if (!ok(a) || !ok(b)) continue;
      const boss = Math.min(...[...this.game.bosses.minis, ...this.game.bosses.worlds].map((m) => Math.hypot(m.x - b.x, m.z - b.z)));   // no boss anywhere near a first fight
      const s = Math.abs(b.y - a.y) + Math.abs(da) * 6 + off * 0.05 + Math.max(0, 170 - boss);
      if (!best || s < best.s) best = { s, at: a, mobs: b, face: Math.atan2(b.x - a.x, b.z - a.z), city: C };
    }
    return (this._m = best);
  }
  spawnDummies(at, n = 3) { for (let i = 0; i < n; i++) this.game.spawner.spawnEnemy('slime', at.clone().add(new THREE.Vector3((i - 1) * 3.2, 0, (i % 2) * 3)), 1); }
  target() {
    const g = this.game, k = this.key, p = g.player.pos;
    if (k === 'guild') return this.street(g.world.guildClerk?.pos);
    if (k !== 'attack' && k !== 'hunt') return null;
    let best = null, bd = 60 * 60;
    for (const e of g.world.hostilesOf('player')) { if (!e.alive || e.isBoss || e.elite) continue; const d = e.pos.distanceToSquared(p); if (d < bd) { bd = d; best = e; } }
    if (best) { this.idle = 0; return best.pos; }
    const M = this.meadow(); if (!M) return null;
    if (M.at.distanceTo(p) < 45 && (this.idle += 0.25) > 2) { this.idle = 0; this.spawnDummies(M.mobs, 2); }
    return M.mobs;
  }
  // leads through the gate and the streets: the arrow shows the next corner, not a wall in front of the guild
  street(to) {
    if (!to) return null; const g = this.game, p = g.player.pos, far = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    if (far(to) < 14) { this.route = null; return to; }
    const R = this.route;
    if (R) while (R.length > 1 && far(R[0]) < 5) R.shift();
    if (!R || far(R[0]) > this.leg + 18) {                                  // no route yet, or the hero wandered off
      if (g.elapsed < (this.planT || 0)) return R ? R[0] : to;
      this.planT = g.elapsed + 4; this.route = planRoute(g.world, p, to, 1); this.route?.shift();
      if (!this.route?.length) { this.route = null; return to; }
    }
    if (this.route[0] !== this.legTo) { this.legTo = this.route[0]; this.leg = far(this.legTo); }
    this.leg = Math.min(this.leg, far(this.legTo));
    return this.route[0];
  }
  update(dt) {
    const g = this.game, d = this.d;
    const on = !!d && !d.done && g.mode === 'play' && !g.dungeon?.active;
    if (on !== this._on) { this._on = on; this.root.classList.toggle('hidden', !on); document.body.classList.toggle('guiding', !!d && !d.done); if (on) this.render(); else this.arrow.classList.add('hidden'); }
    if (!on) return;
    const pl = g.player;
    if (this.last) this.walk += Math.min(1, Math.hypot(pl.pos.x - this.last.x, pl.pos.z - this.last.z));
    (this.last ||= new THREE.Vector3()).copy(pl.pos);
    if (g.input.pressed?.('dash') || pl.action === 'dash') d.dash = 1;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.25; this.goal = this.target();
      if (this.check(this.key)) this.next();
      if (!this.d || this.d.done) return;
    }
    const boss = !g.ui.hud.els.boss.classList.contains('hidden'); if (boss !== this._boss) { this._boss = boss; this.root.classList.toggle('low', boss); }   // make room for a boss health bar
    this.point();
  }
  next() {
    const d = this.d, g = this.game;
    g.audio?.play('pickup'); d.i++; if (this.key === 'hunt') d.base = d.kills;
    this.t = 0.7;                                          // let each new step be read even if it is already fulfilled
    if (d.i >= d.list.length) return this.finish(false);
    this.render(true);
  }
  finish(skipped) {
    const d = this.d; if (!d || d.done) return; d.done = true;
    this.root.classList.add('hidden'); this.arrow.classList.add('hidden'); document.body.classList.remove('guiding'); this._on = false;
    if (!skipped) { this.game.inventory.add('potion_hp', 3, true); this.exp.banner('⭐ YOU ARE READY', 'FOLLOW THE 📌 QUESTS ON THE LEFT', '#7affc8'); }
    bus.emit('toast', { text: skipped ? '📌 Guide skipped. Your next goal is always in the quest list on the left.' : '🎁 First Steps complete: 3 potions! Next: the quest list on the left. 🗺 Map and 📖 Quests are in the menu.', cls: 'levelup' });
    this.game.save();
  }
  render(pop) {
    const k = this.key; if (!k) return; const S = STEPS[k], d = this.d;
    this.root.innerHTML = `<div class="g-top"><b>${S.t}</b><span>${d.i + 1}/${d.list.length}</span><button data-skip aria-label="Skip guide">Skip</button></div><div class="g-txt">${this.game.touchActive ? S.touch : S.pc}</div>`;
    if (pop) { this.root.classList.remove('pop'); void this.root.offsetWidth; this.root.classList.add('pop'); }
  }
  // arrow over the target, or at the screen edge pointing towards it
  point() {
    const g = this.game, T = this.goal, A = this.arrow; A.classList.toggle('hidden', !T); if (!T) return;
    const cam = g.renderer.camera, W = innerWidth, H = innerHeight;
    _p.copy(T).setY(T.y + 2.6).project(cam);
    let x = _p.x, y = _p.y; const back = _p.z > 1; if (back) { x = -x; y = -Math.abs(y) - 0.2; }
    const off = back || Math.abs(x) > 0.84 || Math.abs(y) > 0.7, m = Math.max(Math.abs(x) / 0.84, Math.abs(y) / 0.7);
    if (off) { x /= m; y /= m; }
    A.style.transform = `translate(${((x + 1) / 2 * W).toFixed(1)}px, ${((1 - y) / 2 * H).toFixed(1)}px)`;
    A.firstChild.style.transform = `rotate(${off ? Math.atan2(-y * H, x * W) : Math.PI / 2}rad)`;
    let m2 = Math.hypot(T.x - g.player.pos.x, T.z - g.player.pos.z); if (this.route && T === this.route[0]) for (let i = 1; i < this.route.length; i++) m2 += this.route[i].distanceTo(this.route[i - 1]);
    A.lastChild.textContent = `${Math.round(m2)} m`;
  }
}
