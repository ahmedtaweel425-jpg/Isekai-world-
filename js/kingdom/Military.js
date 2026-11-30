import * as THREE from 'three';
import { Entity } from '../world/Entity.js';
import { buildCharacter } from '../character/CharacterBuilder.js';
import { bus } from '../core/EventBus.js';
import { angleDamp, rand, pick, clamp, TAU } from '../core/utils.js';

export const SQUAD_TYPES = {
  knights: { name: 'Knight Squad', icon: '🛡', size: 4, cost: 600, role: 'melee', hp: 320, atk: 18,
    app: { race: 'human', armor: 'knight', armorColor: '#3a4a8a', trimColor: '#e8c060', cape: 'short', capeColor: '#6a2aa0', weapon: 'sword', hairStyle: 'short' } },
  mages: { name: 'Battle-Mage Squad', icon: '🔮', size: 3, cost: 800, role: 'mage', hp: 200, atk: 22, element: 'plasma',
    app: { race: 'highelf', armor: 'robe', armorColor: '#3a2a6a', trimColor: '#c070ff', cape: 'long', capeColor: '#6a2aa0', weapon: 'staff', hairStyle: 'long' } },
  rangers: { name: 'Ranger Squad', icon: '🏹', size: 3, cost: 700, role: 'ranged', hp: 230, atk: 19, element: 'wind',
    app: { race: 'beastkin', armor: 'leather', armorColor: '#3a5a2a', trimColor: '#c0e080', cape: 'short', capeColor: '#6a2aa0', weapon: 'spear', hairStyle: 'ponytail' } },
};
export const SQUAD_MODES = { patrol: 'Patrol Realm', follow: 'March With Me', defend: 'Guard Keep' };

export class Soldier extends Entity {
  constructor(world, squad, idx, power) {
    const T = SQUAD_TYPES[squad.type];
    super(world, { team: 'player', kind: 'soldier', name: `${T.name.split(' ')[0]} ${idx + 1}`, hp: Math.round(T.hp * power), atk: T.atk * power, speed: 7, radius: 0.5 });
    this.squad = squad; this.T = T; this.idx = idx;
    this.def = 15;
    this.rig = buildCharacter({ ...T.app, seed: squad.id + idx, outline: true });
    this.root.add(this.rig.root); this.height = this.rig.height;
    world.scene.add(this.root);
    this.atkCd = rand(0, 1); this.action = null; this.actionT = 0;
    this.patrolA = rand(0, TAU);
  }
  onDeath() { this.deadT = 0; }
  update(dt) {
    const w = this.world, g = w.game, K = g.kingdom;
    if (!this.alive) { this.deadT += dt; this.rig.animate(dt, { dead: true }); if (this.deadT > 4) this.removeMe = true; return; }
    const edt = dt * this.timeMul;
    this.atkCd -= edt;
    const mode = g.siege?.active ? (this.squad.mode === 'follow' ? 'follow' : 'defend') : this.squad.mode;
    const pl = g.player;
    let anchor;
    if (mode === 'follow') { const a = pl.facing + Math.PI + ((this.squad.slot * 4 + this.idx) - 6) * 0.22; anchor = { x: pl.pos.x + Math.sin(a) * (5 + this.idx), z: pl.pos.z + Math.cos(a) * (5 + this.idx) }; }
    else if (mode === 'defend') { const a = (this.squad.slot * 4 + this.idx) * 0.5; anchor = { x: K.center.x + Math.cos(a) * 22, z: K.center.z - 12 + Math.sin(a) * 22 }; }
    else { this.patrolA += dt * 0.05; const a = this.patrolA + this.squad.slot; anchor = { x: K.center.x + Math.cos(a) * 70 + Math.cos(this.idx) * 3, z: K.center.z + Math.sin(a) * 70 + Math.sin(this.idx) * 3 }; }
    const enemy = w.nearestHostile(this.pos, 'player', mode === 'follow' ? 26 : 34, null, -1);
    let move = 0, sp = 0;
    const go = (tx, tz, stop, spd = this.speed) => { const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz); if (d > stop) { sp = Math.min(spd, d * 3); this.pos.x += dx / d * sp * edt; this.pos.z += dz / d * sp * edt; move = clamp(sp / this.speed, 0, 1); this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 8, edt); } return d; };
    if (enemy) {
      const dx = enemy.pos.x - this.pos.x, dz = enemy.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      const ranged = this.T.role !== 'melee';
      const reach = ranged ? 16 : 2.2 + enemy.radius;
      if (d > reach) go(enemy.pos.x, enemy.pos.z, reach * 0.9);
      else {
        this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 10, edt);
        if (this.atkCd <= 0) {
          this.atkCd = ranged ? 1.6 : 0.9;
          if (ranged) { w.caster.castBolt(this, this.T.element, this.atk, enemy, { homing: true, speed: 30 }); this.action = 'cast'; }
          else { this.action = pick(['slash1', 'slash2']); w.caster.after(0.22, () => { if (enemy.alive && this.alive) w.damage(enemy, this.atk, { source: this, melee: true, knockDir: new THREE.Vector3(dx / (d || 1), 0.2, dz / (d || 1)), knock: 3 }); }); }
          this.actionT = 0;
        }
      }
    } else {
      const d = go(anchor.x, anchor.z, 1.5, this.speed * (mode === 'follow' && Math.hypot(anchor.x - this.pos.x, anchor.z - this.pos.z) > 12 ? 1.6 : 0.8));
      if (d > 120) this.pos.set(anchor.x, w.getHeight(anchor.x, anchor.z), anchor.z);
      if (Math.random() < dt * 0.3) this.heal(this.maxHp * 0.05, true);
    }
    if (this.action) { this.actionT += edt / 0.6; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: this.grounded, action: this.action, actionT: this.actionT, power: 0.1 });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}

