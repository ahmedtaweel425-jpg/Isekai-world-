import * as THREE from 'three';
import { MeshKit } from '../character/CharacterBuilder.js';
import { CONTINENTS } from './Geography.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// Sea & sky travel between continents. Ships sail real routes through the straits and across the
// ocean (you ride on deck the whole way); airships fly over everything at cloud height.
// Arriving somewhere for the first time also attunes a Spatial Warp Gate there.
// ================================================================================================
const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const ROUTES = {
  // Aurelia East Harbor ⇄ Dragon Archipelago (via the diamond strait and the eastern strait)
  dragon: { name: 'Dragon Archipelago', to: 'dragon', from: 'aurelia', pts: [V(400, 228), V(520, 108), V(640, 0), V(900, -20), V(1250, -90), V(1640, -150)], land: V(1880, -120) },
  // Aurelia South Harbor ⇄ Calamity Continent (via the southern strait)
  calamity: { name: 'Uncharted Calamity Continent', to: 'calamity', from: 'aurelia', pts: [V(150, 478), V(40, 588), V(0, 680), V(-10, 950), V(-60, 1250), V(-110, 1470)], land: V(-120, 1950) },
};
const AIR = {
  dragon: { name: 'Dragon Archipelago (Airship)', land: V(2150, -260), to: 'dragon' },
  calamity: { name: 'Calamity Continent (Airship)', land: V(-120, 1880), to: 'calamity' },
  sylvanor: { name: 'Sylvanor Eternal Forest (Airship)', land: V(-560, -470), to: 'sylvanor' },
  valkorath: { name: 'Valkorath Volcanic Peaks (Airship)', land: V(560, -470), to: 'valkorath' },
  netheris: { name: 'Netheris Dark Continent (Airship)', land: V(500, 450), to: 'netheris' },
};

