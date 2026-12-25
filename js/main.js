import * as THREE from 'three';
import { RANDOM_NAMES } from './character/CharacterData.js';
import { GameState, SAVE_KEYS, setActiveWorld } from './core/GameState.js';
import { Input } from './core/Input.js';
import { bus } from './core/EventBus.js';
import { isTouchDevice, pick } from './core/utils.js';
import { Renderer, QUALITY, TIER_KEYS, TIER_INFO } from './engine/Renderer.js';
import { Sky } from './engine/Sky.js';
import { CameraRig } from './engine/CameraRig.js';
import { Particles } from './engine/Particles.js';
import { FX } from './engine/FX.js';
import { Terrain } from './world/Terrain.js';
import { Props } from './world/Props.js';
import { World } from './world/World.js';
import { Spawner } from './world/Spawner.js';
import { Summon } from './world/Allies.js';
import { Kingdom } from './kingdom/Kingdom.js';
import { Military } from './kingdom/Military.js';
import { Siege } from './kingdom/Siege.js';
import { Inventory } from './economy/Inventory.js';
import { Guild } from './guild/Guild.js';
import { Party } from './character/Companions.js';
import { WorldBuilder } from './world/Landmarks.js';
import { DungeonSystem, DUNGEON_ORIGIN } from './world/Dungeon.js';
import { PLANET_HALF, outerHeight } from './world/Geography.js';
import { Travel } from './world/Travel.js';
import { Arena } from './world/Arena.js';
import { CIRCLES, REGIONS } from './world/Regions.js';
import { BossDirector } from './world/Bosses.js';
import { Tournament } from './world/Tournament.js';
import { Divine } from './character/Divine.js';
import { SkillCaster } from './skills/SkillCaster.js';
import { SKILLS } from './skills/SkillDatabase.js';
import { Player } from './character/Player.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { UIManager } from './ui/UIManager.js';
import { Visuals } from './engine/Visuals.js';
import { resolveEdition } from './core/Edition.js';
import { Expansion } from './expansion/Expansion.js';
import { WorldSetup } from './ui/WorldSetup.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

