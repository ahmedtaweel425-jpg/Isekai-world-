import { levelMul } from '../progression/XpCurve.js';
import * as THREE from 'three';
import { HALF } from './Terrain.js';
import { StatusEffects } from '../skills/StatusEffects.js';
import { ELEMENTS } from '../skills/Elements.js';
import { bus } from '../core/EventBus.js';
import { rand, hexToCss } from '../core/utils.js';

// Spatial-hash static colliders (trees, rocks, buildings).
export class Colliders {
  constructor(cell = 16) { this.cell = cell; this.map = new Map(); }
  _key(cx, cz) { return cx * 73856093 ^ cz * 19349663; }
  _insert(c, minX, minZ, maxX, maxZ) {
    const s = this.cell;
    for (let cx = Math.floor(minX / s); cx <= Math.floor(maxX / s); cx++) for (let cz = Math.floor(minZ / s); cz <= Math.floor(maxZ / s); cz++) {
      const k = this._key(cx, cz);
      if (!this.map.has(k)) this.map.set(k, []);
      this.map.get(k).push(c);
    }
  }
  addCircle(x, z, r) { const c = { t: 0, x, z, r }; this._insert(c, x - r, z - r, x + r, z + r); return c; }
  addBox(minX, minZ, maxX, maxZ) { const c = { t: 1, minX, minZ, maxX, maxZ }; this._insert(c, minX, minZ, maxX, maxZ); return c; }
  resolve(pos, radius) {
    const s = this.cell;
    const list = this.map.get(this._key(Math.floor(pos.x / s), Math.floor(pos.z / s)));
    if (!list) return false;
    let hit = false;
    for (const c of list) {
      if (c.t === 0) {
        const dx = pos.x - c.x, dz = pos.z - c.z, rr = c.r + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = c.x + dx / d * rr; pos.z = c.z + dz / d * rr; hit = true; }
      } else {
        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX)), cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = cx + dx / d * radius; pos.z = cz + dz / d * radius; }
          else { // inside: push out along shortest axis
            const l = pos.x - c.minX, r = c.maxX - pos.x, b = pos.z - c.minZ, t = c.maxZ - pos.z;
            const m = Math.min(l, r, b, t);
            if (m === l) pos.x = c.minX - radius; else if (m === r) pos.x = c.maxX + radius; else if (m === b) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
          }
          hit = true;
        }
      }
    }
    return hit;
  }
}

const ELEMENT_DMG_COLOR = (el) => (el && ELEMENTS[el] ? hexToCss(ELEMENTS[el].color) : null);

