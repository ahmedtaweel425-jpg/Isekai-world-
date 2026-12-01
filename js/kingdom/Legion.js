import { xpUnit } from '../progression/XpCurve.js';
import * as THREE from 'three';
import { MeshKit, SHARED } from '../character/CharacterBuilder.js';
import { buildDragon } from '../world/MonsterModels.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// Legion Siege Battles: two armies of armoured knights and artillery mages (each army is a couple
// of InstancedMeshes — cheap even on Mobile Lite) plus dragon riders overhead. The player fights in
// the melee, gives orders (Charge / Hold / Barrage / Dragon Strike) and can rout the enemy by
// slaying their general.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const { part, UNIT, bake } = MeshKit;
function unitGeo(type, team) {
  const g = MeshKit.root(), tc = team ? 0x2a4ab0 : 0xa01830, steel = 0xa8b0bc;
  if (type === 'knight') {
    part(g, UNIT.box, steel, 0, 1.05, 0, 0.6, 0.75, 0.38); part(g, UNIT.box, tc, 0, 0.62, 0, 0.62, 0.35, 0.4);
    part(g, UNIT.sphereLo, steel, 0, 1.62, 0, 0.22, 0.25, 0.22); part(g, UNIT.box, tc, 0, 1.82, 0, 0.06, 0.18, 0.3);
    for (const s of [-1, 1]) part(g, UNIT.box, 0x3a3a44, s * 0.16, 0.25, 0, 0.18, 0.5, 0.2);
    part(g, UNIT.box, tc, -0.38, 1.0, 0.18, 0.08, 0.7, 0.5); part(g, UNIT.box, 0xe8c060, -0.42, 1.0, 0.18, 0.02, 0.2, 0.2);
    part(g, UNIT.cyl, 0x5a3a2a, 0.36, 1.3, 0.25, 0.03, 2.4, 0.03, { rx: 0.25 }); part(g, UNIT.cone, steel, 0.36, 2.48, 0.55, 0.07, 0.3, 0.07, { rx: 0.25 });
  } else {
    part(g, UNIT.cone, tc, 0, 0.75, 0, 0.42, 1.5, 0.42); part(g, UNIT.sphereLo, 0xf2d2b6, 0, 1.62, 0, 0.2, 0.22, 0.2);
    part(g, UNIT.cone, tc, 0, 1.95, 0, 0.28, 0.5, 0.28); part(g, UNIT.cyl, 0x5a3a2a, 0.32, 1.1, 0.1, 0.025, 1.7, 0.025);
    part(g, UNIT.oct, team ? 0x60c0ff : 0xff6040, 0.32, 2.0, 0.1, 0.09, 0.14, 0.09, { glow: true });
  }
  bake(g, false);
  const out = {}; g.traverse((o) => { if (o.isMesh && o.material === SHARED.toon) out.toon = o.geometry; if (o.isMesh && o.material === SHARED.glow) out.glow = o.geometry; });
  return out;
}

