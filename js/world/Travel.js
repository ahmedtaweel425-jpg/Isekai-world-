import * as THREE from 'three';
import { CIRCLES } from './Regions.js';
import { bus } from '../core/EventBus.js';

// Teleportation-circle discovery, fast travel and recall.
export class Travel {
  constructor(game) {
    this.game = game;
    if (!game.state.travel) game.state.travel = { discovered: ['c_aurelia'] };
    this.d = game.state.travel;
    this.t = 0;
  }
  isDiscovered(id) { return this.game.state.creative || this.d.discovered.includes(id); }
  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1;
    const p = this.game.player.pos;
    for (const C of CIRCLES) {
      if (this.d.discovered.includes(C.id)) continue;
      if (Math.hypot(p.x - C.x, p.z - C.z) < 14) {
        this.d.discovered.push(C.id);
        bus.emit('toast', { text: `✦ Teleport Circle discovered: ${C.name}`, cls: 'levelup' });
        this.game.audio.play('levelup');
      }
    }
  }
  teleportTo(x, z, y, keepDungeon = false) {
    const g = this.game, pl = g.player;
    if (!keepDungeon && g.dungeon.active) g.dungeon.exit(true);
    g.fx.pillar(pl.pos, 0x80e0ff, 1.5, 30, 0.6);
    const gy = y ?? g.world.getHeight(x, z);
    pl.pos.set(x, gy + 0.2, z); pl.vel.set(0, 0, 0);
    g.party.teleportAll(pl.pos);
    g.military.teleportFollowers(pl.pos);
    g.rig.focus.copy(pl.pos);
    g.fx.pillar(pl.pos, 0x80e0ff, 1.5, 30, 0.8);
    g.fx.ring(pl.pos, 0x80e0ff, 6, 0.6);
    g.audio.play('summon', { element: 'spatial' });
  }
  travelTo(id) {
    const C = CIRCLES.find((c) => c.id === id);
    if (!C || !this.isDiscovered(id)) return;
    this.teleportTo(C.x + 5, C.z + 5);
    bus.emit('toast', { text: `✦ Teleported to ${C.name}` });
  }
  recall() {
    const p = this.game.player.pos;
    let best = null, bd = Infinity;
    for (const C of CIRCLES) if (this.isDiscovered(C.id)) { const d = Math.hypot(p.x - C.x, p.z - C.z); if (d < bd) { bd = d; best = C; } }
    if (best) this.travelTo(best.id);
  }
}
void THREE;
