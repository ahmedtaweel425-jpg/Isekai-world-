import * as THREE from 'three';
import { Enemy, ENEMY_TYPES } from './Enemy.js';
import { Ally } from './Allies.js';
import { HALF, regionAt } from './Terrain.js';
import { REGIONS, LAIRS } from './Regions.js';
import { bus } from '../core/EventBus.js';
import { rand, pick, TAU, randInt } from '../core/utils.js';

export { LAIRS };
const WAR_TROOPS = { aurelia: 'royal_knight', sylvanor: 'elf_ranger', valkorath: 'orc', netheris: 'demon_soldier' };

// Ambient monster population per region, boss lairs, and the creative-mode spawning API.
export class Spawner {
  constructor(game) {
    this.game = game;
    this.timer = 1;
    this.lairState = LAIRS.map((l) => ({ ...l, boss: null, respawn: 0 }));
    this.ambient = true;
    this.queue = []; this.queueT = 0;
  }
  get world() { return this.game.world; }
  levelAt(x, z) {
    const r = regionAt(x, z);
    if (r !== 'wilds') { const [a, b] = REGIONS[r].danger; return Math.round(a + (b - a) * Math.min(1, Math.hypot(x - REGIONS[r].x, z - REGIONS[r].z) / REGIONS[r].r)); }
    return Math.max(2, Math.floor(Math.hypot(x, z) / 60));
  }
  typesForRegion(r) {
    const base = r !== 'wilds' && REGIONS[r] ? [...REGIONS[r].mobs] : ['slime', 'goblin', 'wolf', 'griffin', 'orc'];
    const K = this.game.kingdom;
    if (K?.founded && REGIONS[r] && WAR_TROOPS[r] && K.isAtWar(r) && r !== 'netheris') base.push(WAR_TROOPS[r], WAR_TROOPS[r]);
    return base;
  }
  pickType(x, z, night) {
    const pool = this.typesForRegion(regionAt(x, z));
    if (night) pool.push('skeleton', 'darkmage');
    return pick(pool);
  }
  spawnEnemy(type, pos, level, opts = {}) {
    const p = pos.clone();
    p.y = this.world.getHeight(p.x, p.z);
    const e = new Enemy(this.world, type, level ?? this.levelAt(p.x, p.z), p, opts);
    this.world.add(e);
    return e;
  }
  findLand(cx, cz, rMin, rMax) {
    const t = this.game.terrain;
    for (let k = 0; k < 20; k++) {
      const a = rand(0, TAU), r = rand(rMin, rMax);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 40) continue;
      let city = false;
      for (const R of Object.values(REGIONS)) if (Math.hypot(x - R.x, z - R.z) < R.cityR + 20) city = true;
      if (city) continue;
      const h = t.getHeight(x, z);
      if (h < 1.5 || t.slopeAt(x, z) > 0.8 || t.isLava(x, z, h - 0.5)) continue;
      return new THREE.Vector3(x, h, z);
    }
    return null;
  }
  update(dt) {
    const pl = this.game.player;
    if (!pl) return;
    const inDungeon = !!this.game.dungeon?.active;
    const maxEnemies = this.game.renderer.q.maxEnemies || 22;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 2.2;
      if (this.ambient && !inDungeon && !this.game.siege?.active && this.world.enemyCount() < maxEnemies) {
        const p = this.findLand(pl.pos.x, pl.pos.z, 45, 85);
        if (p) {
          const type = this.pickType(p.x, p.z, this.game.sky.isNight());
          const T = ENEMY_TYPES[type];
          const n = type === 'slime' ? randInt(2, 4) : type === 'wolf' || type === 'goblin' || type === 'imp' ? randInt(2, 3) : T.mass > 2 ? 1 : randInt(1, 2);
          for (let i = 0; i < n; i++) this.queue.push([type, p.clone().add(new THREE.Vector3(rand(-4, 4), 0, rand(-4, 4)))]);   // the pack arrives one by one (no frame hitch)
        }
      }
      if (!inDungeon) for (const e of this.world.entities) {
        if (e.team === 'enemy' && !e.isBoss && !e.elite && !e.tourney && !e.siegeTarget && e.kind !== 'summon' && e.pos.distanceToSquared(pl.pos) > 150 * 150) { e.alive = false; e.removeMe = true; }
      }
    }
    this.queueT -= dt;
    if (this.queue.length && this.queueT <= 0) {
      this.queueT = 0.15;
      if (inDungeon || !this.ambient || this.game.siege?.active || this.queue[0][1].distanceTo(pl.pos) > 130) this.queue.length = 0;
      else this.spawnEnemy(...this.queue.shift());
    }
  }
  // ---------------------------------------------------------------- creative API
  spawnBoss(type) {
    const pl = this.game.player;
    const f = new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
    const e = this.spawnEnemy(type, pl.pos.clone().addScaledVector(f, 22), Math.max(5, pl.level + 2));
    this.game.fx.pillar(e.pos, 0xff2040, 4, 60, 1.2);
    this.game.fx.ring(e.pos, 0xff2040, 18, 1);
    this.game.rig.addShake(0.5);
    bus.emit('toast', { text: `⚠ ${e.name} — ${ENEMY_TYPES[type].title || ''}`, cls: 'levelup' });
    return e;
  }
  spawnHorde(type, count = 12) {
    const pl = this.game.player;
    const f = new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
    const c = pl.pos.clone().addScaledVector(f, 20);
    for (let i = 0; i < count; i++) { const a = rand(0, TAU), r = rand(2, 10); this.spawnEnemy(type, c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), Math.max(1, pl.level)); }
    this.game.fx.ring(c, 0xff4060, 12, 0.8);
    bus.emit('toast', { text: `Spawned a horde of ${count} ${ENEMY_TYPES[type].name}s` });
  }
  spawnAllySquad(n = 4) {
    const pl = this.game.player;
    const existing = this.world.entities.filter((e) => e.kind === 'ally' && e.alive).length;
    for (let i = 0; i < n; i++) {
      const a = pl.facing + Math.PI + (i - n / 2) * 0.5;
      const p = pl.pos.clone().add(new THREE.Vector3(Math.sin(a) * 4, 0, Math.cos(a) * 4));
      p.y = this.world.getHeight(p.x, p.z);
      this.world.add(new Ally(this.world, p, existing + i));
      this.game.fx.pillar(p, 0x7affc8, 1, 12, 0.6);
    }
    bus.emit('toast', { text: `🛡 ${n} guild adventurers joined your party!` });
  }
  spawnBuilding(type) {
    const pl = this.game.player;
    const f = new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
    const p = pl.pos.clone().addScaledVector(f, 16);
    const b = this.game.builder.place(type, p.x, p.z, pl.facing + Math.PI);
    if (b) { this.game.fx.ring(p, 0xffd36a, 12, 0.8); bus.emit('toast', { text: `🏗 Built ${b.def.name}` }); }
  }
}