export class Military {
  constructor(game) { this.game = game; this.ents = new Map(); this.t = 0; }
  get K() { return this.game.kingdom; }
  cap() { return this.K.level('keep') + this.K.sumLevel('barracks') * 2; }
  power() { return (1 + this.game.player.level * 0.06) * (1 + this.K.ministerSkill('marshal') * 0.1) * (1 + this.K.sumLevel('barracks') * 0.08); }
  recruit(type) {
    const K = this.K, T = SQUAD_TYPES[type];
    if (!K.founded) return;
    if (K.d.squads.length >= this.cap()) { bus.emit('toast', { text: `Squad capacity reached (${this.cap()}). Build/upgrade Barracks or the Keep.` }); return; }
    if (!K.payTreasury({ gold: T.cost })) return;
    const sq = { id: 's' + Math.random().toString(36).slice(2, 7), type, mode: 'patrol', alive: T.size };
    K.d.squads.push(sq);
    K.log(`${T.name} recruited.`);
    bus.emit('toast', { text: `${T.icon} ${T.name} recruited!` });
    this.sync();
    bus.emit('kingdom:changed');
  }
  disband(id) { this.K.d.squads = this.K.d.squads.filter((s) => s.id !== id); this.sync(); bus.emit('kingdom:changed'); }
  setMode(id, mode) { const s = this.K.d.squads.find((x) => x.id === id); if (s) { s.mode = mode; bus.emit('toast', { text: `${SQUAD_TYPES[s.type].name}: ${SQUAD_MODES[mode]}` }); } }
  dayTick() { for (const s of this.K.d.squads) s.alive = SQUAD_TYPES[s.type].size; this.sync(); }
  sync() {
    const w = this.game.world, K = this.K;
    const wanted = new Set();
    const pl = this.game.player;
    const nearRealm = K.founded && Math.hypot(pl.pos.x - K.center.x, pl.pos.z - K.center.z) < 320;
    K.d.squads.forEach((sq, si) => {
      sq.slot = si;
      if (!(nearRealm || sq.mode === 'follow')) return;
      const T = SQUAD_TYPES[sq.type];
      for (let i = 0; i < T.size; i++) {
        const key = sq.id + ':' + i;
        wanted.add(key);
        let e = this.ents.get(key);
        if (e && e.removeMe) { this.ents.delete(key); e = null; sq.alive = Math.max(0, sq.alive - 1); }
        if (!e && i < sq.alive) {
          e = new Soldier(w, sq, i, this.power());
          const base = sq.mode === 'follow' ? pl.pos : new THREE.Vector3(K.center.x, 0, K.center.z);
          e.pos.set(base.x + rand(-6, 6), w.getHeight(base.x, base.z), base.z + rand(-6, 6));
          w.add(e); this.ents.set(key, e);
        }
      }
    });
    for (const [k, e] of this.ents) if (!wanted.has(k)) { e.removeMe = true; this.ents.delete(k); }
  }
  update(dt) { this.t -= dt; if (this.t <= 0) { this.t = 2; this.sync(); } }
  teleportFollowers(pos) { for (const e of this.ents.values()) if (e.squad.mode === 'follow') e.pos.set(pos.x + rand(-4, 4), pos.y, pos.z + rand(-4, 4)); }
}
