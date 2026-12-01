import { xpUnit } from '../progression/XpCurve.js';
import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { pick, rand, TAU } from '../core/utils.js';

const ROUNDS = [
  { mobs: ['slime', 'goblin'], n: 6 }, { mobs: ['wolf', 'goblin'], n: 7 }, { mobs: ['skeleton', 'orc'], n: 6 },
  { mobs: ['darkmage', 'griffin', 'orc'], n: 7 }, { mobs: ['golem', 'demon_soldier'], n: 5, boss: 'fallen_hero' },
];

// Colosseum gauntlet: 5 escalating rounds inside the Aurelia arena.
export class Arena {
  constructor(game) { this.game = game; this.active = false; this.round = 0; this.foes = []; this.t = 0; }
  get center() { return this.game.builder.colosseum; }
  start() {
    if (this.active) { bus.emit('toast', { text: 'The gauntlet is already underway!' }); return; }
    const g = this.game, c = this.center;
    this.active = true; this.round = 0; this.foes = [];
    g.travel.teleportTo(c.x, c.z + 8);
    bus.emit('toast', { text: '🏟 The crowd roars! COLOSSEUM GAUNTLET — survive 5 rounds!', cls: 'levelup' });
    g.audio.play('roar');
    this.next();
  }
  next() {
    const g = this.game, c = this.center;
    const R = ROUNDS[this.round];
    this.round++;
    const lvl = Math.max(2, g.player.level + this.round - 2);
    for (let i = 0; i < R.n; i++) { const a = i / R.n * TAU; this.foes.push(g.spawner.spawnEnemy(pick(R.mobs), new THREE.Vector3(c.x + Math.cos(a) * 22, 0, c.z + Math.sin(a) * 22), lvl)); }
    if (R.boss) { const b = g.spawner.spawnEnemy(R.boss, new THREE.Vector3(c.x, 0, c.z - 18), lvl + 2); b.name = 'Champion ' + b.name; this.foes.push(b); }
    for (const f of this.foes) { f.home = new THREE.Vector3(c.x, 0, c.z); f.T = { ...f.T, aggro: 60 }; }
    bus.emit('toast', { text: `⚔ Round ${this.round}/5!` });
    this.t = 3;
  }
  update(dt) {
    if (!this.active) return;
    const g = this.game, c = this.center;
    this.foes = this.foes.filter((f) => f.alive);
    if (!g.player.alive || Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.z) > 60) { this.active = false; for (const f of this.foes) { f.alive = false; f.removeMe = true; } bus.emit('toast', { text: '🏟 You left the arena — gauntlet forfeited.' }); return; }
    if (this.foes.length === 0) {
      this.t -= dt;
      if (this.t > 0) return;
      if (this.round >= ROUNDS.length) {
        this.active = false;
        const gold = 1500 + g.player.level * 100;
        g.player.addGold(gold); g.player.addXp(xpUnit(g.player.level) * 12, 'event'); g.guild.addPoints(200);
        g.inventory.add('elixir', 2); g.inventory.add('phoenix', 1);
        bus.emit('toast', { text: `🏆 COLOSSEUM CHAMPION! +${gold} gold, +200 guild points!`, cls: 'levelup' });
        g.audio.play('levelup');
        g.fx.pillar(g.player.pos, 0xffd36a, 3, 60, 2);
      } else this.next();
    }
    void rand;
  }
}
