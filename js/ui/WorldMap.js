import { el } from '../core/utils.js';
import { rankByKey, ELITE_CUTS_BAND } from '../world/BossRanks.js';
import { REGIONS, CIRCLES, DUNGEONS, LAIRS, VILLAGES } from '../world/Regions.js';
import { HALF, WORLD_SIZE } from '../world/Terrain.js';
import { COMPANIONS } from '../character/Companions.js';
import { ENEMY_TYPES } from '../world/Enemy.js';

// Expandable full world map with markers and fast travel.
export class WorldMap {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'overlay hidden');
    this.root.innerHTML = `<div class="panel map-panel"><div class="row map-head"><div class="h1">🗺 World of Astraea</div><div class="travel-note muted" style="font-size:12px"></div><button class="btn" data-x>✕</button></div>
      <div class="worldmap"><canvas width="900" height="900"></canvas></div>
      <div class="map-legend"><span>✦ Teleport circle (click to travel)</span><span>⛩ Dungeon</span><span>☠ World boss</span><span>⭐ Mini-boss</span><span>★ Quest</span><span>🙂 Companion</span><span>🏠 Village</span></div></div>`;
    document.getElementById('ui-root').appendChild(this.root);
    this.cv = this.root.querySelector('canvas');
    this.root.querySelector('[data-x]').addEventListener('click', () => game.ui.closeAll());
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) game.ui.closeAll(); });
    this.cv.addEventListener('click', (e) => this.click(e));
    this.hits = [];
  }
  isOpen() { return !this.root.classList.contains('hidden'); }
  open(travel = false) {
    this.travel = travel || this.game.state.creative;
    this.root.querySelector('.travel-note').textContent = this.travel ? 'Click a discovered circle to teleport' : 'Stand on a Teleport Circle (or use God Mode) to fast travel';
    this.root.classList.remove('hidden');
    this.draw();
  }
  close() { this.root.classList.add('hidden'); }
  toMap(x, z) { const W = this.cv.width; return [(x + HALF) / WORLD_SIZE * W, (z + HALF) / WORLD_SIZE * W]; }
  draw() {
    const g = this.game, c = this.cv.getContext('2d'), W = this.cv.width;
    c.drawImage(g.terrain.colorCanvas, 0, 0, W, W);
    c.fillStyle = 'rgba(10,6,30,0.15)'; c.fillRect(0, 0, W, W);
    this.hits = []; this.rects = [];
    c.textAlign = 'center'; c.textBaseline = 'middle';
    // reserve every icon spot first so labels flow around them
    for (const P of [...VILLAGES, ...DUNGEONS, ...LAIRS, ...CIRCLES]) { const [x, y] = this.toMap(P.x, P.z); this.rects.push([x - 10, y - 10, x + 10, y + 10]); }
    for (const R of Object.values(REGIONS)) {
      const [x, y] = this.toMap(R.x, R.z);
      c.strokeStyle = R.color; c.globalAlpha = 0.5; c.lineWidth = 2; c.setLineDash([6, 6]);
      c.beginPath(); c.arc(x, y, R.r / WORLD_SIZE * W, 0, 7); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      this.label(c, x, y - 44, R.key === 'frontier' && g.kingdom.founded ? g.kingdom.d.name : R.name, '900 18px sans-serif', R.color);
      this.label(c, x, y - 24, `Lv ${R.danger[0]}–${R.danger[1]}${g.kingdom.founded && g.kingdom.d.status[R.key] ? ' · ' + g.kingdom.d.status[R.key] : ''}`, '12px sans-serif', '#fff');
    }
    c.font = '18px sans-serif';
    for (const V of VILLAGES) { const [x, y] = this.toMap(V.x, V.z); c.fillText('🏠', x, y); }
    for (const D of DUNGEONS) { const [x, y] = this.toMap(D.x, D.z); c.font = '18px sans-serif'; c.fillText('⛩', x, y); this.label(c, x, y + 18, `${D.name} (Lv${D.level})${g.state.dungeons.cleared[D.id] ? ' ✔' : ''}`, '11px sans-serif', '#fff'); }
    for (const L of LAIRS) { const [x, y] = this.toMap(L.x, L.z); c.font = '18px sans-serif'; c.fillText('☠', x, y); this.label(c, x, y + 18, ENEMY_TYPES[L.type].name, '11px sans-serif', '#ff9aa8'); }
    c.font = '18px sans-serif';
    for (const m of g.bosses.minis) { const [x, y] = this.toMap(m.x, m.z); c.font = '16px sans-serif'; c.fillText(g.bosses.d.slain[m.id] ? '✩' : '⭐', x, y); const R = rankByKey(ELITE_CUTS_BAND(g.bosses.levelFor(m.x, m.z, 3))); c.font = '10px sans-serif'; c.fillStyle = R.color; c.fillText(R.icon, x, y + 12); c.fillStyle = '#fff'; }
    for (const [k, C] of Object.entries(COMPANIONS)) if (!g.party.isRecruited(k)) { const [x, y] = this.toMap(C.x, C.z); c.font = '14px sans-serif'; c.fillText('🙂', x, y); }
    for (const C of CIRCLES) {
      const [x, y] = this.toMap(C.x, C.z);
      const ok = g.travel.isDiscovered(C.id);
      c.font = '900 22px sans-serif'; c.fillStyle = ok ? '#80e0ff' : '#666'; c.fillText('✦', x, y);
      this.label(c, x, y + 18, ok ? C.name : '???', '11px sans-serif', ok ? '#e0f8ff' : '#999');
      this.hits.push({ x, y, C, ok });
    }
    for (const q of g.guild.d.active) { const t = g.guild.questTarget(q); if (t) { const [x, y] = this.toMap(t.x, t.z); c.font = '22px sans-serif'; c.fillStyle = '#ffd36a'; c.fillText('★', x, y); } }
    const p = g.player.pos;
    const [px, py] = this.toMap(p.x, p.z);
    c.save(); c.translate(px, py); c.rotate(Math.PI - g.player.facing);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
    if (g.dungeon.active) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, W, W); c.fillStyle = '#fff'; c.font = '900 26px sans-serif'; c.fillText('You are inside a dungeon (Rift Realm)', W / 2, W / 2); }
  }
  // text on a dark pill, nudged up/down until it no longer overlaps another label or icon
  label(c, x, y, text, font, color) {
    c.font = font; const w = c.measureText(text).width + 12, h = parseInt(font.match(/(\d+)px/)[1], 10) + 6;
    const hit = (y0) => this.rects.some(([a, b, cc, d]) => x - w / 2 < cc && x + w / 2 > a && y0 - h / 2 < d && y0 + h / 2 > b);
    let yy = y;
    for (const off of [0, 14, -14, 28, -28, 42, -42, 56]) { if (!hit(y + off)) { yy = y + off; break; } }
    this.rects.push([x - w / 2, yy - h / 2, x + w / 2, yy + h / 2]);
    c.fillStyle = 'rgba(10,6,30,.72)'; c.beginPath(); c.roundRect(x - w / 2, yy - h / 2, w, h, h / 2); c.fill();
    c.fillStyle = color; c.fillText(text, x, yy);
  }
  click(e) {
    const r = this.cv.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * this.cv.width, y = (e.clientY - r.top) / r.height * this.cv.height;
    // the nearest circle within a finger's width (the 900 px map is drawn much smaller on a phone)
    const reach = Math.max(18, 24 * this.cv.width / r.width), dist = (h) => Math.hypot(h.x - x, h.y - y);
    const h = this.hits.filter((o) => dist(o) < reach).sort((a, b) => dist(a) - dist(b))[0];
    if (h) {
      if (!h.ok) return;
      if (!this.travel) { this.root.querySelector('.travel-note').textContent = '⚠ You must stand on a Teleport Circle to travel.'; return; }
      this.game.ui.closeAll();
      this.game.travel.travelTo(h.C.id);
      return;
    }
  }
}