export class Legion {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.active = null; this.geos = {}; this.buildOrders();
    const pl = game.player, resolve = pl.resolveAttack.bind(pl);
    const fwd = () => V3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
    pl.resolveAttack = (...a) => { const r = resolve(...a); if (this.active) this.playerHit(2.8, pl.atk * 2.4, pl.pos.clone().addScaledVector(fwd(), 1.8)); return r; };
    bus.on('skill:cast', ({ ult }) => {
      if (!this.active) return;
      const at = pl.lockTarget?.alive ? pl.lockTarget.pos.clone() : pl.pos.clone().addScaledVector(fwd(), ult ? 10 : 7);
      const n = this.playerHit(ult ? 14 : 7, pl.atk * (ult ? 12 : 4) * (game.expansion?.classes?.spellPower() || 1), at);
      if (n) game.particles.burst({ pos: at.setY(at.y + 1), count: 20, color: 0xffd36a, color2: 0xffffff, speed: 8, up: 4, life: 0.5, size: 0.5 });
    });
  }
  buildOrders() {
    const el = document.createElement('div'); el.className = 'legion-hud hidden';
    el.innerHTML = `<div class="lg-bar"><span class="lg-a"></span><div class="lg-track"><i class="lg-fa"></i><i class="lg-fe"></i></div><span class="lg-e"></span></div>
      <div class="lg-orders"><button class="btn small" data-o="charge">⚔ Charge</button><button class="btn small" data-o="hold">🛡 Hold</button><button class="btn small" data-o="barrage">🔥 Barrage</button><button class="btn small" data-o="dragon">🐉 Dragon Strike</button><button class="btn small danger" data-o="retreat">🏳</button></div>`;
    document.getElementById('ui-root').appendChild(el);
    el.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.order(b.dataset.o); }));
    el.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); this.order(b.dataset.o); }, { passive: false }));
    this.hud = el;
  }
  // ---------------------------------------------------------------------------------------------
  start(opts = {}) {
    if (this.active) return;
    const g = this.game, pl = g.player, lite = g.edition?.key === 'mobile';
    const nK = lite ? 56 : 96, nM = lite ? 14 : 24;
    const enemyMul = opts.enemyMul ?? 1, allyMul = opts.allyMul ?? 1;
    const dir = V3(Math.sin(pl.facing), 0, Math.cos(pl.facing)), side = V3(dir.z, 0, -dir.x);
    const front = pl.pos.clone().addScaledVector(dir, 6);
    const U = []; // units: { team, type, x, z, hp, max, atk, cd, alive, ti }
    const spawnArmy = (team, center, facing) => {
      for (let i = 0; i < nK + nM; i++) {
        const type = i < nK ? 'knight' : 'mage', row = type === 'knight' ? Math.floor(i / 16) : 4 + Math.floor((i - nK) / 12), col = type === 'knight' ? i % 16 : (i - nK) % 12;
        const p = center.clone().addScaledVector(side, (col - (type === 'knight' ? 7.5 : 5.5)) * 2.2).addScaledVector(facing, -row * 2.4);
        const mul = team ? allyMul : enemyMul;
        U.push({ team, type, x: p.x, z: p.z, hp: (type === 'knight' ? 120 : 70) * mul * (1 + pl.level * 0.08), max: 0, atk: (type === 'knight' ? 9 : 22) * mul * (1 + pl.level * 0.06), cd: Math.random(), alive: true, t: null, re: Math.random() * 0.5, bob: Math.random() * 6 });
        U.at(-1).max = U.at(-1).hp;
      }
    };
    spawnArmy(1, front.clone().addScaledVector(dir, -4), dir);
    spawnArmy(0, front.clone().addScaledVector(dir, 46), dir.clone().negate());
    // instanced rendering: one mesh per (team, type) + glowing staff tips
    const meshes = [];
    for (const team of [0, 1]) for (const type of ['knight', 'mage']) {
      const k = type + team; this.geos[k] = this.geos[k] || unitGeo(type, team);
      const list = U.filter((u) => u.team === team && u.type === type);
      const im = new THREE.InstancedMesh(this.geos[k].toon, SHARED.struct, list.length); im.frustumCulled = false;
      g.renderer.scene.add(im); meshes.push({ im, list });
      if (this.geos[k].glow) { const gm = new THREE.InstancedMesh(this.geos[k].glow, SHARED.glow, list.length); gm.frustumCulled = false; g.renderer.scene.add(gm); meshes.push({ im: gm, list }); }
    }
    // dragon riders (2 per side)
    const dragons = [];
    for (const team of [0, 1]) for (let i = 0; i < (lite ? 1 : 2); i++) {
      const d = buildDragon(team ? 0x3a80d8 : 0xc8302a, team ? 0xc0e8ff : 0xffb080, 1.6, 0xffd040);
      d.root.traverse((o) => { if (o.userData.outline) o.visible = false; });
      g.renderer.scene.add(d.root); dragons.push({ d, team, a: Math.random() * 6, cd: 3 + Math.random() * 3 });
    }
    // enemy general (a real boss-type entity) behind the enemy lines
    const gp = front.clone().addScaledVector(dir, 62); gp.y = g.terrain.getHeight(gp.x, gp.z);
    const general = g.spawner.spawnEnemy('orc', gp, pl.level + 4);
    if (general) { general.name = opts.generalName || 'Enemy Legion General'; general.maxHp *= 6 * enemyMul; general.hp = general.maxHp; general.atk *= 1.6; general.isBoss = true; general.elite = true; }
    this.active = { U, meshes, dragons, general, center: front.clone().addScaledVector(dir, 22), dir, mode: 'charge', cds: { barrage: 0, dragon: 0 }, t: 0, opts };
    this.hud.classList.remove('hidden'); document.body.classList.add('in-legion');
    g.ui.closeAll();
    g.expansion?.banner('⚔ LEGION SIEGE BATTLE', (opts.title || 'CRUSH THE ENEMY LEGION — OR SLAY ITS GENERAL').toUpperCase(), '#ffd36a');
    g.audio?.play('domain', { element: 'fire', dur: 2 });
  }
  order(o) {
    const A = this.active, g = this.game; if (!A) return;
    if (o === 'charge' || o === 'hold') { A.mode = o; bus.emit('toast', { text: o === 'charge' ? '⚔ "CHAAARGE!" — your legion advances!' : '🛡 Shield wall! Your legion holds the line.' }); }
    else if (o === 'retreat') this.end(false, 'retreated');
    else if (A.cds[o] > 0) bus.emit('toast', { text: `⏳ ${o === 'barrage' ? 'Artillery' : 'Dragon riders'} ready in ${Math.ceil(A.cds[o])}s` });
    else if (o === 'barrage') {
      A.cds.barrage = 20;
      const foes = A.U.filter((u) => u.alive && !u.team); if (!foes.length) return;
      const c = foes[Math.floor(Math.random() * foes.length)];
      for (let i = 0; i < 6; i++) setTimeout(() => this.blast(c.x + (Math.random() - 0.5) * 10, c.z + (Math.random() - 0.5) * 10, 5, 260, 1, 0xff6020), i * 180);
      bus.emit('toast', { text: '🔥 Artillery mages unleash a meteor barrage!' });
    } else if (o === 'dragon') {
      A.cds.dragon = 30;
      for (const D of A.dragons) if (D.team) D.strike = 3;
      bus.emit('toast', { text: '🐉 Your dragon riders dive and breathe fire across the enemy lines!' });
    }
  }
  blast(x, z, r, dmg, team, color) {
    const g = this.game, A = this.active; if (!A) return;
    const p = V3(x, g.terrain.getHeight(x, z), z);
    g.fx.ring(p, color, r, 0.4); g.particles.burst({ pos: p.clone().setY(p.y + 1), count: 18, color, color2: 0xffd040, speed: 7, up: 5, life: 0.6, size: 0.6 });
    for (const u of A.U) if (u.alive && u.team !== team && (u.x - x) ** 2 + (u.z - z) ** 2 < r * r) u.hp -= dmg * (0.6 + Math.random() * 0.4);
    if (team === 0 && g.player.pos.distanceToSquared(p) < r * r) g.world.damage(g.player, dmg * 0.25, {});
  }
  // the player's blows and spells also land on enemy soldiers
  playerHit(radius, dmg, at) {
    const A = this.active; if (!A) return 0;
    let n = 0;
    for (const u of A.U) if (u.alive && !u.team && (u.x - at.x) ** 2 + (u.z - at.z) ** 2 < radius * radius) { u.hp -= dmg; n++; }
    return n;
  }
  update(dt) {
    const A = this.active; if (!A) return;
    const g = this.game, pl = g.player, terr = g.terrain;
    A.t += dt; for (const k in A.cds) A.cds[k] = Math.max(0, A.cds[k] - dt);
    const alive = [A.U.filter((u) => u.alive && !u.team), A.U.filter((u) => u.alive && u.team)];
    const strength = g.expansion?.royal?.legionMul?.() || 1;
    for (const u of A.U) {
      if (!u.alive) continue;
      if (u.hp <= 0) { u.alive = false; u.dead = 0; continue; }
      u.re -= dt;
      if (u.re <= 0 || !u.t?.alive) { u.re = 0.6; let best = null, bd = Infinity; for (const o of alive[u.team ? 0 : 1]) { const d = (o.x - u.x) ** 2 + (o.z - u.z) ** 2; if (d < bd) { bd = d; best = o; } } u.t = best; }
      const t = u.t; if (!t) continue;
      const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz) || 1, range = u.type === 'mage' ? 16 : 1.5;
      const hold = u.team && A.mode === 'hold';
      if (d > range && !(hold && d > 8)) { const sp = (u.type === 'mage' ? 2.6 : 3.4) * dt; u.x += dx / d * sp; u.z += dz / d * sp; }
      u.yaw = Math.atan2(dx, dz);
      u.cd -= dt;
      if (d <= range + 0.3 && u.cd <= 0) {
        const mul = u.team ? strength : 1;
        if (u.type === 'mage') { u.cd = 2.6; const tx = t.x, tz = t.z; setTimeout(() => this.blast(tx, tz, 2.6, u.atk * mul, u.team, u.team ? 0x60c0ff : 0xff6040), 350); }
        else { u.cd = 0.9; t.hp -= u.atk * mul * (0.7 + Math.random() * 0.6); }
      }
      // enemies near the player strike the player
      if (!u.team && u.type === 'knight' && u.cd > 0.85 && (pl.pos.x - u.x) ** 2 + (pl.pos.z - u.z) ** 2 < 2.6) g.world.damage(pl, u.atk * 0.6, { melee: true });
    }
    // soldiers bump out of the player's way
    for (const u of A.U) if (u.alive) { const dx = u.x - pl.pos.x, dz = u.z - pl.pos.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { u.x += dx / d * (1.1 - d); u.z += dz / d * (1.1 - d); } }
    // instance matrices
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = V3(1, 1, 1), up = V3(0, 1, 0);
    for (const { im, list } of A.meshes) {
      list.forEach((u, i) => {
        if (!u.alive) { u.dead = (u.dead || 0) + dt; }
        const y = terr.getHeight(u.x, u.z) + (u.alive ? Math.abs(Math.sin(A.t * 7 + u.bob)) * 0.12 : -Math.min(2, u.dead));
        q.setFromAxisAngle(up, u.yaw || 0);
        if (!u.alive) q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.min(1.4, u.dead * 3)));
        m4.compose(V3(u.x, y, u.z), q, u.alive || u.dead < 1.5 ? s1 : V3(0, 0, 0));
        im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
    }
    // dragon riders circle and breathe fire on the enemy
    for (const D of A.dragons) {
      D.a += dt * 0.5; const c = A.center, r = 30;
      const x = c.x + Math.cos(D.a + D.team * Math.PI) * r, z = c.z + Math.sin(D.a + D.team * Math.PI) * r;
      D.d.root.position.set(x, terr.getHeight(x, z) + 22, z); D.d.root.rotation.y = -D.a + (D.team ? 0 : Math.PI);
      D.d.animate(dt, { move: 1, speed: 6, flying: true, action: D.strike > 0 ? 'cast' : null });
      D.cd -= dt; if (D.strike > 0) D.strike -= dt;
      if (D.cd <= 0 || D.strike > 0) {
        D.cd = 4 + Math.random() * 3;
        const foes = alive[D.team ? 0 : 1]; if (foes.length) { const f = foes[Math.floor(Math.random() * foes.length)]; this.blast(f.x, f.z, 4, (D.strike > 0 ? 160 : 70) * (D.team ? strength : 1), D.team, D.team ? 0x80d0ff : 0xff5020); }
      }
    }
    // HUD + victory
    const na = alive[1].length, ne = alive[0].length, tot = (na + ne) || 1;
    this.hud.querySelector('.lg-a').textContent = `🛡 ${na}`; this.hud.querySelector('.lg-e').textContent = `${ne} ⚔`;
    this.hud.querySelector('.lg-fa').style.width = (na / tot * 100) + '%'; this.hud.querySelector('.lg-fe').style.width = (ne / tot * 100) + '%';
    const total = A.U.length / 2;
    if (ne <= total * 0.12 || (A.general && !A.general.alive)) this.end(true, A.general && !A.general.alive ? 'general' : 'rout');
    else if (na <= total * 0.1 || !pl.alive) this.end(false, 'defeat');
  }
  end(win, why) {
    const A = this.active; if (!A) return;
    const g = this.game, pl = g.player;
    this.active = null; this.hud.classList.add('hidden'); document.body.classList.remove('in-legion');
    for (const { im } of A.meshes) { im.removeFromParent(); im.dispose(); }
    for (const D of A.dragons) D.d.root.removeFromParent();
    if (A.general?.alive) A.general.removeMe = true;
    if (win) {
      const gold = 800 + pl.level * 120;
      pl.addGold(gold); pl.addXp(xpUnit(pl.level) * 15, 'event');
      g.expansion?.banner('🏆 VICTORY', why === 'general' ? 'THE ENEMY GENERAL HAS FALLEN — THE LEGION ROUTS' : 'THE ENEMY LEGION IS BROKEN', '#ffd36a');
      bus.emit('toast', { text: `🏆 Victory! +${gold} gold`, cls: 'levelup' });
    } else g.expansion?.banner(why === 'retreated' ? '🏳 RETREAT' : '☠ DEFEAT', why === 'retreated' ? 'YOUR LEGION FALLS BACK' : 'YOUR LEGION HAS BEEN BROKEN', '#ff6070');
    A.opts.onEnd?.(win);
  }
}