export class World {
  constructor(game) {
    this.game = game;
    this.scene = game.renderer.scene;
    this.fx = game.fx;
    this.particles = game.particles;
    this.entities = [];
    this.colliders = new Colliders();
    this._hostile = { player: [], enemy: [] };
    this._allies = { player: [], enemy: [] };
    this.orbs = [];
    this.interactables = [];
    this.platforms = [];
    this._hostile.militia = [];
    this.orbGeo = new THREE.SphereGeometry(0.18, 8, 6);
  }
  get caster() { return this.game.caster; }
  getHeight(x, z, y) {
    if (this.game.dungeon?.contains(x, z)) return 0;
    let h = this.game.terrain.getHeight(x, z);
    if (y !== undefined) {
      for (const p of this.platforms) {
        if (y < p.y - 1.4) continue;
        const inside = p.r ? (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r : x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ;
        if (inside && p.y > h) h = p.y;
      }
    }
    return h;
  }
  nearestInteractable(pos, maxD = 99) {
    let best = null, bd = Infinity;
    for (const it of this.interactables) {
      if (it.cond && !it.cond()) continue;
      const d2 = (it.pos.x - pos.x) ** 2 + (it.pos.z - pos.z) ** 2;
      if (d2 > it.r * it.r || Math.abs(it.pos.y - pos.y) > 6) continue;
      if (d2 < bd && d2 < maxD * maxD) { bd = d2; best = it; }
    }
    return best;
  }
  clampToWorld(p) { if (this.game.dungeon?.contains(p.x, p.z)) return; const m = HALF - 8; if (p.x > m) p.x = m; if (p.x < -m) p.x = -m; if (p.z > m) p.z = m; if (p.z < -m) p.z = -m; }
  add(e) {
    this.entities.push(e);
    this.addBlobShadow(e);
    const ol = this.game.renderer.q.outline;
    e.root.traverse((o) => { if (o.userData.outline) o.visible = ol; });
    return e;
  }
  // Soft round contact shadow under characters (cheap stand-in when real shadows are off on phones).
  addBlobShadow(e) {
    if (e.root.userData.blob || e.kind === 'caravan') return;
    if (!World._blob) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      World._blob = { geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }) };
    }
    const m = new THREE.Mesh(World._blob.geo, World._blob.mat);
    const s = Math.max(1.1, (e.radius || 0.5) * 3);
    m.scale.set(s, 1, s); m.position.y = 0.06; m.renderOrder = 1;
    m.userData.blobShadow = true;
    m.visible = !this.game.renderer.q.shadows;
    e.root.add(m); e.root.userData.blob = m;
  }
  enemyCount() { let n = 0; for (const e of this.entities) if (e.team === 'enemy' && e.alive && e.kind !== 'summon') n++; return n; }

  refreshTeams() {
    const hp = this._hostile.player, he = this._hostile.enemy, ap = this._allies.player, ae = this._allies.enemy;
    hp.length = he.length = ap.length = ae.length = 0;
    for (const e of this.entities) {
      if (!e.alive || e.isDown) continue;
      if (e.team === 'enemy') { hp.push(e); ae.push(e); }
      else if (e.team === 'player') { he.push(e); ap.push(e); }
      else if (e.team === 'militia') he.push(e);
    }
  }
  hostilesOf(team) { return team === 'player' || team === 'militia' ? this._hostile.player : team === 'enemy' ? this._hostile.enemy : []; }
  alliesOf(team) { return team === 'player' ? this._allies.player : this._allies.enemy; }
  nearestHostile(pos, team, maxDist = 30, dir = null, minDot = -1, exclude = null, excludeSet = null) {
    let best = null, bd = maxDist * maxDist;
    for (const e of this.hostilesOf(team)) {
      if (e === exclude || excludeSet?.has(e)) continue;
      const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= bd) continue;
      if (dir && minDot > -1) { const d = Math.sqrt(d2) || 1; if ((dx * dir.x + dz * dir.z) / d < minDot) continue; }
      best = e; bd = d2;
    }
    return best;
  }

  /** Central damage pipeline: defence, vulnerability, crits, shields, parry, statuses, lifesteal, knockback, FX, death. */
  damage(target, amount, o = {}) {
    if (!target.alive || target.team === 'neutral') return 0;
    const src = o.source;
    if (target.invuln > 0 && !o.dot) {
      if (target === this.game.player && o.melee) this.fx.damageNumber(target.pos.clone().setY(target.pos.y + 2), 'DODGE', { color: '#9adfff' });
      return 0;
    }
    // parry (player only, melee or projectile within the window)
    if (!o.dot && target.tryParry && target.tryParry(src, o)) return 0;
    let dmg = amount;
    let crit = false;
    if (src?.outgoing) { const r = src.outgoing(dmg, target, o); dmg = r.dmg; crit = r.crit; }
    const def = (target.def || 0) * (o.mods?.has?.('piercing') ? 0.7 : 1);
    dmg *= 100 / (100 + def);
    dmg *= target.vulnMul || 1;
    if (o.status === 'shock' && target.status.has('shock')) dmg *= 1.15;
    if (target.incoming) dmg = target.incoming(dmg, src, o);
    dmg = Math.max(1, dmg * rand(0.93, 1.07));
    if (target.shield > 0) {
      const ab = Math.min(target.shield, dmg);
      target.shield -= ab; dmg -= ab;
      if (ab > 0 && dmg <= 0) this.fx.damageNumber(target.pos.clone().setY(target.pos.y + target.height), 'BLOCK ' + Math.round(ab), { color: '#bcd8ff' });
    }
    if (target.godMode) dmg = 0;
    target.hp -= dmg;
    target.lastHitBy = src;
    // statuses
    if (!o.noStatus && target.alive) {
      const sp = src?.statusPower ? src.statusPower(o.element) : 1;
      if (o.status) StatusEffects.apply(target, o.status, sp, src, o.statusDur || 1);
      if (o.mods?.has?.('timeslow')) StatusEffects.apply(target, 'slowed', 1, src);
      if (o.mods?.has?.('shatter')) StatusEffects.apply(target, 'vulnerable', 1, src);
    }
    // lifesteal
    if (src && src.alive && dmg > 0) {
      let ls = o.mods?.has?.('lifesteal') ? 0.25 : 0;
      if (src.passive?.lifesteal) ls += src.passive.lifesteal;
      if (ls > 0) src.heal(dmg * ls, true);
    }
    // knockback
    if (o.knockDir && o.knock && !o.noKnock) target.knockback(o.knockDir, o.knock);
    // FX
    if (dmg > 0 || !target.shield) {
      const hp = target.pos.clone(); hp.y += target.height * 0.9;
      const show = (!o.dot || Math.random() < 0.5) && dmg >= 0.5;
      if (show) this.fx.damageNumber(hp, (crit ? '✦' : '') + Math.round(dmg), { crit, color: o.color || ELEMENT_DMG_COLOR(o.element) || (target === this.game.player ? '#ff5a6a' : '#ffffff') });
      if (!o.dot) {
        const c = o.element ? ELEMENTS[o.element].color : 0xffffff;
        this.particles.burst({ pos: o.hitPos || target.pos.clone().setY(target.pos.y + target.height * 0.5), count: crit ? 14 : 7, color: 0xffffff, color2: c, speed: 7, life: 0.3, size: 0.45, shape: 1 });
        if (src === this.game.player && o.melee) this.fx.hitStop(crit ? 0.09 : 0.055);
        if (src?.team === 'player' && crit) this.game.rig.addShake(0.12);
        this.game.audio?.play(crit ? 'crit' : 'hit', { pos: target.pos, element: o.element, quiet: src?.team !== 'player' && target !== this.game.player });
      }
    }
    if (target.hurtT !== undefined) target.hurtT = 0.2;
    target.onDamaged?.(dmg, o);
    if (src?.onDealtDamage) src.onDealtDamage(dmg, target, o);
    if (target.hp <= 0) this.kill(target, src);
    return dmg;
  }
  kill(target, src) {
    if (!target.alive) return;
    if (src && !target.lastHitBy) target.lastHitBy = src;
    target.hp = 0;
    target.alive = false;
    StatusEffects.clear(target);
    target.onDeath?.(src);
    if (target.team === 'enemy' && target.kind !== 'summon') {
      const pl = this.game.player;
      const credit = src && (src.team === 'player');
      if (credit || target.lastHitBy?.team === 'player') {
        pl.addXp(Math.round(target.xpValue * levelMul(target.level || 1, pl.level)), target.isBoss || target.elite ? 'boss' : 'kill');
        pl.addGold(target.goldValue);
        this.game.inventory?.rollLoot(target.type, target.isBoss, target.level);
        pl.progress.kills++;
        this.spawnOrbs(target, Math.min(14, 3 + Math.floor(target.xpValue / 15)));
        if (Math.random() < (target.isBoss ? 1 : 0.06)) pl.learnRandomSkill(target.isBoss ? 3 : 1, target);
      }
      bus.emit('kill', target);
      if (target.isBoss) {
        bus.emit('toast', { text: `🏆 ${target.name} has been defeated!`, cls: 'levelup' });
        this.fx.slowMo(1.2, 0.25);
        this.game.rig.addShake(0.6);
      }
    }
  }
  spawnOrbs(target, n) {
    const pl = this.game.player;
    for (let i = 0; i < n; i++) {
      const gold = i % 3 === 0;
      const m = new THREE.Mesh(this.orbGeo, new THREE.MeshBasicMaterial({ color: gold ? 0xffd36a : 0x7affc8, toneMapped: false }));
      m.position.copy(target.pos); m.position.y += target.height * 0.6;
      const vel = new THREE.Vector3(rand(-4, 4), rand(5, 9), rand(-4, 4));
      this.orbs.push({ m, vel, t: 0 });
      this.scene.add(m);
    }
    void pl;
  }
  _updateOrbs(dt) {
    const pl = this.game.player;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt;
      if (o.t < 0.45) { o.vel.y -= 20 * dt; o.m.position.addScaledVector(o.vel, dt); }
      else {
        const tgt = pl.pos.clone(); tgt.y += 1.2;
        const d = tgt.sub(o.m.position);
        const L = d.length();
        o.m.position.addScaledVector(d.normalize(), Math.min(L, (12 + o.t * 30) * dt));
        if (L < 0.6 || o.t > 3) {
          this.scene.remove(o.m); o.m.material.dispose(); this.orbs.splice(i, 1);
          this.particles.burst({ pos: o.m.position, count: 3, color: o.m.material.color.getHex(), speed: 2, life: 0.3, size: 0.4, shape: 1 });
          this.game.audio?.play('coin', { quiet: true });
        }
      }
    }
  }

  update(dt) {
    this.refreshTeams();
    const pl = this.game.player;
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.alive) e.updateStatus(dt);
      if (e.invuln > 0) e.invuln -= dt;
      if (e.shieldT > 0) { e.shieldT -= dt; if (e.shieldT <= 0) e.shield = 0; }
      e.update(dt);
      if (e.alive && !e.flying) this.colliders.resolve(e.pos, e.radius * 0.8);
      if (e.removeMe) {
        e.dispose();
        e.root.traverse((o) => { if (o.userData?.baked && !o.userData.outline) o.geometry?.dispose(); });
        this.entities.splice(i, 1);
        if (pl?.lockTarget === e) pl.lockTarget = null;
      }
    }
    // soft separation between nearby living entities
    const list = this.entities;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (!a.alive || a.flying) continue;
      if (pl && Math.abs(a.pos.x - pl.pos.x) > 60) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]; if (!b.alive || b.flying) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const rr = (a.radius + b.radius) * 0.9;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (rr - d) * 0.5;
          const wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
          a.pos.x -= dx / d * push * wa; a.pos.z -= dz / d * push * wa;
          b.pos.x += dx / d * push * wb; b.pos.z += dz / d * push * wb;
        }
      }
    }
    this._updateOrbs(dt);
  }
  clearEnemies() {
    for (const e of this.entities) if (e.team === 'enemy') { e.alive = false; e.removeMe = true; }
  }
}
