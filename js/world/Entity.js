import * as THREE from 'three';
import { StatusEffects } from '../skills/StatusEffects.js';

let NEXT_ID = 1;
// Base for every living thing in the world (player, monsters, allies, summons).
export class Entity {
  constructor(world, opts = {}) {
    this.id = NEXT_ID++;
    this.world = world;
    this.root = opts.root || new THREE.Group();
    this.pos = this.root.position;
    this.vel = new THREE.Vector3();
    this.team = opts.team || 'enemy';
    this.kind = opts.kind || 'entity';
    this.name = opts.name || 'Entity';
    this.radius = opts.radius ?? 0.5;
    this.height = opts.height ?? 1.8;
    this.maxHp = opts.hp ?? 100; this.hp = this.maxHp;
    this.atk = opts.atk ?? 10;
    this.def = opts.def ?? 0;
    this.speed = opts.speed ?? 4;
    this.level = opts.level ?? 1;
    this.isBoss = !!opts.isBoss;
    this.facing = 0;
    this.alive = true;
    this.grounded = true;
    this.status = new Map();
    this.slowMul = 1; this.localTime = 1; this.vulnMul = 1; this.stunned = false; this.feared = false;
    this.shield = 0;
    this.invuln = 0;
    this.flying = false;
    this.mass = opts.mass ?? 1;
    this.hurtT = 0;
    this.xpValue = opts.xp ?? 10;
    this.goldValue = opts.gold ?? 5;
    this.removeMe = false;
    this.deadT = 0;
    this.lastHitBy = null;
  }
  get timeMul() { return this.localTime * (this.stunned ? 0 : 1); }
  heal(amount, silent = false) {
    if (!this.alive || amount <= 0) return;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (!silent && this.hp - before >= 1) this.world.fx.damageNumber(this.pos.clone().setY(this.pos.y + this.height), '+' + Math.round(this.hp - before), { heal: true });
  }
  applyPhysics(dt) {
    const g = this.world.getHeight(this.pos.x, this.pos.z, this.pos.y);
    // knockback / external velocity
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if (!this.flying) {
      this.vel.y -= 28 * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= g) { this.pos.y = g; if (this.vel.y < 0) this.vel.y = 0; this.grounded = true; } else this.grounded = false;
    } else {
      this.pos.y += this.vel.y * dt;
      this.vel.y *= Math.max(0, 1 - 4 * dt);
      if (this.pos.y < g) this.pos.y = g;
    }
    const fr = this.grounded ? 8 : 1.5;
    this.vel.x *= Math.max(0, 1 - fr * dt); this.vel.z *= Math.max(0, 1 - fr * dt);
    this.world.clampToWorld(this.pos);
  }
  knockback(dir, force) {
    const k = force / this.mass * (this.isBoss ? 0.15 : 1);
    this.vel.x += dir.x * k; this.vel.z += dir.z * k;
    if (dir.y) this.vel.y += dir.y * k;
  }
  updateStatus(dt) { StatusEffects.update(this, dt, this.world); }
  onDamaged() {}
  onDeath() {}
  update() {}
  dispose() {}
}
