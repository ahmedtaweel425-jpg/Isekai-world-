import { slotCount } from '../core/Progression.js';
import * as THREE from 'three';
import { el, formatNum, hexToCss } from '../core/utils.js';
import { bus } from '../core/EventBus.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { drawSkillIcon } from '../skills/SkillIcons.js';
import { ELEMENTS, STATUS } from '../skills/Elements.js';
import { HALF, WORLD_SIZE } from '../world/Terrain.js';
import { LAIRS } from '../world/Spawner.js';
import { REGIONS, CIRCLES, DUNGEONS, regionAt } from '../world/Regions.js';
import { RANKS, RANK_COLORS } from '../guild/Guild.js';

// Heads-up display: vitals, hotbar, minimap, boss bar, enemy bars, toasts, lock-on reticle.
export class HUD {
  constructor(game) {
    this.game = game;
    const root = el('div', 'hud');
    this.root = root;
    root.innerHTML = `
      <div class="stat-block">
        <div class="name-line"><span class="pname"></span><span class="lvl"></span><span class="cls"></span></div>
        <div class="bar hp"><i></i><span></span></div>
        <div class="bar shield hidden"><i></i><span></span></div>
        <div class="bar mp"><i></i><span></span></div>
        <div class="bar st"><i></i><span></span></div>
        <div class="bar xp"><i></i></div>
        <div class="gold-line"><span class="gold"></span><span class="kingdom"></span></div>
        <div class="status-icons"></div>
      </div>
      <div class="boss-bar hidden"><div class="boss-name"></div><div class="boss-sub"></div><div class="bar"><i></i><span></span></div><div class="boss-pips"></div></div>
      <div class="boss-intro"><div class="bi-title"></div><div class="bi-name"></div></div>
      <div class="top-right">
        <div class="hud-buttons interactive">
          <button class="btn" data-a="map" title="World Map (M)">🗺</button>
          <button class="btn" data-a="bag" title="Inventory (I)">🎒</button>
          <button class="btn opt-hide" data-a="guild" title="Guild & Quests (J)">📜</button>
          <button class="btn opt-hide" data-a="party" title="Party (P)">👥</button>
          <button class="btn opt-hide" data-a="kingdom" title="Kingdom (U)">👑</button>
          <button class="btn" data-a="grimoire" title="Skill Grimoire (G)">📖</button>
          <button class="btn opt-hide" data-a="creative" title="God Mode (B)">✨</button>
          <button class="btn opt-hide" data-a="mute" title="Mute / unmute">🔊</button>
          <button class="btn" data-a="menu" title="Menu (Esc)">☰</button>
        </div>
        <div class="minimap"><canvas width="300" height="300"></canvas></div>
        <div class="clock"></div>
        <div class="creative-badge hidden">ISEKAI GOD MODE</div>
        <div class="fps hidden"></div>
      </div>
      <div class="toast-wrap"></div>
      <div class="quest-tracker"></div>
      <div class="siege-banner hidden"></div>
      <div class="region-banner"></div>
      <div class="skill-name-pop"></div>
      <div class="hotbar"></div>
      <div class="interact-hint hidden"></div>
      <div class="controls-help">WASD move · Mouse look · LMB attack · RMB/Q parry · Shift dash/sprint · Space jump · 1–6 skills · R ult · Tab lock-on<br>E interact · F tame · H mount · Z potion · M map · I bag · J quests · P party · U kingdom · G grimoire · C character · B god mode · Esc menu</div>
    `;
    document.getElementById('ui-root').appendChild(root);
    this.vignette = el('div', 'vignette passthrough');
    document.getElementById('ui-root').appendChild(this.vignette);
    this.q = (s) => root.querySelector(s);
    this.els = {
      pname: this.q('.pname'), lvl: this.q('.lvl'), cls: this.q('.cls'),
      hp: this.q('.bar.hp i'), hpT: this.q('.bar.hp span'), mp: this.q('.bar.mp i'), mpT: this.q('.bar.mp span'),
      st: this.q('.bar.st i'), stT: this.q('.bar.st span'), xp: this.q('.bar.xp i'), shieldBar: this.q('.bar.shield'), shield: this.q('.bar.shield i'), shieldT: this.q('.bar.shield span'),
      gold: this.q('.gold'), kingdom: this.q('.kingdom'), statusIcons: this.q('.status-icons'),
      boss: this.q('.boss-bar'), bossName: this.q('.boss-name'), bossHp: this.q('.boss-bar i'), bossT: this.q('.boss-bar span'), bossSub: this.q('.boss-sub'), bossPips: this.q('.boss-pips'), intro: this.q('.boss-intro'),
      clock: this.q('.clock'), badge: this.q('.creative-badge'), fps: this.q('.fps'), toasts: this.q('.toast-wrap'), pop: this.q('.skill-name-pop'),
      hotbar: this.q('.hotbar'), hint: this.q('.interact-hint'), tracker: this.q('.quest-tracker'), siege: this.q('.siege-banner'), region: this.q('.region-banner'),
    };
    root.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); game.ui.action(b.dataset.a); }));
    // hotbar
    this.slots = [];
    for (let i = 0; i < 6; i++) {
      const s = el('div', 'slot interactive', `<canvas width="64" height="64"></canvas><span class="key">${i + 1}</span><div class="cd"></div><div class="cdt"></div>`);
      s.addEventListener('click', () => game.player.castSlot(i));
      this.els.hotbar.appendChild(s);
      this.slots.push({ root: s, cv: s.querySelector('canvas'), cd: s.querySelector('.cd'), cdt: s.querySelector('.cdt'), id: undefined });
    }
    const u = el('div', 'slot ult interactive', `<canvas width="64" height="64"></canvas><span class="key">R</span><div class="cd"></div><div class="cdt"></div>`);
    u.addEventListener('click', () => game.player.castUltimate());
    this.els.hotbar.appendChild(u);
    this.ultSlot = { root: u, cv: u.querySelector('canvas'), cd: u.querySelector('.cd'), cdt: u.querySelector('.cdt'), id: undefined };
    // minimap
    this.mm = this.q('.minimap canvas');
    this.mmCtx = this.mm.getContext('2d');
    // enemy bars pool
    this.barLayer = el('div', 'passthrough');
    document.getElementById('ui-root').appendChild(this.barLayer);
    this.bars = [];
    for (let i = 0; i < 16; i++) {
      const b = el('div', 'enemy-hp', '<i></i><em></em>'); b.style.display = 'none';
      this.barLayer.appendChild(b); this.bars.push({ b, i: b.querySelector('i'), em: b.querySelector('em') });
    }
    this.reticle = el('div', 'lock-reticle passthrough'); this.reticle.style.display = 'none';
    document.getElementById('ui-root').appendChild(this.reticle);
    this._v = new THREE.Vector3();
    this.popT = 0;
    this.fpsAcc = 0; this.fpsFrames = 0;
    this.mmTimer = 0;
    bus.on('toast', (t) => this.toast(t.text, t.cls, t.color));
    bus.on('bossIntro', (b) => {
      const I = this.els.intro;
      I.querySelector('.bi-name').textContent = b.name; I.querySelector('.bi-title').textContent = b.title || '';
      I.style.color = b.color || '#ff3050';
      I.classList.remove('show'); void I.offsetWidth; I.classList.add('show');
      clearTimeout(this._bi); this._bi = setTimeout(() => I.classList.remove('show'), 3400);
    });
    bus.on('skill:cast', ({ skill, ult }) => this.showSkillName(skill, ult));
    bus.on('player:hurt', () => { this.vignette.classList.add('hurt'); clearTimeout(this._vt); this._vt = setTimeout(() => this.vignette.classList.remove('hurt'), 180); });
  }
  setVisible(v) { this.root.style.display = v ? '' : 'none'; this.barLayer.style.display = v ? '' : 'none'; if (!v) this.reticle.style.display = 'none'; }
  toast(text, cls = '', color) {
    const t = el('div', 'toast ' + (cls || ''), '');
    t.textContent = text;
    if (color) t.style.color = color;
    this.els.toasts.appendChild(t);
    while (this.els.toasts.children.length > 4) this.els.toasts.firstChild.remove();
    setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 400); }, cls === 'levelup' ? 2600 : 2200);
  }
  showSkillName(skill, ult) {
    if (!skill.unique && !ult) return;
    const p = this.els.pop;
    p.textContent = (ult ? '「 ' : '') + skill.name + (ult ? ' 」' : '');
    p.style.color = hexToCss(ELEMENTS[skill.element].color);
    p.classList.add('show');
    this.popT = 1.6;
  }
  refreshSlots() {
    const pr = this.game.player.progress;
    const n = slotCount(this.game.state);
    this.slots.forEach((s, i) => {
      s.root.style.display = i < n ? '' : 'none';
      const id = pr.active[i] || null;
      if (s.id !== id) { s.id = id; drawSkillIcon(s.cv, id ? SKILL_MAP.get(id) : null, 64); s.root.title = id ? SKILL_MAP.get(id)?.name : 'Empty'; }
    });
    const uid = pr.ultimate;
    this.ultSlot.root.style.display = uid ? '' : 'none';
    if (this.ultSlot.id !== uid) { this.ultSlot.id = uid; drawSkillIcon(this.ultSlot.cv, SKILL_MAP.get(uid), 64); this.ultSlot.root.title = SKILL_MAP.get(uid)?.name || ''; }
  }
  drawMinimap() {
    const g = this.game, c = this.mmCtx, W = this.mm.width;
    const pl = g.player;
    const range = g.dungeon.active ? 70 : 160;
    const M = g.planet ? g.planet.mapInfo(pl.pos.x, pl.pos.z, range) : { canvas: g.terrain.colorCanvas, size: WORLD_SIZE, half: HALF };
    const map = M.canvas;
    const n = map.width;
    const toMap = (w) => (w + M.half) / M.size * n;
    const sx = toMap(pl.pos.x - range), sz = toMap(pl.pos.z - range), sw = (range * 2) / M.size * n;
    c.save();
    c.clearRect(0, 0, W, W);
    c.translate(W / 2, W / 2);
    c.rotate(g.rig.yaw);
    c.translate(-W / 2, -W / 2);
    c.drawImage(map, sx, sz, sw, sw, 0, 0, W, W);
    const k = W / (range * 2);
    const P = (x, z) => [(x - pl.pos.x + range) * k, (z - pl.pos.z + range) * k];
    // buildings
    c.fillStyle = '#f0e0c0';
    for (const b of g.kingdom.buildings) { const [x, y] = P(b.x, b.z); const s = Math.max(3, b.def.w * k); c.fillRect(x - s / 2, y - s / 2, s, s); }
    c.textAlign = 'center';
    for (const L of LAIRS) { const [x, y] = P(L.x, L.z); c.fillStyle = '#ff2050'; c.font = 'bold 22px sans-serif'; c.fillText('☠', x, y + 8); }
    for (const C of CIRCLES) { const [x, y] = P(C.x, C.z); c.fillStyle = g.travel.isDiscovered(C.id) ? '#80e0ff' : '#777'; c.font = 'bold 24px sans-serif'; c.fillText('✦', x, y + 8); }
    for (const D of DUNGEONS) { const [x, y] = P(D.x, D.z); c.font = '20px sans-serif'; c.fillText('⛩', x, y + 8); }
    for (const t of g.expansion?.residents?.targets() || []) { let [x, y] = P(t.x, t.z); x = Math.max(10, Math.min(W - 10, x)); y = Math.max(10, Math.min(W - 10, y)); c.fillStyle = '#7affc8'; c.font = 'bold 26px sans-serif'; c.fillText('★', x, y + 9); }
    const gc = g.world.guildClerk;
    if (gc && !g.guild.registered) {
      let [x, y] = P(gc.pos.x, gc.pos.z); x = Math.max(14, Math.min(W - 14, x)); y = Math.max(14, Math.min(W - 14, y));
      c.fillStyle = 'rgba(255,211,106,.35)'; c.beginPath(); c.arc(x, y, 22 + Math.sin(performance.now() / 200) * 4, 0, Math.PI * 2); c.fill();
      c.font = 'bold 30px sans-serif'; c.fillText('📜', x, y + 10);
    }
    for (const m of g.bosses.minis) { if (g.bosses.d.slain[m.id] && !m.ent) continue; const [x, y] = P(m.ent?.alive ? m.ent.pos.x : m.x, m.ent?.alive ? m.ent.pos.z : m.z); c.fillStyle = '#ffb040'; c.font = 'bold 22px sans-serif'; c.fillText('⭐', x, y + 8); }
    for (const q of g.guild.d.active) { const t = g.guild.questTarget(q); if (t) { let [x, y] = P(t.x, t.z); x = Math.max(10, Math.min(W - 10, x)); y = Math.max(10, Math.min(W - 10, y)); c.fillStyle = '#ffd36a'; c.font = 'bold 26px sans-serif'; c.fillText('★', x, y + 9); } }
    for (const e of g.world.entities) {
      if (!e.alive) continue;
      const [x, y] = P(e.pos.x, e.pos.z);
      if (x < 0 || y < 0 || x > W || y > W) continue;
      c.fillStyle = e.team === 'enemy' ? (e.isBoss ? '#ff2050' : '#ff7070') : e.team === 'neutral' ? '#ffe080' : e.team === 'militia' ? '#80b0ff' : e === pl ? '#fff' : '#70ffb0';
      const r = e.isBoss ? 7 : e === pl ? 0 : 3.5;
      if (r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    }
    c.restore();
    // player arrow (always up)
    c.save(); c.translate(W / 2, W / 2);
    c.rotate(g.rig.yaw + Math.PI - pl.facing);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif'; c.textAlign = 'center';
  }
  update(dt) {
    const g = this.game, pl = g.player, pr = pl.progress;
    const E = this.els;
    E.pname.textContent = pl.name;
    E.lvl.textContent = 'Lv.' + pr.level;
    E.cls.textContent = `${pl.race.name} ${pl.cls.name}`;
    const pct = (a, b) => (Math.max(0, a) / Math.max(1, b) * 100).toFixed(1) + '%';
    E.hp.style.width = pct(pl.hp, pl.maxHp); E.hpT.textContent = `${Math.ceil(pl.hp)} / ${pl.maxHp}`;
    E.mp.style.width = pct(pl.mp, pl.maxMp); E.mpT.textContent = `${Math.floor(pl.mp)} / ${pl.maxMp}`;
    E.st.style.width = pct(pl.st, pl.maxSt); E.stT.textContent = `${Math.floor(pl.st)}`;
    E.xp.style.width = pct(pr.xp, g.state.xpToNext());
    E.shieldBar.classList.toggle('hidden', !(pl.shield > 0));
    if (pl.shield > 0) { E.shield.style.width = pct(pl.shield, pl.maxHp * 0.4); E.shieldT.textContent = 'Shield ' + Math.ceil(pl.shield); }
    E.gold.textContent = `💰 ${formatNum(pr.gold)}`;
    E.kingdom.textContent = g.kingdom.founded ? `🏰 Pop ${g.kingdom.population} · +${g.kingdom.income}/min` : '';
    this.q('[data-a="kingdom"]').style.display = g.kingdom.founded ? '' : 'none';
    const sts = [...pl.status.keys()];
    const key = sts.join(',');
    if (key !== this._stKey) { this._stKey = key; E.statusIcons.innerHTML = sts.map((s) => `<b style="color:${STATUS[s]?.color || '#fff'}">${STATUS[s]?.name || s}</b>`).join(''); }
    E.clock.textContent = `${g.sky.isNight() ? '🌙' : '☀️'} ${g.sky.hourString()}  ·  ${g.world.enemyCount()} foes nearby`;
    E.badge.classList.toggle('hidden', !g.state.creative);
    // hotbar
    this.refreshSlots();
    this.slots.forEach((s) => {
      const sk = s.id && SKILL_MAP.get(s.id);
      const cd = sk ? (pl.cooldowns.get(sk.id) || 0) : 0;
      s.cd.style.height = sk && cd > 0 ? (cd / sk.cd * 100) + '%' : '0';
      s.cdt.textContent = cd > 0 ? cd.toFixed(cd < 1 ? 1 : 0) : '';
      s.root.classList.toggle('nomana', !!sk && !pl.godMode && pl.mp < sk.mana);
    });
    this.ultSlot.cd.style.height = (100 - pl.ult) + '%';
    this.ultSlot.cdt.textContent = pl.ult >= 100 ? '' : Math.floor(pl.ult) + '%';
    this.ultSlot.root.classList.toggle('ready', pl.ult >= 100);
    // boss bar
    const bossy = (e) => (e.isBoss || e.elite || e.tourney) && e.alive && e.team === 'enemy';
    const boss = (pl.lockTarget && bossy(pl.lockTarget)) ? pl.lockTarget : g.world.entities.find((e) => bossy(e) && e.pos.distanceToSquared(pl.pos) < 80 * 80);
    E.boss.classList.toggle('hidden', !boss);
    if (boss) {
      const ph = boss.phases || 1, cur = boss.phase || 1;
      const segMax = boss.maxHp / ph, segLow = boss.maxHp - cur * segMax;
      const segHp = ph > 1 ? Math.max(0, boss.hp - segLow) : boss.hp;
      E.bossName.textContent = `${boss.name}${boss.enraged ? ' 〔ENRAGED〕' : ''} · Lv.${boss.level}`;
      E.bossSub.textContent = boss.title || (boss.elite ? 'Mini-Boss' : '');
      E.bossHp.style.width = pct(segHp, ph > 1 ? segMax : boss.maxHp);
      E.bossT.textContent = `${formatNum(boss.hp)} / ${formatNum(boss.maxHp)}${ph > 1 ? `  ·  Bar ${ph - cur + 1}` : ''}`;
      E.bossPips.innerHTML = ph > 1 ? Array.from({ length: ph }, (_, i) => `<b class="${i < ph - cur + 1 ? 'on' : ''}"></b>`).join('') : '';
      E.boss.classList.toggle('elite', !!boss.elite && !boss.isBoss);
    }
    // pop
    if (this.popT > 0) { this.popT -= dt; if (this.popT <= 0) E.pop.classList.remove('show'); }
    // minimap @ 10Hz
    this.mmTimer -= dt;
    if (this.mmTimer <= 0) { this.mmTimer = 0.1; this.drawMinimap(); }
    // FPS
    this.fpsAcc += dt; this.fpsFrames++;
    if (this.fpsAcc > 0.5) { E.fps.textContent = `${Math.round(this.fpsFrames / this.fpsAcc)} FPS · ${g.renderer.renderer.info.render.calls} draws · ${g.particles.total} particles`; this.fpsAcc = 0; this.fpsFrames = 0; }
    E.fps.classList.toggle('hidden', !g.state.settings.showFps);
    // interact hint
    const it = g.world.nearestInteractable(pl.pos);
    const tame = !it && pl.tameTarget();
    const down = [...g.party.ents.values()].find((c) => c.isDown && c.pos.distanceToSquared(pl.pos) < 16);
    const hint = down ? `[E] Revive ${down.C.name}` : it ? `[E] ${it.label}` : tame ? `[F] Tame ${tame.name} 💖` : '';
    E.hint.classList.toggle('hidden', !hint);
    if (hint) E.hint.textContent = g.touchActive ? hint.replace(/^\[.\] /, '👆 ') : hint;
    this.touchHint = !!hint;
    // quest tracker
    const qs = g.guild.d.active;
    const qkey = qs.map((q) => q.id + q.progress).join('|') + g.guild.d.rank;
    const gReg = g.guild.registered;
    if (qkey + gReg !== this._qkey) { this._qkey = qkey + gReg; E.tracker.innerHTML = !gReg ? '<div class="q"><b>📌 Story</b><br>Register at the Adventurer\'s Guild (📜 on the minimap)</div>' : `<div><span class="rank-pill" style="color:${RANK_COLORS[g.guild.rank]}">Guild ${RANKS[g.guild.rank]}-Rank</span></div>` + qs.map((q) => `<div class="q"><b>${q.title}</b><br>${q.type === 'escort' ? (q.progress ? 'Arrived!' : 'Protect the caravan') : `${q.progress}/${q.n}`}</div>`).join(''); }
    // siege banner
    const sg = g.siege.status();
    const ts = g.tournament?.status();
    E.siege.classList.toggle('hidden', !sg && !g.siege.warning && !g.arena.active && !ts);
    if (ts) E.siege.textContent = ts;
    if (sg) E.siege.innerHTML = `🩸 SIEGE of ${sg.target} — ${sg.name}<br>Wave ${sg.wave}/${sg.waves} · ${sg.foes} invaders · Keep ${Math.round(sg.keep * 100)}%`;
    else if (g.siege.warning) E.siege.textContent = `🌑 Invasion approaching ${g.siege.target().name} in ${Math.max(0, Math.round(g.kingdom.d.siegeT))}s`;
    else if (ts) { /* tournament */ } else if (g.arena.active) E.siege.textContent = `🏟 Colosseum Gauntlet — Round ${g.arena.round}/5 · ${g.arena.foes.length} foes`;
    // region banner
    const reg = g.dungeon.active ? 'dungeon' : regionAt(pl.pos.x, pl.pos.z);
    if (reg !== this._reg) {
      this._reg = reg;
      if (this._regInit && reg !== 'dungeon') {
        const R = REGIONS[reg];
        const name = reg === 'dungeon' ? g.dungeon.active.name : R ? (reg === 'frontier' && g.kingdom.founded ? g.kingdom.d.name : R.name) : 'The Wilds';
        E.region.innerHTML = `${name}<small>${reg === 'dungeon' ? 'DUNGEON' : R ? `${R.race.toUpperCase()} · LV ${R.danger[0]}-${R.danger[1]}` : 'UNCLAIMED LANDS'}</small>`;
        E.region.style.color = R?.color || (reg === 'dungeon' ? '#c080ff' : '#e8e0ff');
        E.region.classList.add('show'); clearTimeout(this._rt); this._rt = setTimeout(() => E.region.classList.remove('show'), 2600);
      }
      this._regInit = true;
    }
    this.updateWorldOverlays();
  }
  updateWorldOverlays() {
    const g = this.game, pl = g.player, cam = g.renderer.camera;
    const w = window.innerWidth, h = window.innerHeight;
    const list = g.world.entities.filter((e) => e.alive && e !== pl && e.team !== 'neutral' && !e.isBoss && (e.hp < e.maxHp || e.team === 'player') && e.pos.distanceToSquared(pl.pos) < 45 * 45);
    list.sort((a, b) => a.pos.distanceToSquared(pl.pos) - b.pos.distanceToSquared(pl.pos));
    for (let i = 0; i < this.bars.length; i++) {
      const B = this.bars[i], e = list[i];
      if (!e) { B.b.style.display = 'none'; continue; }
      const v = this._v.copy(e.pos); v.y += e.height + 0.4;
      v.project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { B.b.style.display = 'none'; continue; }
      B.b.style.display = 'block';
      B.b.style.left = ((v.x * 0.5 + 0.5) * w) + 'px'; B.b.style.top = ((-v.y * 0.5 + 0.5) * h) + 'px';
      B.i.style.width = (e.hp / e.maxHp * 100) + '%';
      B.b.classList.toggle('ally', e.team === 'player');
      const label = e.team === 'player' ? e.name : `Lv.${e.level} ${e.name}`;
      if (B.em.textContent !== label) B.em.textContent = label;
    }
    const lt = pl.lockTarget;
    if (lt && lt.alive) {
      const v = this._v.copy(lt.pos); v.y += lt.height * 0.55; v.project(cam);
      if (v.z < 1) { this.reticle.style.display = 'block'; this.reticle.style.left = ((v.x * 0.5 + 0.5) * w) + 'px'; this.reticle.style.top = ((-v.y * 0.5 + 0.5) * h) + 'px'; const s = lt.isBoss ? 2.2 : 1; this.reticle.style.width = this.reticle.style.height = 46 * s + 'px'; this.reticle.style.margin = `${-23 * s}px 0 0 ${-23 * s}px`; }
      else this.reticle.style.display = 'none';
    } else this.reticle.style.display = 'none';
  }
}