class Game {
  async boot() {
    const fill = document.getElementById('boot-fill');
    const step = async (p) => { fill.style.width = p + '%'; await frame(); };
    this.bus = bus;
    this.state = new GameState();
    this.edition = resolveEdition(this.state.settings);       // PC Ultra Shader Edition / Mobile Lite Edition
    document.body.classList.add('edition-' + this.edition.key);
    const q = this.state.settings.quality;
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas, q, this.edition);
    this.particleMul = this.renderer.q.particleMul;
    this.input = new Input(this.canvas);
    this.sky = new Sky(this.renderer.scene);
    this.sky.setShadowSize(this.renderer.q.shadowSize);
    await step(10);
    this.terrain = new Terrain(this.renderer.scene, this.renderer.q.terrainRes);
    this.rig = new CameraRig(this.renderer.camera, (x, z) => this.world.getHeight(x, z, this.rig.camera.position.y));
    this.fx = new FX(this.renderer.scene, this.renderer.camera, this.rig);
    this.particles = new Particles(this.renderer.scene, this.renderer.q.particles);
    await step(30);
    this.world = new World(this);
    this.props = new Props(this.renderer.scene, this.terrain, this.world.colliders, this.renderer.q);
    await step(45);
    this.caster = new SkillCaster(this);
    this.audio = new AudioEngine(this.state);
    this.inventory = new Inventory(this);
    this.guild = new Guild(this);
    this.party = new Party(this);
    this.kingdom = new Kingdom(this);
    this.military = new Military(this);
    this.siege = new Siege(this);
    this.dungeon = new DungeonSystem(this);
    this.travel = new Travel(this);
    this.arena = new Arena(this);
    this.spawner = new Spawner(this);
    this.bosses = new BossDirector(this);
    this.tournament = new Tournament(this);
    this.divine = new Divine(this);
    await step(55);
    this.player = new Player(this.world, this.state);
    this.world.add(this.player);
    this.builder = new WorldBuilder(this);
    this.builder.build();
    await step(75);
    const w = this.state.world;
    let sx = w?.x ?? CIRCLES[0].x + 4, sz = w?.z ?? CIRCLES[0].z + 10;
    // saved inside a dungeon (built far to the south) or in deep water → start at the plaza; the outer continents are fine
    const inRift = Math.abs(sx - DUNGEON_ORIGIN.x) < 220 && Math.abs(sz - DUNGEON_ORIGIN.z) < 220;
    if (inRift || Math.abs(sx) > PLANET_HALF || Math.abs(sz) > PLANET_HALF || (Math.max(Math.abs(sx), Math.abs(sz)) < 900 ? this.terrain.getHeight(sx, sz) : outerHeight(sx, sz)) < -4) { sx = CIRCLES[0].x + 4; sz = CIRCLES[0].z + 10; }
    this.player.pos.set(sx, this.world.getHeight(sx, sz), sz);
    this.player.facing = Math.PI;
    if (w?.time !== undefined) this.sky.time = w.time;
    this.rig.snapBehind(this.player.facing);
    this.guild.spawnRivals();
    this.party.sync();
    this.military.sync();
    if (!this.inventory.count('potion_hp') && !this.state.hasSave) { this.inventory.add('potion_hp', 5, true); this.inventory.add('taming_charm', 2, true); this.inventory.add('return_scroll', 1, true); }
    await step(85);
    this.ui = new UIManager(this);
    this.ui.worldSetup = new WorldSetup(this);
    this.expansion = new Expansion(this);     // Expansion Update 1: origins, realms, races, events
    this.expansion.applyOrigin();
    this.visuals = new Visuals(this);
    this.visuals.applyStyle(this.state.settings.artStyle || 'anime');
    this.renderer.onQuality((qq, name) => this._onQuality(qq, name));
    this._onQuality(this.renderer.q, q);
    this.mode = 'title';
    this.titleAngle = 0;
    this.saveTimer = 0;
    this.elapsed = 0;
    this.input.onLockLost = () => { if (this.mode === 'play' && !this.ui.anyOpen()) this.ui.openMenu(); };
    bus.on('kill', () => { this.state.progress.kills; });
    this.canvas.addEventListener('pointerdown', () => this.audio.init());
    window.addEventListener('keydown', () => this.audio.init(), { once: true });
    window.addEventListener('beforeunload', () => this.save());
    window.addEventListener('resize', () => this.particles.setScale(this.renderer.renderer.domElement.height));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); this.audio.hush(document.hidden); });
    // warm up shaders/skill materials
    this.renderer.render();
    await step(100);
    document.getElementById('boot').classList.add('hide');
    setTimeout(() => document.getElementById('boot').remove(), 800);
    this.ui.hud.setVisible(false);
    this.ui.touch.setVisible(false);
    const ng = sessionStorage.getItem('isekai-new');
    const cont = sessionStorage.getItem('isekai-continue');
    if (cont) { sessionStorage.removeItem('isekai-continue'); this.audio.init(); this.startPlay(); bus.emit('toast', { text: '💾 Save loaded.' }); }
    else if (ng === 'quick' && !this.state.hasSave) { sessionStorage.removeItem('isekai-new'); this.quickPlay(); }
    else if (ng) { sessionStorage.removeItem('isekai-new'); this.state.creative = ng === 'god'; this.audio.init(); this.ui.openCreator(true); }
    else this.ui.menu.showTitle();
    this.applyTouchMode();
    console.info(`[Isekai] ${SKILLS.length} skills generated.`);
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    window.game = this;
  }

  _onQuality(q, name) {
    this.particleMul = q.particleMul;
    this.particles?.setBudget(q.particles);
    this.particles?.setScale(this.renderer.renderer.domElement.height);
    this.sky?.setShadowSize(q.shadowSize);
    this.props?.applyQuality(q);
    this.visuals?.applyTier(q);
    if (this.world) for (const e of this.world.entities) { e.root.traverse((o) => { if (o.userData.outline) o.visible = q.outline; }); if (e.root.userData.blob) e.root.userData.blob.visible = !q.shadows; }
  }
  // PLAY for a new player: straight into the first fight with a ready-made hero — no setup, no creator, no reload.
  // (the look can be changed any time from Menu → Character)
  quickPlay() {
    if (this.state.worldMode !== 'story' || this.state.hasSave) { setActiveWorld('story'); this.noSave = true; sessionStorage.removeItem('isekai-setup'); sessionStorage.setItem('isekai-new', 'quick'); location.reload(); return; }
    this.audio.init();
    this.state.setup = Object.assign(this.expansion.setup, { quick: true });
    this.state.profile.name = pick(RANDOM_NAMES);
    this.ui.openCreator(true);
    this.ui.creator.confirm();
  }
  newGame(kind) {
    try { localStorage.removeItem(SAVE_KEYS[kind === 'god' || kind === 'creative' ? 'creative' : 'story']); } catch { /* ignore */ }
    setActiveWorld(kind === 'god' || kind === 'creative' ? 'creative' : 'story');
    this.noSave = true;
    sessionStorage.setItem('isekai-new', kind);
    location.reload();
  }
  exportSave() {
    this.save();
    const blob = new Blob([this.state.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chrono-sovereign-${this.state.worldMode}-${(this.state.profile.name || 'hero').replace(/[^a-z0-9]/gi, '_')}-Lv${this.player.level}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    bus.emit('toast', { text: '⬇ Save exported as JSON.' });
  }
  reloadToContinue() { this.noSave = true; sessionStorage.setItem('isekai-continue', '1'); location.reload(); }
  adaptQuality(rdt) {
    // auto-lower graphics if the frame rate stays low (never raises automatically)
    if (this.mode !== 'play' || document.hidden) return;
    this._fpsT = (this._fpsT || 0) + rdt; this._fpsN = (this._fpsN || 0) + 1;
    if (this._fpsT < 5) return;
    const fps = this._fpsN / this._fpsT; this._fpsT = 0; this._fpsN = 0;
    // Both editions fix their own resolution, so tiers alone barely help a weak device: shrink the render resolution first
    if (this.renderer.dprCap && this.state.settings.autoQuality !== false) {
      const k = this.renderer.resScale || 1;
      if (this._resWas) {                                         // did the last step help? if not (e.g. a 30 FPS power-saver cap), give the sharpness back and stop
        if (fps < this._resFps * 1.06) { this.renderer.setResScale(this._resWas); this._resStop = true; }
        this._resWas = 0; this.particles.setScale(this.renderer.renderer.domElement.height);
        if (fps >= 45 || this._resStop) return;
      }
      this._resLow = fps < 45 ? (this._resLow || 0) + (fps < 25 ? 2 : 1) : 0;      // very slow devices are helped after 5 s instead of 10
      if (this._resLow >= 2 && !this._resStop && k > 0.56) { this._resLow = 0; this._resWas = k; this._resFps = fps; this.renderer.setResScale(+(k * 0.82).toFixed(3)); this.particles.setScale(this.renderer.renderer.domElement.height); return; }
    }
    this._lowCount = fps < 32 ? (this._lowCount || 0) + (fps < 20 ? 2 : 1) : 0;
    const q = this.renderer.qualityName;
    const ti = TIER_KEYS.indexOf(q);
    if (this._lowCount >= 2 && ti > 0 && this.state.settings.autoQuality !== false) {
      this._lowCount = 0;
      const k = this.renderer.resScale || 1, stop = this._resStop;      // an automatic step keeps the resolution it already chose
      this.setQuality(TIER_KEYS[ti - 1]);
      this._resStop = stop; if (k < 1) { this.renderer.setResScale(k); this.particles.setScale(this.renderer.renderer.domElement.height); }
      bus.emit('toast', { text: `⚙ Low frame rate detected (${Math.round(fps)} FPS) — graphics lowered automatically.` });
    }
  }
  setQuality(name) {
    this.state.settings.quality = name;
    this.state.saveSettings();
    this.renderer.resScale = 1; this._resStop = false; this._resWas = 0;
    this.renderer.applyQuality(name);
    this.particles.setScale(this.renderer.renderer.domElement.height);
    bus.emit('toast', { text: `Graphics: ${TIER_INFO[this.renderer.qualityName].name}` });
  }
  setCreative(on) {
    this.state.creative = on;
    if (on) {
      bus.emit('toast', { text: '✨ ISEKAI GOD MODE ACTIVATED — all 1,592 skills unlocked!', cls: 'levelup' });
      this.fx.pillar(this.player.pos, 0xffd36a, 2, 50, 1.2);
      this.audio.play('levelup');
    } else {
      bus.emit('toast', { text: 'God Mode disabled.' });
      this.state.creativeOpts.flight = false;
    }
    bus.emit('creative:changed');
    this.save();
  }
  applyTouchMode() {
    const s = this.state.settings.touch;
    this.touchActive = s === 'on' || (s === 'auto' && isTouchDevice());
    document.body.classList.toggle('touch-mode', this.touchActive);
    this.ui.touch.setVisible(this.touchActive && this.mode === 'play');
  }
  spawnSummon(o) {
    const count = this.world.entities.filter((e) => e.kind === 'summon' && e.team === o.team && e.alive).length;
    if (count >= 16) return null;
    const s = new Summon(this.world, o);
    this.world.add(s);
    s.root.traverse((x) => { if (x.userData.outline) x.visible = this.renderer.q.outline; });
    return s;
  }
  startPlay() {
    this.mode = 'play';
    this.rig.mode = 'follow';
    this.rig.showcaseOffset = 0;
    this.ui.hud.setVisible(true);
    this.applyTouchMode();
    this.input.wantLock = !this.touchActive;
    this.rig.snapBehind(this.player.facing);
  }
  save() {
    if (!this.player || this.noSave) return;
    if (!this.state.hasSave && (this.mode === 'title' || this.mode === 'creator')) return;   // nobody has started playing yet: leaving the title must not create a save
    const at = this.expansion?.voyage?.v?.land || this.player.pos;   // mid-voyage: the hero continues from the destination, not from the open sea
    this.state.save({ world: { x: at.x, z: at.z, time: this.sky.time } });
  }
  musicMood() {
    if (this.mode === 'title' || this.mode === 'creator') return 'menu';
    const pl = this.player;
    let boss = false, battle = false;
    for (const e of this.world.hostilesOf('player')) {
      const d2 = e.pos.distanceToSquared(pl.pos);
      if ((e.isBoss || e.elite) && d2 < 70 * 70) boss = true;
      else if (d2 < 22 * 22 && e.target) battle = true;
    }
    if (boss || this.siege.active) return 'boss';
    if (battle) return 'battle';
    if (this.dungeon.active || this.tournament.active) return 'battle';
    for (const R of Object.values(REGIONS)) if (Math.hypot(pl.pos.x - R.x, pl.pos.z - R.z) < R.cityR && R.key !== 'netheris') return 'kingdom';
    return this.sky.isNight() ? 'night' : 'explore';
  }

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const rdt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    const ts = this.fx.timeScale(rdt);
    const dt = rdt * ts;
    this.elapsed += rdt;
    const input = this.input;
    try {
      if (this.mode === 'play') {
        if (input.pressed('menu')) this.ui.openMenu();
        else if (input.pressed('grimoire')) this.ui.openGrimoire();
        else if (input.pressed('creator')) this.ui.openCreator(false);
        else if (input.pressed('creativePanel')) this.ui.creative.toggle();
        else if (input.pressed('map')) this.ui.openMap();
        else if (input.pressed('inventory')) this.ui.openInventory();
        else if (input.pressed('journal')) { if (this.ui.openJournal) this.ui.openJournal(); else this.ui.openGuild('active'); }
        else if (input.pressed('party')) this.ui.openParty();
        else if (input.pressed('kingdom')) this.ui.openKingdom();
      } else if ((this.mode === 'paused' || this.mode === 'creator') && input.pressed('menu') && !this.ui.creator.isNew) {
        this.ui.closeAll();
      }
      const look = input.consumeLook();
      if (this.mode === 'play') {
        this.world.update(dt);
        this.caster.update(dt);
        this.spawner.update(dt);
        this.kingdom.update(dt, this.elapsed);
        this.inventory.update(dt);
        this.guild.update(dt);
        this.party.update(dt);
        this.military.update(dt);
        this.siege.update(dt);
        this.dungeon.update(dt, this.elapsed);
        this.travel.update(dt);
        this.arena.update(dt);
        this.bosses.update(dt);
        this.tournament.update(dt);
        this.divine.update(dt);
        this.state.progress.playTime += rdt;
      } else if (this.mode === 'creator') {
        this.player.rig.animate(rdt, { move: 0, speed: 0, grounded: true, power: 0.4 });
      }
      this.particles.update(dt);
      this.fx.update(dt, rdt);
      this.sky.update(this.mode === 'play' ? dt : rdt * 0.2, this.player.pos, this.renderer.camera, this.renderer.scene.fog, this.elapsed);
      this.visuals.update(rdt, this.elapsed);
      this.expansion.update(dt);
      this.terrain.update(this.elapsed);
      this.builder.update(rdt, this.elapsed);
      if (this.mode === 'title') {
        this.titleAngle += rdt * 0.06;
        const cam = this.renderer.camera;
        cam.position.set(Math.sin(this.titleAngle) * 95, 42, Math.cos(this.titleAngle) * 95);
        cam.lookAt(0, 10, -10);
        for (const e of this.world.entities) if (e.kind === 'npc' && e.pos.lengthSq() < 150 * 150) e.update(rdt);
      } else {
        this.rig.update(dt, rdt, this.player.root, this.mode === 'play' || this.mode === 'creator' ? look : { dx: 0, dy: 0, wheel: 0 }, this.state.settings, this.player.lockTarget);
      }
      this.audio.update(rdt, this.player.pos, this.rig.yaw, this.musicMood());
      if (this.mode === 'play' || this.mode === 'paused') { this.ui.hud.update(rdt); if (this.touchActive) this.ui.touch.update(); }
      this.renderer.render();
      this.adaptQuality(rdt);
      this.saveTimer += rdt;
      if (this.saveTimer > 60 && this.mode === 'play') { this.saveTimer = 0; this.save(); }
    } catch (err) {
      console.error(err);
      if (!this._errShown) { this._errShown = true; bus.emit('toast', { text: '⚠ ' + err.message }); }
    }
    input.endFrame();
  }
}

const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const b = document.querySelector('.boot-sub');
  if (b) b.textContent = 'Failed to start: ' + e.message;
});
void THREE; void QUALITY;
