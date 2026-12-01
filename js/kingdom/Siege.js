import { xpUnit } from '../progression/XpCurve.js';
import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { REGIONS } from '../world/Regions.js';
import { BUILD_TYPES } from './Kingdom.js';
import { rand, pick, TAU } from '../core/utils.js';

const ATTACKERS = {
  bloodmoon: { name: 'Blood Moon Demon Legion', mobs: ['demon_soldier', 'imp', 'skeleton', 'orc', 'darkmage'], boss: 'demon_general' },
  netheris: { name: 'Army of Netheris', mobs: ['demon_soldier', 'imp', 'darkmage'], boss: 'demon_general' },
  aurelia: { name: 'Aurelian Royal Army', mobs: ['royal_knight', 'royal_knight', 'elf_ranger'], boss: 'fallen_hero' },
  sylvanor: { name: 'Sylvan Host', mobs: ['elf_ranger', 'elf_ranger', 'griffin', 'golem'], boss: 'behemoth' },
  valkorath: { name: 'Valkorath War-Clans', mobs: ['orc', 'golem', 'wyvern', 'goblin'], boss: 'storm_titan' },
};

// Blood Moon & war sieges against your kingdom (or Aurelia before you found one).
export class Siege {
  constructor(game) {
    this.game = game;
    this.active = false; this.warning = 0;
    this.wave = 0; this.waves = 3; this.waveT = 0;
    this.attackers = []; this.structs = [];
    this.towerT = new Map();
    this.attacker = null;
  }
  get K() { return this.game.kingdom; }
  target() {
    if (this.K.founded) return { x: this.K.center.x, z: this.K.center.z, name: this.K.d.name, own: true };
    return { x: 0, z: -78, name: 'Aurelia', own: false };
  }
  // ------------------------------------------------------------------ structures
  buildStructList() {
    this.structs = [];
    const tgt = this.target();
    if (tgt.own) {
      for (const o of this.K.objs.values()) if (o.structure && !o.structure.ruined) this.structs.push({ s: o.structure, obj: o, pos: new THREE.Vector3(o.x, o.y, o.z), radius: (o.def.w || 6) * 0.5, tower: BUILD_TYPES[o.structure.type]?.tower });
      const walls = this.K.d.structures.find((x) => x.type === 'walls');
      if (walls && !walls.ruined) for (const w of this.K.wallObjs) this.structs.push({ s: walls, obj: w, pos: new THREE.Vector3(w.x, w.y, w.z), radius: 6, wall: true });
    } else {
      const fake = { type: 'keep', level: 3, hp: 12000 };
      this.aureliaKeep = fake;
      this.structs.push({ s: fake, obj: null, pos: new THREE.Vector3(0, 6, -78), radius: 20 });
    }
  }
  nearestStructure(pos) {
    let best = null, bd = Infinity;
    for (const st of this.structs) {
      if (st.s.ruined || st.s.hp <= 0) continue;
      const d = (st.pos.x - pos.x) ** 2 + (st.pos.z - pos.z) ** 2 - (st.wall ? 400 : 0);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  }
  attackStructure(e, st) {
    const g = this.game;
    const T = e.T;
    const mul = T.siege === 'ram' ? 4 : T.siege === 'catapult' ? 3 : e.isBoss ? 2 : 1;
    const def = this.K.founded ? this.K.bonuses().defense || 0 : 0.3;
    const dmg = e.atk * mul * (1 - Math.min(0.7, def));
    const hitPos = st.pos.clone().add(new THREE.Vector3(rand(-2, 2), 3, rand(-2, 2)));
    const apply = () => {
      if (st.s.ruined) return;
      st.s.hp -= dmg;
      g.particles.burst({ pos: hitPos, count: 16, color: 0x8a7a6a, speed: 7, up: 4, gravity: 14, life: 0.8, size: 0.6, shape: 3, additive: false });
      g.fx.flash(hitPos, 0xff8040, 2, 0.25);
      if (st.pos.distanceTo(g.player.pos) < 60) g.audio.play('explosion', { pos: hitPos, element: 'earth' });
      if (st.s.hp <= 0) this.destroy(st);
    };
    if (T.siege === 'catapult') {
      g.fx.telegraph(st.pos.clone().setY(g.terrain.getHeight(st.pos.x, st.pos.z)), 5, 1.2, 0xff4020);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6020 }));
      const from = e.pos.clone().setY(e.pos.y + 4);
      g.fx.spawn(ball, 1.2, (t) => { ball.position.lerpVectors(from, hitPos, t); ball.position.y += Math.sin(t * Math.PI) * 25; if (Math.random() < 0.6) g.particles.burst({ pos: ball.position, count: 1, color: 0xff6020, speed: 1, life: 0.5, size: 1.2 }); });
      g.caster.after(1.2, apply);
    } else apply();
  }
  destroy(st) {
    const g = this.game;
    st.s.hp = 0; st.s.ruined = true;
    if (st.obj) { st.obj.group.scale.y *= 0.35; if (st.wall) for (const w of this.K.wallObjs) w.group.scale.y = 0.35; }
    g.fx.flash(st.pos.clone().setY(st.pos.y + 4), 0xff6020, 8, 0.5);
    g.particles.burst({ pos: st.pos.clone().setY(st.pos.y + 3), count: 50, color: 0x6a5a4a, speed: 12, up: 8, gravity: 14, life: 1.5, size: 1, shape: 3, additive: false });
    g.rig.addShake(0.4);
    const nm = BUILD_TYPES[st.s.type]?.name || 'Structure';
    bus.emit('toast', { text: `🔥 ${nm} has been destroyed!` });
    if (st.s.type === 'keep') this.end(false);
  }
  // ------------------------------------------------------------------ lifecycle
  schedule(dt) {
    const K = this.K;
    if (this.active) return;
    K.d.siegeT -= dt;
    const warnAt = 60 + K.ministerSkill('spymaster') * 15;
    if (K.d.siegeT <= warnAt && !this.warning) {
      this.warning = 1;
      const war = this.pickAttacker();
      this.attacker = war;
      const tgt = this.target();
      bus.emit('toast', { text: war === 'bloodmoon' ? `🌑 The Blood Moon is rising… a demon legion will besiege ${tgt.name} in ${Math.round(K.d.siegeT)}s!` : `⚔ The ${ATTACKERS[war].name} marches on ${tgt.name}! (${Math.round(K.d.siegeT)}s)`, cls: 'levelup' });
      this.game.audio.play('roar');
    }
    if (K.d.siegeT <= 0) this.start();
  }
  pickAttacker() {
    const wars = ['aurelia', 'sylvanor', 'valkorath', 'netheris'].filter((k) => this.K.founded && this.K.isAtWar(k) && k !== 'netheris');
    if (wars.length && Math.random() < 0.6) return pick(wars);
    return this.K.founded && this.K.isAtWar('netheris') && Math.random() < 0.3 ? 'netheris' : 'bloodmoon';
  }
  start(attacker) {
    const g = this.game;
    this.attacker = attacker || this.attacker || 'bloodmoon';
    this.active = true; this.warning = 0;
    this.wave = 0; this.waveT = 0;
    this.waves = this.K.founded ? 3 + Math.min(2, Math.floor(this.K.d.day / 10)) : 3;
    this.attackers = [];
    this.buildStructList();
    g.sky.bloodMoon = this.attacker === 'bloodmoon';
    if (g.sky.bloodMoon) g.sky.time = 0.9;
    const tgt = this.target();
    bus.emit('toast', { text: `🩸 SIEGE! ${ATTACKERS[this.attacker].name} attacks ${tgt.name}! Defend the keep!`, cls: 'levelup' });
    g.audio.play('roar');
    // allied kingdoms send help
    if (this.K.founded) for (const k of this.K.allies()) {
      for (let i = 0; i < 4; i++) {
        const e = g.spawner.spawnEnemy(k === 'aurelia' ? 'royal_knight' : k === 'sylvanor' ? 'elf_ranger' : 'orc', new THREE.Vector3(tgt.x + rand(-10, 10), 0, tgt.z + rand(-10, 10)), g.player.level, { team: 'militia' });
        e.team = 'militia'; e.allyT = 240;
      }
      bus.emit('toast', { text: `🤝 ${REGIONS[k].short} sends reinforcements!` });
    }
    this.nextWave();
  }
  nextWave() {
    const g = this.game;
    this.wave++;
    this.waveT = 0;
    const A = ATTACKERS[this.attacker];
    const tgt = this.target();
    const lvl = Math.max(this.K.founded ? 5 : 3, g.player.level - 1 + this.wave);
    const ang = rand(0, TAU);
    const R = this.K.founded ? 125 : 150;
    const cx = tgt.x + Math.cos(ang) * R, cz = tgt.z + Math.sin(ang) * R;
    const n = 6 + this.wave * 3 + (this.K.founded ? Math.floor(this.K.d.structures.length / 3) : 2);
    const siegeTarget = new THREE.Vector3(tgt.x, 0, tgt.z);
    const add = (type, dx = 0, dz = 0) => {
      const e = g.spawner.spawnEnemy(type, new THREE.Vector3(cx + dx + rand(-8, 8), 0, cz + dz + rand(-8, 8)), lvl, { siegeTarget });
      e.siegeTarget = siegeTarget; e.home = siegeTarget.clone();
      this.attackers.push(e);
    };
    for (let i = 0; i < n; i++) add(pick(A.mobs));
    if (this.wave >= 2) add('ram');
    if (this.wave >= 3) { add('catapult', 10, 0); add('catapult', -10, 0); }
    if (this.wave === this.waves) add(A.boss);
    g.fx.pillar(new THREE.Vector3(cx, g.terrain.getHeight(cx, cz), cz), 0xff2040, 6, 60, 2);
    bus.emit('toast', { text: `⚠ Siege wave ${this.wave}/${this.waves} approaches from the ${['east', 'south', 'west', 'north'][Math.round(((ang % TAU) + TAU) % TAU / (Math.PI / 2)) % 4]}!` });
  }
  end(win) {
    const g = this.game, K = this.K;
    this.active = false;
    g.sky.bloodMoon = false;
    K.d.siegeT = rand(900, 1200);
    for (const e of this.attackers) if (e.alive) { e.siegeTarget = null; e.alive = false; e.removeMe = true; }
    this.attackers = [];
    if (win) {
      const reward = 600 * this.waves;
      if (K.founded) { K.d.treasury += reward; K.d.morale = Math.min(100, K.d.morale + 15); K.log(`Siege repelled! +${reward} treasury.`); }
      g.player.addGold(reward * (K.founded ? 0.5 : 1));
      g.player.addXp(xpUnit(g.player.level) * 2 * this.waves, 'event');
      g.guild.addPoints(60 * this.waves);
      g.inventory.add(pick(['elixir', 'phoenix', 'adamantite', 'dragon_scale']), 1);
      bus.emit('toast', { text: `🏆 SIEGE REPELLED! The realm celebrates. (+${reward} gold)`, cls: 'levelup' });
      g.audio.play('levelup');
    } else {
      if (K.founded) { const loss = Math.round(K.d.treasury * 0.3); K.d.treasury -= loss; K.d.morale = Math.max(0, K.d.morale - 25); K.log(`The keep fell! Lost ${loss} gold.`); }
      for (const st of this.structs) if (st.s.type === 'keep') { st.s.ruined = false; st.s.hp = K.maxHp ? K.maxHp(st.s) : 1000; if (st.obj) st.obj.group.scale.y /= 0.35; }
      bus.emit('toast', { text: '💀 The keep has fallen… The invaders plunder the realm. Repair your buildings in the Throne Hall.', cls: 'levelup' });
    }
    bus.emit('kingdom:changed');
  }
  update(dt) {
    const g = this.game;
    if (g.dungeon?.active) return;
    this.schedule(dt);
    if (!this.active) return;
    this.waveT += dt;
    this.attackers = this.attackers.filter((e) => e.alive);
    if (this.attackers.length <= 2 && this.waveT > 8) {
      if (this.wave >= this.waves) { if (this.attackers.length === 0) this.end(true); }
      else this.nextWave();
    } else if (this.waveT > 110 && this.wave < this.waves) this.nextWave();
    // defensive towers
    for (const st of this.structs) {
      if (!st.tower || st.s.ruined) continue;
      let t = this.towerT.get(st) || 0;
      t -= dt;
      if (t <= 0) {
        const top = st.pos.clone(); top.y += 12 + st.s.level * 3;
        const e = g.world.nearestHostile(top, 'player', st.tower.range, null, -1);
        if (e) {
          t = st.tower.rate;
          const caster = { pos: top, team: 'player', facing: Math.atan2(e.pos.x - top.x, e.pos.z - top.z), height: 0, atk: 10, alive: true, scale: 0 };
          g.caster.castBolt(caster, st.tower.el, st.tower.dmg * st.s.level * (1 + g.player.level * 0.05), e, { homing: true, speed: 40, scale: st.tower.el === 'plasma' ? 1.5 : 0.8 });
        } else t = 0.5;
      }
      this.towerT.set(st, t);
    }
  }
  status() {
    if (!this.active) return null;
    const keep = this.structs.find((s) => s.s.type === 'keep');
    return { wave: this.wave, waves: this.waves, foes: this.attackers.length, keep: keep ? Math.max(0, keep.s.hp) / (this.K.founded ? this.K.maxHp(keep.s) : 12000) : 1, name: ATTACKERS[this.attacker].name, target: this.target().name };
  }
}
