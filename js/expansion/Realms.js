import * as THREE from 'three';
import { reqFor } from '../core/LevelCap.js';
import { bus } from '../core/EventBus.js';
import { pick, rand } from '../core/utils.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import { buildDragon } from '../world/MonsterModels.js';
import { NPC } from '../world/Allies.js';
import { CIRCLES } from '../world/Regions.js';
import { rankByKey, guardianRank } from '../world/BossRanks.js';

// ================================================================================================
// Realm layers stacked on the surface world:
//   • Astral Sky Realm — floating island above the clouds, the Eternal Dragon Lord's sky palace
//   • Divine Pantheon & Astral Void — the four World Gods' sanctum, higher still
//   • 7-Layer Underground Abyss — labyrinth layers from Lv 60 down to Lv 999
//   • Red Gates — temporary portals into pocket-dimension dungeons
// Spatial Warp Gates link them.
// ================================================================================================
export const SKY = { x: 0, z: -330, y: 460, r: 78 };
export const PANTHEON = { x: 0, z: -330, y: 780, r: 42 };
const ABYSS_GATE = { x: 455, z: 455 };
const REQ = { sky: 25, pantheon: 100 };

export const ABYSS = [
  ['I', 'The Weeping Hollows', 60, 'cave', 2, 'golem'], ['II', 'Rivers of Bone', 140, 'crypt', 2, 'lich_king'],
  ['III', 'Furnace of Sins', 260, 'magma', 3, 'demon_general'], ['IV', 'Frozen Lament', 400, 'ice', 3, 'behemoth'],
  ['V', 'Sunless Labyrinth', 560, 'root', 3, 'storm_titan'], ['VI', 'The Screaming Spiral', 760, 'abyss', 4, 'dragon'],
  ['VII', 'Throne of the Abyss Primeval', 999, 'abyss', 4, 'demon_general'],
].map(([n, name, level, theme, floors, boss], i) => ({
  id: `abyss_${i + 1}`, name: `Abyss Layer ${n} — ${name}`, x: ABYSS_GATE.x, z: ABYSS_GATE.z, region: 'netheris', level, floors, theme, boss,
  mobs: [['skeleton', 'darkmage', 'golem'], ['skeleton', 'darkmage', 'wolf'], ['imp', 'demon_soldier', 'orc'], ['golem', 'wolf', 'darkmage'], ['griffin', 'golem', 'darkmage'], ['wyvern', 'imp', 'demon_soldier'], ['demon_soldier', 'imp', 'wyvern']][i],
  traps: i < 2 ? ['spike', 'fire'] : ['spike', 'fire', 'frost'],
}));
const GODS = [
  { name: 'Solaria, God of Radiance', color: 0xffd36a, text: 'Light, law and the summoning of heroes. It was my circle that pulled you across worlds.' },
  { name: 'Kragmor, God of War', color: 0xff5040, text: 'Every blade-stroke in Astraea feeds my hall. Fight well, otherworlder — I am watching.' },
  { name: 'Sylvaine, Goddess of the Wild', color: 0x60ff90, text: 'Forests, beasts and the turning moon. The Beastkin frenzy is my gift… and my curse.' },
  { name: 'Morthis, God of the End', color: 0xa070ff, text: 'Death is my domain. Yet one of you returns from it again and again. Curious.' },
];