export class Voyage {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.discovered = exp.d.discovered || {};
    this.d = exp.d;
    this.v = null;
    this.harbors = [];
    // coastlines are organic, so snap every route waypoint to the nearest deep-enough water
    for (const R of Object.values(ROUTES)) if (!R.snapped) { R.pts = this.deepen(R.pts.map((q) => this.wet(q))); R.snapped = true; }
    this.skipBtn = document.createElement('button');
    this.skipBtn.className = 'btn gold voyage-skip hidden'; this.skipBtn.textContent = '⏩ Faster';
    this.skipBtn.onclick = () => { if (this.v) this.v.fast = !this.v.fast; this.skipBtn.textContent = this.v?.fast ? '▶ Normal' : '⏩ Faster'; };
    document.getElementById('ui-root').appendChild(this.skipBtn);
    // harbors in Aurelia + arrival docks on the far continents
    this.harbor(ROUTES.dragon.pts[0], 'Aurelia East Harbor', [ROUTES.dragon]);
    this.harbor(ROUTES.calamity.pts[0], 'Aurelia South Harbor', [ROUTES.calamity]);
    this.harbor(ROUTES.dragon.pts.at(-1), 'Stormwatch Docks (Dragon Archipelago)', [{ ...ROUTES.dragon, back: true }]);
    this.harbor(ROUTES.calamity.pts.at(-1), 'Wreckers\' Landing (Calamity)', [{ ...ROUTES.calamity, back: true }]);
    // arrival warp gates
    for (const k of ['dragon', 'calamity']) {
      const L = this.landing(ROUTES[k].pts.at(-1), ROUTES[k].land);
      exp.realms.gate(L.clone().add(V(6, 0, 0)), 0x9ae8ff, `Spatial Warp Gate · ${ROUTES[k].name}`, () => this.warpMenu());
    }
  }
  wet(p) {
    const T = this.game.terrain;
    if (T.getHeight(p.x, p.z) < -3) return p;
    for (let r = 6; r <= 160; r += 6) for (let a = 0; a < Math.PI * 2; a += 0.3) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (T.getHeight(x, z) < -3) return V(x, z); }
    return p;
  }
  // bend a route around the shallows between two waypoints, so no ship ever sails across a sandbank
  deepen(pts) {
    const T = this.game.terrain, D = -1.2;
    for (let pass = 0; pass < 6; pass++) {
      const out = [pts[0]]; let bent = false;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], n = Math.ceil(a.distanceTo(b) / 4); let worst = D, at = null;
        for (let k = 1; k < n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n, h = T.getHeight(x, z); if (h > worst) { worst = h; at = V(x, z); } }
        if (at) { const w = this.wet(at); if (w !== at) { out.push(w); bent = true; } }
        out.push(b);
      }
      pts = out; if (!bent) break;
    }
    return pts;
  }
  // nearest dry land on the line from a sea point toward a continent centre
  landing(from, toward) {
    const T = this.game.terrain, d = toward.clone().sub(from), len = d.length(); d.normalize();
    for (let s = 0; s < len; s += 4) { const x = from.x + d.x * s, z = from.z + d.z * s, h = T.getHeight(x, z); if (h > 1.6) return V(x + d.x * 8, z + d.z * 8, T.getHeight(x + d.x * 8, z + d.z * 8)); }
    return V(toward.x, toward.z, T.getHeight(toward.x, toward.z));
  }
  harbor(p, name, routes) {
    const g = this.game, { part, UNIT, bake } = MeshKit;
    const shore = this.landing(p, routes[0].back ? routes[0].land : V(0, 0));
    const dir = p.clone().setY(0).sub(shore.clone().setY(0)).normalize(), yaw = Math.atan2(dir.x, dir.z);
    const root = MeshKit.root();
    const len = Math.min(40, shore.clone().setY(0).distanceTo(p.clone().setY(0)) + 6);
    part(root, UNIT.box, 0x8a6040, 0, 0.6, len / 2, 4.2, 0.3, len);
    for (let i = 0; i <= len; i += 4) for (const s of [-1, 1]) part(root, UNIT.cyl, 0x5a3a28, s * 2, -1.2, i, 0.25, 4, 0.25);
    for (let i = 4; i <= len; i += 10) for (const s of [-1, 1]) { part(root, UNIT.cyl, 0x3a2a20, s * 2, 1.6, i, 0.08, 2, 0.08); part(root, UNIT.box, 0xffd890, s * 2, 2.7, i, 0.35, 0.45, 0.35, { glow: true }); }
    part(root, UNIT.box, 0xe8dcc0, 3.5, 2, 1, 3, 3, 3); part(root, UNIT.box, 0x2a4ab0, 3.5, 3.8, 1, 3.6, 0.6, 3.6);   // harbor master hut
    bake(root, false); MeshKit.texturize(root);
    root.position.set(shore.x, Math.max(0.2, shore.y - 0.2), shore.z); root.rotation.y = yaw;
    g.renderer.scene.add(root);
    g.world.platforms.push({ x: shore.x + dir.x * len / 2, z: shore.z + dir.z * len / 2, r: len / 2, y: 0.9 });
    const H = { x: shore.x, z: shore.z, name, air: false };
    this.harbors.push(H);
    g.world.interactables.push({ pos: shore.clone(), r: 6, label: `⚓ ${name}: Set sail`, kind: 'harbor', action: () => {
      g.ui.dialog.show({ name: `Harbor Master · ${name}`, sub: 'Ships · Sea Routes', icon: '⚓' }, 'The tide is good and the crew is sober — mostly. Where to, traveller? The crossing is free for summoned heroes.',
        routes.map((R) => ({ label: `⛵ Sail to ${R.back ? 'Aurelia' : R.name}`, cls: 'primary', fn: () => { g.ui.closeAll(); this.sail(R); } })));
    } });
  }
  airDock(p, name) {
    const g = this.game;
    this.harbors.push({ x: p.x, z: p.z, name, air: true });
    g.world.interactables.push({ pos: p.clone(), r: 7, label: `🎈 ${name}: Board an Airship`, kind: 'airship', action: () => {
      g.ui.dialog.show({ name: `Sky Captain · ${name}`, sub: 'Airship Line', icon: '🎈' }, 'Airships fly above the storms and the sea monsters. Choose a destination.',
        Object.values(AIR).map((A) => ({ label: `🎈 ${A.name}`, fn: () => { g.ui.closeAll(); this.fly(p, A); } })));
    } });
  }

  ship(air) {
    const { part, UNIT, bake } = MeshKit, g = MeshKit.root();
    if (air) {
      part(g, UNIT.sphere, 0xc8a070, 0, 9, 0, 4.2, 3.4, 9);
      for (let i = -2; i <= 2; i++) part(g, UNIT.torus, 0x6a4a2a, 0, 9, i * 3.2, 4.25, 3.45, 1.5, { rx: 0 });
      part(g, UNIT.box, 0x8a5a3a, 0, 2.4, 0, 3.4, 1.4, 8); part(g, UNIT.box, 0x6a4028, 0, 3.4, 0, 3.6, 0.3, 8.4);
      for (const s of [-1, 1]) part(g, UNIT.cyl, 0x3a2a20, s * 1.6, 5.6, 0, 0.08, 4.5, 0.08);
      part(g, UNIT.box, 0xa01830, 0, 9, -9.4, 0.2, 3, 2.2);
      for (const s of [-1, 1]) part(g, UNIT.box, 0xd8d0c0, s * 2.6, 2.8, -3.6, 1.6, 0.1, 0.4);
    } else {
      part(g, UNIT.box, 0x7a5032, 0, 0.6, 0, 5, 2, 14); part(g, UNIT.box, 0x7a5032, 0, 0.6, 7.6, 3, 1.8, 2.4, { ry: Math.PI / 4 });
      part(g, UNIT.box, 0xb08860, 0, 1.65, 0, 4.6, 0.15, 13.6);
      part(g, UNIT.box, 0x8a6040, 0, 2.8, -5, 4, 2.2, 3.4);
      for (const [z, h] of [[2, 12], [-2.4, 10]]) { part(g, UNIT.cyl, 0x4a3020, 0, 1.6 + h / 2, z, 0.18, h, 0.18); part(g, UNIT.box, 0xf4efe0, 0, 1.6 + h * 0.62, z + 0.3, 5.4, h * 0.55, 0.12); }
      part(g, UNIT.box, 0x2a4ab0, 0, 15.2, 2.2, 0.05, 0.9, 1.6);
    }
    bake(g, false); MeshKit.texturize(g);
    this.game.renderer.scene.add(g);
    return g;
  }
  begin(pts, land, to, air, title) {
    const g = this.game;
    if (this.v) return;
    g.ui.closeAll();
    const mesh = this.ship(air);
    mesh.position.copy(pts[0]);
    this.v = { pts, i: 1, mesh, land, to, air, fast: false, t: 0 };
    this.camDist = g.rig.targetDist; g.rig.targetDist = air ? 26 : 16;
    g.player.mounted && g.player.toggleMount();
    this.skipBtn.classList.remove('hidden');
    this.exp.banner(air ? '🎈 AIRSHIP VOYAGE' : '⛵ SETTING SAIL', title.toUpperCase(), '#9ae8ff');
  }
  sail(R) {
    const pts = (R.back ? [...R.pts].reverse() : R.pts).map((p) => p.clone().setY(0.4));
    const land = R.back ? this.landing(R.pts[0], V(0, 0)) : this.landing(R.pts.at(-1), R.land);
    this.begin(pts, land, R.back ? 'aurelia' : R.to, false, R.back ? 'Aurelia' : R.name);
  }
  fly(from, A) {
    const T = this.game.terrain, land = V(A.land.x, A.land.z, T.getHeight(A.land.x, A.land.z));
    const alt = 330, a = from.clone(), b = land.clone();
    const pts = [a.clone().setY(a.y + 4), a.clone().setY(alt), b.clone().setY(alt), b.clone().setY(b.y + 6)];
    this.begin(pts, land, A.to, true, A.name);
  }
  warpMenu() {
    const g = this.game, opts = [];
    opts.push({ label: '🏰 Aurelia (Royal Capital)', cls: 'primary', fn: () => this.exp.realms.warp(16, g.terrain.getHeight(16, 40) + 0.5, 40, '🏰 AURELIA', 'ROYAL CAPITAL', 0xffd36a) });
    for (const k of ['dragon', 'calamity']) {
      const C = CONTINENTS.find((c) => c.key === k);
      if (this.d.discovered[k] || g.state.creative) { const L = this.landing(ROUTES[k].pts.at(-1), ROUTES[k].land); opts.push({ label: `🌀 ${C.name}`, fn: () => this.exp.realms.warp(L.x, L.y + 0.5, L.z, C.name.toUpperCase(), 'SPATIAL WARP', 0x9ae8ff) }); }
      else opts.push({ label: `🔒 ${C.name} (reach it by ship or airship first)`, disabled: true, fn: () => {} });
    }
    g.ui.dialog.show({ name: 'Spatial Warp Gate', sub: 'Planetary network', icon: '🌀' }, 'The gate hums with folded space. It can only open to places you have already set foot on.', opts);
  }
  update(dt) {
    const v = this.v; if (!v) return;
    const g = this.game, pl = g.player;
    const spd = (v.air ? 70 : 42) * (v.fast ? 4 : 1);
    const target = v.pts[v.i], m = v.mesh;
    const d = target.clone().sub(m.position), len = d.length();
    if (len < spd * dt + 0.5) { m.position.copy(target); v.i++; }
    else { d.multiplyScalar(1 / len); m.position.addScaledVector(d, spd * dt); const yaw = Math.atan2(d.x, d.z); m.rotation.y += Math.atan2(Math.sin(yaw - m.rotation.y), Math.cos(yaw - m.rotation.y)) * Math.min(1, dt * 2); }
    v.t += dt;
    if (!v.air) { m.position.y = 0.4 + Math.sin(v.t * 1.3) * 0.25; m.rotation.z = Math.sin(v.t * 0.9) * 0.05; }
    pl.pos.set(m.position.x, m.position.y + (v.air ? 3.6 : 1.8), m.position.z);
    pl.vel.set(0, 0, 0); pl.invuln = Math.max(pl.invuln, 0.5);
    if (!v.air && Math.random() < dt * 8) g.particles.burst({ pos: m.position.clone().setY(0.3), count: 3, color: 0xffffff, color2: 0x9ad8ff, speed: 3, up: 2, life: 0.8, size: 0.5 });
    if (v.i >= v.pts.length) {
      m.removeFromParent();
      pl.pos.copy(v.land).setY(v.land.y + 0.5);
      g.rig.snapBehind(pl.facing);
      this.v = null; this.skipBtn.classList.add('hidden');
      g.rig.targetDist = this.camDist || 9;
      if (v.to && !this.d.discovered[v.to]) { this.d.discovered[v.to] = true; bus.emit('toast', { text: '🌀 New Spatial Warp Gate attuned on this continent!', cls: 'levelup' }); }
      const C = CONTINENTS.find((c) => c.key === v.to);
      this.exp.banner(`⚓ ${C ? C.name.toUpperCase() : 'ARRIVED'}`, 'LAND HO!', C?.color || '#fff');
      g.state.save();
    }
  }
  active() { return !!this.v; }
}