export class Realms {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    this.d = exp.d; this.d.dragonBlessing = this.d.dragonBlessing || false;
    this.anims = [];
    this.current = 'surface';
    this.buildSky();
    this.buildPantheon();
    this.buildAbyssGate();
    // custom NPC dialogs
    const dlg = game.ui.dialog, npc = dlg.npc.bind(dlg);
    dlg.npc = (n) => (n.custom ? n.custom() : npc(n));
  }
  inRealm() { return this.game.player.pos.y > SKY.y - 60; }
  locked(key) { return !this.game.state.creative && this.game.player.level < REQ[key]; }

  gate(pos, color, label, action) {
    const g = this.game, grp = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.32, 10, 36), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    ring.position.y = 3.2; grp.add(ring);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    inner.position.y = 3.2; grp.add(inner);
    grp.position.copy(pos);
    g.renderer.scene.add(grp);
    this.anims.push((dt, t) => { ring.rotation.z += dt * 0.8; inner.material.opacity = 0.28 + Math.sin(t * 3) * 0.1; });
    g.world.interactables.push({ pos: pos.clone(), r: 4.5, label, kind: 'gate', cond: () => !!grp.parent, action });
    return grp;
  }
  warp(x, y, z, title, sub, color) {
    const g = this.game, pl = g.player;
    if (g.dungeon.active) g.dungeon.exit(true);
    g.fx.pillar(pl.pos, color, 2, 30, 0.8);
    pl.pos.set(x, y, z); pl.vel.set(0, 0, 0); pl.invuln = 2;
    g.rig.snapBehind(pl.facing);
    g.fx.pillar(pl.pos, color, 2, 30, 0.8);
    g.audio?.play('summon', { element: 'spatial' });
    this.exp.banner(title, sub, '#' + new THREE.Color(color).getHexString());
  }

  // ---------------------------------------------------------------------------------------------
  buildSky() {
    const g = this.game, { part, UNIT, bake } = MeshKit;
    const root = MeshKit.root();
    part(root, UNIT.cyl, 0x6ac84a, 0, -2.5, 0, SKY.r, 5, SKY.r);
    part(root, UNIT.cyl, 0xb8b0a0, 0, -6, 0, SKY.r * 0.97, 3, SKY.r * 0.97);
    part(root, UNIT.cone, 0x8a7a68, 0, -34, 0, SKY.r * 0.95, 55, SKY.r * 0.95, { rx: Math.PI });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; part(root, UNIT.cone, 0x7a6a5a, Math.cos(a) * SKY.r * 0.6, -48, Math.sin(a) * SKY.r * 0.6, 8, 30, 8, { rx: Math.PI }); }
    // marble causeway and crystal pylons
    part(root, UNIT.box, 0xf2efe8, 0, 0.1, 20, 10, 0.3, 70);
    for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) { part(root, UNIT.cyl, 0xf2efe8, s * 7, 3, 20 + i * 10, 0.6, 6, 0.6); part(root, UNIT.oct, 0x9ae8ff, s * 7, 6.8, 20 + i * 10, 0.7, 1.2, 0.7, { glow: true }); }
    bake(root, false); MeshKit.texturize(root);
    root.position.set(SKY.x, SKY.y, SKY.z);
    g.renderer.scene.add(root);
    g.world.platforms.push({ x: SKY.x, z: SKY.z, r: SKY.r - 1, y: SKY.y });
    // palace & shrines
    const B = g.builder;
    B.place('castle', SKY.x, SKY.z - 30, 0, { y: SKY.y, noCollide: true, scale: 0.62, seed: 777 });
    for (const [dx, dz] of [[-45, 10], [45, 10], [0, 52]]) B.place('floatingShrine', SKY.x + dx, SKY.z + dz, 0, { y: SKY.y + 14, noCollide: true, seed: 778 });
    // sea of clouds
    const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const cg = new THREE.SphereGeometry(1, 10, 8);
    const clouds = new THREE.InstancedMesh(cg, cm, 90), m4 = new THREE.Matrix4();
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, r = rand(40, 260), s = rand(14, 34); m4.compose(new THREE.Vector3(SKY.x + Math.cos(a) * r, SKY.y - rand(55, 80), SKY.z + Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s * 1.6, s * 0.5, s)); clouds.setMatrixAt(i, m4); }
    g.renderer.scene.add(clouds);
    // Eternal Dragon Lord — true form circling the palace
    const dr = buildDragon(0xf4f6ff, 0xdfe8ff, 7, 0x60e0ff);
    dr.root.traverse((o) => { if (o.userData.outline) o.visible = false; });
    g.renderer.scene.add(dr.root);
    let ang = 0;
    this.anims.push((dt, t) => {
      const near = g.player.pos.y > SKY.y - 150;
      dr.root.visible = near; if (!near) return;
      ang += dt * 0.12;
      dr.root.position.set(SKY.x + Math.cos(ang) * 150, SKY.y + 35 + Math.sin(t * 0.4) * 10, SKY.z + Math.sin(ang) * 150);
      dr.root.rotation.y = -ang;
      dr.animate(dt, { move: 1, speed: 5, flying: true });
    });
    // humanoid form on the causeway
    const lord = new NPC(g.world, new THREE.Vector3(SKY.x, SKY.y, SKY.z + 6), 'villager', { static: true, y: SKY.y, app: { race: 'dragon', skinColor: '#f8f4ec', hairStyle: 'long', hairColor: '#ffffff', eyeColor: '#60e0ff', horns: 'dragon', wings: 'dragon', halo: true, armor: 'holy', armorColor: '#f0ece0', trimColor: '#ffd36a', cape: 'mantle', capeColor: '#e8e4f0', weapon: 'none', aura: 'holy', scale: 1.25 } });
    lord.pos.y = SKY.y; lord.name = 'Aethelgard, the Eternal Dragon Lord';
    const it = g.world.interactables.find((x) => x.npc === lord); if (it) it.label = 'Speak to the Eternal Dragon Lord';
    lord.custom = () => this.dragonLordDialog();
    g.world.add(lord);
    // gates: Aurelia plaza ↔ sky palace
    const c = CIRCLES[0], gp = new THREE.Vector3(c.x + 16, 0, c.z + 14); gp.y = g.world.getHeight(gp.x, gp.z);
    this.gate(gp, 0x9ae8ff, 'Spatial Warp Gate → Astral Sky Realm', () => {
      if (this.locked('sky')) { bus.emit('toast', { text: `🔒 The sky gate rejects the weak. Reach Lv ${REQ.sky} to ascend.` }); return; }
      this.warp(SKY.x, SKY.y + 0.5, SKY.z + 40, '☁ ASTRAL SKY REALM', 'ABOVE THE SEA OF CLOUDS', 0x9ae8ff);
    });
    this.gate(new THREE.Vector3(SKY.x, SKY.y, SKY.z + 58), 0xffd36a, 'Warp Gate → Aurelia (Surface)', () => this.warp(gp.x, gp.y + 0.5, gp.z + 6, '🏰 SURFACE WORLD', 'AURELIA', 0xffd36a));
  }
  dragonLordDialog() {
    const g = this.game, pl = g.player, D = g.ui.dialog;
    const who = { name: 'Aethelgard, the Eternal Dragon Lord', sub: 'Primordial Astral White Dragon · 10,000+ years', icon: '🐉' };
    const back = () => this.dragonLordDialog();
    D.show(who, `So… the goddess's circle has dragged another soul across the void. I have watched this world for ten thousand years, little ${pl.name}. Empires rose beneath my wings and turned to dust.<br><br>The four World Gods sit above me in their Pantheon — yet if they fought me together, the sky itself would not survive the outcome.`, [
      { label: '📜 The World Gods?', fn: () => D.show(who, 'Solaria of Radiance, Kragmor of War, Sylvaine of the Wild, Morthis of the End. They call this world their garden. I call it my home. Their Pantheon floats above my palace — reach Lv 100 and the gate will let you pass.', [{ label: '↩ Back', fn: back }]) },
      { label: '🐉 Dragon kind?', fn: () => D.show(who, 'Amber dragons ride the storms. Crimson and Azure command inferno and frost. Royal Gold and Violet bend gravity, space and time. The Obsidian Black swallow magic itself. And above them all… there is only me.', [{ label: '↩ Back', fn: back }]) },
      ...(!this.d.dragonBlessing ? [{ label: '✨ Ask for a blessing', cls: 'gold', fn: () => { this.d.dragonBlessing = true; pl.learnRandomSkill(1, { isBoss: true }); pl.addGold(5000); g.fx.pillar(pl.pos, 0xffffff, 3, 60, 1.5); D.show(who, 'Take this, then. A spark of draconic insight and gold enough to buy a small castle. Do not make me regret it.', [{ label: '↩ Back', fn: back }]); } }] : []),
      { label: '⚔ Challenge him', fn: () => D.show(who, pl.level < 480 && !g.state.creative ? `<i>The Dragon Lord laughs, and the clouds part for miles.</i><br><br>I am <b>Lv 960</b>. Bosses beyond Lv 100 are sealed until you reach half their level — come back at <b>Lv 480</b>. Until then, even my shadow would end you. (You are Lv ${pl.level}.)` : 'Hm. You have climbed halfway to my summit. Speak to me of fate, and I will answer with my wings.', [{ label: '↩ Back', fn: back }]) },
    ]);
  }

  // ---------------------------------------------------------------------------------------------
  buildPantheon() {
    const g = this.game, { part, UNIT, bake } = MeshKit;
    const root = MeshKit.root();
    part(root, UNIT.cyl, 0xf4f0ff, 0, -1.5, 0, PANTHEON.r, 3, PANTHEON.r);
    part(root, UNIT.cyl, 0xffd36a, 0, 0.05, 0, PANTHEON.r * 0.35, 0.1, PANTHEON.r * 0.35, { glow: true });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; part(root, UNIT.cyl, 0xf4f0ff, Math.cos(a) * (PANTHEON.r - 3), 7, Math.sin(a) * (PANTHEON.r - 3), 0.9, 14, 0.9); }
    bake(root, false); MeshKit.texturize(root);
    root.position.set(PANTHEON.x, PANTHEON.y, PANTHEON.z);
    g.renderer.scene.add(root);
    g.world.platforms.push({ x: PANTHEON.x, z: PANTHEON.z, r: PANTHEON.r - 1, y: PANTHEON.y });
    // the Astral Void: a starfield shell around the sanctum
    const n = 1500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(rand(160, 300)); pos.set([PANTHEON.x + v.x, PANTHEON.y + v.y, PANTHEON.z + v.z], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8d0ff, size: 2.2, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.9 }));
    g.renderer.scene.add(stars);
    this.anims.push((dt) => { stars.visible = g.player.pos.y > PANTHEON.y - 120; stars.rotation.y += dt * 0.01; });
    GODS.forEach((God, i) => {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4, x = PANTHEON.x + Math.cos(a) * 24, z = PANTHEON.z + Math.sin(a) * 24;
      g.builder.place('goddessStatue', x, z, -a - Math.PI / 2, { y: PANTHEON.y, noCollide: true, scale: 1.6, seed: 900 + i });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 12), new THREE.MeshBasicMaterial({ color: God.color, toneMapped: false }));
      orb.position.set(x, PANTHEON.y + 14, z); g.renderer.scene.add(orb);
      this.anims.push((dt, t) => { orb.position.y = PANTHEON.y + 14 + Math.sin(t + i) * 0.6; });
      g.world.interactables.push({ pos: new THREE.Vector3(x, PANTHEON.y, z), r: 6, label: `Commune with ${God.name.split(',')[0]}`, kind: 'god', action: () => g.ui.dialog.show({ name: God.name, sub: 'World God · Divine Pantheon', icon: '✦' }, God.text, []) });
    });
    // Task 6.1: the Trial of the Four Gods (Tier 6) — the central altar, open on every route
    g.world.interactables.push({ pos: new THREE.Vector3(PANTHEON.x, PANTHEON.y, PANTHEON.z), r: 7, label: '⚡ Trial of the Four Gods (Tier 6)', kind: 'god', action: () => this.exp.fates?.trialDialog() });
    this.gate(new THREE.Vector3(SKY.x + 20, SKY.y, SKY.z - 2), 0xc8a0ff, 'Warp Gate → Divine Pantheon & Astral Void', () => {
      if (this.locked('pantheon')) { bus.emit('toast', { text: `🔒 Only those of Lv ${REQ.pantheon}+ may stand before the World Gods.` }); return; }
      this.warp(PANTHEON.x, PANTHEON.y + 0.5, PANTHEON.z + 10, '✦ DIVINE PANTHEON', 'THE ASTRAL VOID', 0xc8a0ff);
    });
    this.gate(new THREE.Vector3(PANTHEON.x, PANTHEON.y, PANTHEON.z + 30), 0x9ae8ff, 'Warp Gate → Astral Sky Realm', () => this.warp(SKY.x + 20, SKY.y + 0.5, SKY.z + 6, '☁ ASTRAL SKY REALM', 'THE DRAGON LORD\'S DOMAIN', 0x9ae8ff));
  }

  // ---------------------------------------------------------------------------------------------
  buildAbyssGate() {
    const g = this.game, p = new THREE.Vector3(ABYSS_GATE.x, 0, ABYSS_GATE.z); p.y = g.world.getHeight(p.x, p.z);
    this.gate(p, 0x8a20ff, 'The Abyss Rift — 7 Layers Below', () => this.abyssMenu());
  }
  abyssMenu() {
    const g = this.game, cleared = g.state.dungeons?.cleared || {}, pl = g.player;
    const opts = ABYSS.map((D, i) => {
      const prevOk = i === 0 || cleared[ABYSS[i - 1].id] || g.state.creative;
      const lvOk = g.state.creative || pl.level >= reqFor(D.level + 4);   // 50% Boss Level Gate (its guardian is Lv +4)
      const ok = prevOk && lvOk;
      const RK = rankByKey(guardianRank(D.level)); return { label: `${ok ? '⬇' : '🔒'} ${D.name.replace('Abyss Layer ', '')} · Lv ${D.level} · ${RK.icon} ${RK.name}${cleared[D.id] ? ' ✔' : ''}`, cls: ok ? (i > 4 ? 'pink' : '') : '', disabled: !ok, fn: () => { g.ui.closeAll(); g.dungeon.enter(D); } };
    });
    g.ui.dialog.show({ name: 'The Abyss Rift', sub: '7-Layer Underground Abyss', icon: '🕳' }, 'A wound in the world, breathing cold air from below. Each layer is deeper, darker and deadlier — the seventh holds monsters beyond Lv 999.<br><span class="muted">Clear a layer to unseal the next. Layers whose guardian is Lv 100+ open once you reach 50% of its level.</span>', opts);
  }

  // ---------------------------------------------------------------------------------------------
  spawnRedGate(at) {
    const g = this.game, pl = g.player;
    const grp = this.gate(at, 0xff2030, '⚠ Enter the RED GATE (pocket dimension)', () => {
      grp.removeFromParent();
      const D = { id: 'redgate', name: 'Red Gate — Pocket Dimension', x: at.x, z: at.z, region: 'netheris', level: pl.level + 4, floors: Math.random() < 0.5 ? 1 : 2, theme: 'magma', boss: pick(['golem', 'behemoth', 'lich_king', 'demon_general']), mobs: pick([['imp', 'demon_soldier'], ['skeleton', 'darkmage'], ['wolf', 'orc']]), traps: ['spike', 'fire'] };
      g.dungeon.enter(D);
    });
    // soft magic-circle decal on the ground + a swirling crimson vortex inside the ring
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: Realms.tex('circle'), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }));
    decal.position.y = 0.08; grp.add(decal);
    const vortex = new THREE.Mesh(new THREE.CircleGeometry(2.35, 40), new THREE.MeshBasicMaterial({ map: Realms.tex('vortex'), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    vortex.position.y = 3.2; grp.add(vortex);
    this.exp.events.push({ t: 120, update: (dt) => { vortex.rotation.z -= dt * 2.2; decal.rotation.y += dt * 0.25; }, end: () => grp.removeFromParent() });
    bus.emit('toast', { text: '🟥 Event: A RED GATE has torn open nearby! It closes in 2 minutes.', color: '#ff6070' });
  }

  // canvas textures for the Red Gate: runic magic circle and spiral vortex
  static tex(kind) {
    Realms._tex = Realms._tex || {};
    if (Realms._tex[kind]) return Realms._tex[kind];
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128);
    if (kind === 'circle') {
      const gr = x.createRadialGradient(0, 0, 10, 0, 0, 128); gr.addColorStop(0, 'rgba(255,40,60,.35)'); gr.addColorStop(0.7, 'rgba(255,40,60,.12)'); gr.addColorStop(1, 'rgba(255,40,60,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(0, 0, 128, 0, 7); x.fill();
      x.strokeStyle = 'rgba(255,90,100,.9)'; x.lineWidth = 3;
      for (const r of [112, 96, 60]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
      x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 * 2; x.lineTo(Math.cos(a) * 96, Math.sin(a) * 96); } x.stroke();   // hexagram
      x.font = 'bold 14px serif'; x.fillStyle = 'rgba(255,140,140,.9)'; x.textAlign = 'center';
      for (let i = 0; i < 16; i++) { x.save(); x.rotate(i / 16 * Math.PI * 2); x.fillText('ᚱᛟᚾᛖᛞᚨᚷ'[i % 7], 0, -101); x.restore(); }
    } else {
      for (let i = 0; i < 5; i++) { x.rotate(Math.PI * 2 / 5); const gr = x.createLinearGradient(0, 0, 120, 0); gr.addColorStop(0, 'rgba(255,110,130,.85)'); gr.addColorStop(0.4, 'rgba(220,20,50,.75)'); gr.addColorStop(1, 'rgba(80,0,20,0)'); x.strokeStyle = gr; x.lineWidth = 14; x.beginPath(); for (let t = 0; t < 1; t += 0.02) { const a = t * 3.2, r = t * 124; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.stroke(); }
      const core = x.createRadialGradient(0, 0, 0, 0, 0, 50); core.addColorStop(0, 'rgba(20,0,10,.95)'); core.addColorStop(1, 'rgba(20,0,10,0)'); x.fillStyle = core; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (Realms._tex[kind] = t);
  }
  update(dt) {
    const g = this.game, t = g.elapsed;
    for (const a of this.anims) a(dt, t);
    const y = g.player.pos.y, r = y > PANTHEON.y - 60 ? 'pantheon' : y > SKY.y - 60 ? 'sky' : 'surface';
    if (r !== this.current) {
      this.current = r;
      if (r !== 'surface') g.player.lockTarget = null;
    }
  }
}
