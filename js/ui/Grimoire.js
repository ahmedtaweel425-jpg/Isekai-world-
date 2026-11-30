import { slotCount, SLOT_LEVELS } from '../core/Progression.js';
import { el, hexToCss } from '../core/utils.js';
import { SKILLS, SKILL_MAP, PASSIVES, PASSIVE_MAP, RARITY, searchSkills, COMBO_COUNT } from '../skills/SkillDatabase.js';
import { ELEMENTS, ELEMENT_KEYS, FORMS, FORM_KEYS, MODIFIERS, MOD_KEYS, STATUS } from '../skills/Elements.js';
import { drawSkillIcon } from '../skills/SkillIcons.js';
import { bus } from '../core/EventBus.js';

PASSIVES.forEach((p, i) => { p.reqLevel = p.element ? 5 : 1 + (i % 12) * 2; });

// Searchable / filterable Skill Grimoire with live animated preview, Skill Forge and loadout binding.
export class Grimoire {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'overlay hidden');
    document.getElementById('ui-root').appendChild(this.root);
    this.f = { text: '', element: null, form: null, mod: null, rarity: null, tab: 'all' };
    this.page = 90;
    this.sel = null;
    this.target = 0;
    this.raf = 0;
  }
  get pl() { return this.game.player; }
  open() {
    this.root.classList.remove('hidden');
    if (!this.sel) this.sel = SKILL_MAP.get(this.pl.progress.active[0]) || SKILLS[0];
    this.build();
    this.animate();
  }
  close() { this.root.classList.add('hidden'); cancelAnimationFrame(this.raf); }
  isOpen() { return !this.root.classList.contains('hidden'); }
  passiveUnlocked(p) { return this.game.state.creative || this.pl.level >= p.reqLevel; }

  build() {
    const total = SKILLS.length;
    this.root.innerHTML = `
      <div class="grimoire panel">
        <div class="grim-head">
          <div class="h1">📖 Skill Grimoire</div>
          <div class="grim-count"></div>
          <div style="flex:1"></div>
          <input type="search" placeholder="Search ${total.toLocaleString()} skills… (name, element, form)" style="min-width:min(300px,60vw)" value="${this.f.text}">
          <button class="btn" data-close>✕</button>
        </div>
        <div class="grim-filters">
          <div class="chips" data-row="tab"></div>
          <div class="chips" data-row="element"></div>
          <div class="chips" data-row="form"></div>
          <div class="chips" data-row="mod"></div>
        </div>
        <div class="grim-list scroll"></div>
        <div class="grim-detail panel scroll"></div>
      </div>`;
    this.list = this.root.querySelector('.grim-list');
    this.detail = this.root.querySelector('.grim-detail');
    this.root.querySelector('[data-close]').addEventListener('click', () => this.game.ui.closeAll());
    const search = this.root.querySelector('input[type=search]');
    search.addEventListener('input', () => { this.f.text = search.value; this.page = 90; this.renderList(); });
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.game.ui.closeAll(); });
    this.renderChips();
    this.renderList();
    this.renderDetail();
  }
  renderChips() {
    const mk = (row, items, key) => {
      const c = this.root.querySelector(`[data-row=${row}]`);
      c.innerHTML = items.map(([k, label, color]) => `<span class="chip ${this.f[key] === k ? 'on' : ''}" data-k="${k ?? ''}" style="${color ? `color:${color}` : ''}">${label}</span>`).join('');
      c.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => { const k = ch.dataset.k || null; this.f[key] = this.f[key] === k ? (key === 'tab' ? 'all' : null) : k; this.page = 90; this.renderChips(); this.renderList(); this.game.audio.play('ui'); }));
    };
    mk('tab', [['all', '✦ All Skills'], ['unique', '★ Unique Isekai', '#ff7aa8'], ['unlocked', '🔓 Learned'], ['passive', '◈ Passives', '#7affc8'], ['forge', '⚒ Skill Forge', '#ffd36a']], 'tab');
    mk('element', ELEMENT_KEYS.map((k) => [k, `${ELEMENTS[k].glyph} ${ELEMENTS[k].name}`, k === 'shadow' ? '#b48cff' : hexToCss(ELEMENTS[k].color)]), 'element');
    mk('form', FORM_KEYS.map((k) => [k, FORMS[k].name]), 'form');
    mk('mod', [...MOD_KEYS.map((k) => [k, MODIFIERS[k].name]), ...Object.keys(RARITY).filter((r) => r !== 'unique').map((r) => ['r:' + r, RARITY[r].name, RARITY[r].color])], 'mod');
  }
  results() {
    const f = this.f;
    let rarity = null, mod = f.mod;
    if (mod?.startsWith('r:')) { rarity = mod.slice(2); mod = null; }
    return searchSkills({ text: f.text, element: f.element, form: f.form, mod, rarity, uniqueOnly: f.tab === 'unique', unlocked: f.tab === 'unlocked' ? (s) => this.pl.isUnlocked(s) : null });
  }
  renderList() {
    const L = this.list;
    L.innerHTML = '';
    const count = this.root.querySelector('.grim-count');
    if (this.f.tab === 'passive') return this.renderPassives(count);
    if (this.f.tab === 'forge') return this.renderForge(count);
    const res = this.results();
    const learned = this.game.state.creative ? SKILLS.length : this.pl.progress.unlocked.length;
    count.textContent = `${res.length.toLocaleString()} shown · ${SKILLS.length.toLocaleString()} total (${COMBO_COUNT} combinatorial + ${SKILLS.length - COMBO_COUNT} unique) · ${learned} learned${this.game.state.creative ? ' (God Mode: all)' : ''}`;
    const frag = document.createDocumentFragment();
    for (const s of res.slice(0, this.page)) frag.appendChild(this.card(s));
    L.appendChild(frag);
    if (res.length > this.page) {
      const more = el('button', 'btn more-btn', `Show more (${res.length - this.page} remaining)`);
      more.addEventListener('click', () => { this.page += 150; this.renderList(); });
      L.appendChild(more);
    }
  }
  card(s) {
    const unlocked = this.pl.isUnlocked(s);
    const c = el('div', `skill-card ${this.sel === s ? 'sel' : ''} ${unlocked ? '' : 'locked'}`);
    const cv = document.createElement('canvas'); drawSkillIcon(cv, s, 40);
    const E = ELEMENTS[s.element];
    c.appendChild(cv);
    const m = el('div', 'sc-m', `<div class="sc-t" style="color:${s.unique ? '#ffb0c8' : RARITY[s.rarity].color}">${unlocked ? '' : '🔒 '}${s.name}</div><div class="sc-s">${s.unique ? '★ ' + s.title : `${E.name} · ${FORMS[s.form].name} · ${MODIFIERS[s.mods[0]].name}`}</div>`);
    c.appendChild(m);
    c.addEventListener('click', () => { this.sel = s; this.list.querySelectorAll('.skill-card.sel').forEach((x) => x.classList.remove('sel')); c.classList.add('sel'); this.renderDetail(); this.game.audio.play('ui'); });
    c.addEventListener('dblclick', () => this.bind(s, this.target));
    return c;
  }
  renderPassives(count) {
    count.textContent = `${PASSIVES.length} passives · 4 passive slots`;
    for (const p of PASSIVES) {
      const ok = this.passiveUnlocked(p);
      const c = el('div', `skill-card ${this.sel === p ? 'sel' : ''} ${ok ? '' : 'locked'}`);
      const ic = el('div', '', p.element ? ELEMENTS[p.element].glyph : '◈');
      Object.assign(ic.style, { width: '40px', height: '40px', borderRadius: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', flex: 'none', background: p.element ? `radial-gradient(${hexToCss(ELEMENTS[p.element].color)}, #120828)` : 'radial-gradient(#7affc8, #082818)' });
      c.appendChild(ic);
      c.appendChild(el('div', 'sc-m', `<div class="sc-t">${ok ? '' : '🔒 '}${p.name}</div><div class="sc-s">${p.desc}</div>`));
      c.addEventListener('click', () => { this.sel = p; this.renderList(); this.renderDetail(); });
      this.list.appendChild(c);
    }
  }
  renderForge(count) {
    count.textContent = 'Combine any Element + Form + Modifier into one of 1,536 abilities';
    const f = this.forge || (this.forge = { e: 'fire', f: 'arc', m: 'homing' });
    const sel = (key, keys, table) => `<select data-fk="${key}">${keys.map((k) => `<option value="${k}" ${f[key] === k ? 'selected' : ''}>${table[k].name}</option>`).join('')}</select>`;
    const box = el('div', 'panel', `
      <div class="h2" style="margin-bottom:10px">⚒ Skill Forge</div>
      <div class="row">${sel('e', ELEMENT_KEYS, ELEMENTS)} <b>+</b> ${sel('f', FORM_KEYS, FORMS)} <b>+</b> ${sel('m', MOD_KEYS, MODIFIERS)}</div>
      <div class="forge-out" style="margin-top:12px"></div>`);
    box.style.padding = '14px'; box.style.gridColumn = '1 / -1';
    this.list.appendChild(box);
    const out = box.querySelector('.forge-out');
    const upd = () => {
      const s = SKILL_MAP.get(`${f.e}:${f.f}:${f.m}`);
      this.sel = s;
      out.innerHTML = '';
      out.appendChild(this.card(s));
      this.renderDetail();
    };
    box.querySelectorAll('select').forEach((s) => s.addEventListener('change', () => { f[s.dataset.fk] = s.value; upd(); }));
    upd();
  }
  renderDetail() {
    const d = this.detail, s = this.sel;
    const pr = this.pl.progress;
    const isPassive = s && PASSIVE_MAP.has(s.id);
    const nSlots = slotCount(this.game.state);
    const slotHtml = pr.active.map((id, i) => i < nSlots ? `<div class="lslot ${!isPassive && this.target === i ? 'target' : ''}" data-slot="${i}"><canvas></canvas><em>${i + 1}</em></div>`
      : (SLOT_LEVELS[i] ? `<div class="lslot locked" title="Unlocks at Lv ${SLOT_LEVELS[i]}" style="display:flex;align-items:center;justify-content:center;font-size:11px;opacity:.55">🔒 Lv${SLOT_LEVELS[i]}</div>` : '')).join('');
    const pasHtml = pr.passive.map((id, i) => `<div class="lslot ${isPassive && this.target === i ? 'target' : ''}" data-pslot="${i}" title="${id ? PASSIVE_MAP.get(id)?.name : 'Empty'}" style="display:flex;align-items:center;justify-content:center;font-size:11px;text-align:center;padding:2px">${id ? PASSIVE_MAP.get(id)?.name : '—'}</div>`).join('');
    let body = '';
    if (!s) body = '<div class="muted">Select a skill.</div>';
    else if (isPassive) {
      const ok = this.passiveUnlocked(s);
      body = `<div class="det-name">${s.name}</div><div class="det-desc">${s.desc}</div><div class="muted">Requires Lv.${s.reqLevel}${ok ? ' ✔' : ' 🔒'}</div>
        <div class="row"><span class="muted">Equip to passive slot:</span>${[0, 1, 2, 3].map((i) => `<button class="btn small" data-pbind="${i}" ${ok ? '' : 'disabled'}>P${i + 1}</button>`).join('')}</div>`;
    } else {
      const E = ELEMENTS[s.element], unlocked = this.pl.isUnlocked(s);
      const stages = s.unique ? `<div class="det-desc">${s.stages.map((st, i) => `<div>▸ Stage ${i + 1}: <b style="color:${hexToCss(ELEMENTS[st.element].color)}">${ELEMENTS[st.element].name} ${FORMS[st.form].name}</b>${st.mods.length ? ' · ' + st.mods.map((m) => MODIFIERS[m].name).join(', ') : ''}${st.count ? ` ×${st.count}` : ''}</div>`).join('')}</div>` : '';
      body = `
        <canvas class="det-icon" width="320" height="150"></canvas>
        <div class="det-name" style="color:${s.unique ? '#ffb0c8' : RARITY[s.rarity].color}">${s.name}</div>
        ${s.unique ? `<div style="color:#ffd36a;font-size:12px">★ ${s.title}</div>` : ''}
        <div class="det-tags"><b style="color:${hexToCss(E.color)}">${E.glyph} ${E.name}</b><b>${FORMS[s.form].name}</b>${s.mods.map((m) => `<b style="color:#c8b8ff">${MODIFIERS[m].name}</b>`).join('')}<b style="color:${RARITY[s.rarity].color}">${RARITY[s.rarity].name}</b></div>
        <div class="det-stats">
          <div><span>Damage</span> ${Math.round(s.dmg * this.pl.skillPower(s.element))}${s.form === 'beam' || s.form === 'domain' || s.form === 'singularity' || s.form === 'orbit' ? '/tick' : ''}</div>
          <div><span>Mana</span> ${s.unique ? 'Ultimate' : s.mana}</div>
          <div><span>Cooldown</span> ${s.unique ? '100% charge' : s.cd + 's'}</div>
          <div><span>Range</span> ${s.range ? s.range + 'm' : 'Self'}</div>
          <div><span>Status</span> <b style="color:${STATUS[E.status]?.color}">${STATUS[E.status]?.name}</b></div>
          <div><span>Req.</span> Lv.${s.level} ${unlocked ? '✔' : '🔒'}</div>
        </div>
        <div class="det-desc">${s.desc}</div>
        ${stages}
        <div class="row">
          ${s.unique ? `<button class="btn gold small" data-ult ${unlocked ? '' : 'disabled'}>★ Set as Ultimate (R)</button>` : ''}
          <button class="btn pink small" data-test ${unlocked ? '' : 'disabled'}>▶ Test Cast</button>
        </div>
        <div class="row"><span class="muted">Bind:</span>${Array.from({ length: slotCount(this.game.state) }, (_, i) => i).map((i) => `<button class="btn small" data-bind="${i}" ${unlocked ? '' : 'disabled'}>${i + 1}</button>`).join('')}</div>
        ${unlocked ? '' : '<div class="muted" style="font-size:12px">Learn by levelling up, defeating bosses, or enable ✨ God Mode to unlock all 1,500+ skills instantly.</div>'}`;
    }
    d.innerHTML = `${body}
      <div class="h2" style="margin-top:4px">Active Loadout <span class="muted" style="font-size:11px;text-transform:none">(tap slot, double-click skill)</span></div>
      <div class="loadout">${slotHtml}</div>
      <div class="row" style="align-items:center"><span class="muted">Ultimate:</span><b style="color:#ffd36a">${SKILL_MAP.get(pr.ultimate)?.name || '—'}</b></div>
      <div class="h2">Passive Slots</div>
      <div class="loadout passive">${pasHtml}</div>`;
    d.querySelectorAll('[data-slot]').forEach((sl) => {
      const i = +sl.dataset.slot;
      drawSkillIcon(sl.querySelector('canvas'), SKILL_MAP.get(pr.active[i]), 64);
      sl.title = SKILL_MAP.get(pr.active[i])?.name || 'Empty';
      sl.addEventListener('click', () => { if (this.sel && !isPassive && this.target === i) this.bind(this.sel, i); this.target = i; this.renderDetail(); });
    });
    d.querySelectorAll('[data-pslot]').forEach((sl) => sl.addEventListener('click', () => { const i = +sl.dataset.pslot; if (isPassive && this.target === i) this.bindPassive(s, i); else if (!isPassive && pr.passive[i]) { pr.passive[i] = null; this.pl.recalc(); } this.target = i; this.renderDetail(); }));
    d.querySelectorAll('[data-bind]').forEach((b) => b.addEventListener('click', () => this.bind(s, +b.dataset.bind)));
    d.querySelectorAll('[data-pbind]').forEach((b) => b.addEventListener('click', () => this.bindPassive(s, +b.dataset.pbind)));
    d.querySelector('[data-ult]')?.addEventListener('click', () => { pr.ultimate = s.id; this.game.audio.play('levelup'); bus.emit('toast', { text: `★ Ultimate set: ${s.name}` }); this.renderDetail(); });
    d.querySelector('[data-test]')?.addEventListener('click', () => {
      this.game.ui.closeAll();
      setTimeout(() => { const p = this.pl; p.cooldowns.delete(s.id); if (s.unique) { const u = p.ult; p.ult = 100; p.castSkill(s, true); if (!this.game.state.creative) p.ult = u; } else p.castSkill(s); }, 120);
    });
    this.previewCanvas = d.querySelector('.det-icon');
  }
  bind(s, i) {
    if (!s || PASSIVE_MAP.has(s.id)) return;
    if (i >= slotCount(this.game.state)) { bus.emit('toast', { text: `🔒 Slot ${i + 1} unlocks at Lv ${SLOT_LEVELS[i]}` }); return; }
    if (!this.pl.isUnlocked(s)) { bus.emit('toast', { text: '🔒 Skill not learned yet (enable God Mode for all skills).' }); return; }
    const pr = this.pl.progress;
    const prev = pr.active.indexOf(s.id);
    if (prev >= 0 && prev !== i) pr.active[prev] = pr.active[i];
    pr.active[i] = s.id;
    this.game.audio.play('shield');
    this.target = (i + 1) % slotCount(this.game.state);
    this.renderDetail();
    this.game.state.save();
  }
  bindPassive(p, i) {
    if (!this.passiveUnlocked(p)) return;
    const pr = this.pl.progress;
    const prev = pr.passive.indexOf(p.id);
    if (prev >= 0) pr.passive[prev] = null;
    pr.passive[i] = p.id;
    this.pl.recalc();
    this.game.audio.play('shield');
    this.renderDetail();
  }
  // --------------------------------------------------------------- animated 2D preview of the selected form
  animate() {
    const t0 = performance.now();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const cv = this.previewCanvas, s = this.sel;
      if (!cv || !s || PASSIVE_MAP.has(s.id) || !cv.isConnected) return;
      const c = cv.getContext('2d'), W = cv.width, H = cv.height;
      const t = ((performance.now() - t0) / 1000) % 2.4;
      const st = s.stages[Math.floor(((performance.now() - t0) / 2400)) % s.stages.length];
      const E = ELEMENTS[st.element];
      const col = hexToCss(E.color), col2 = hexToCss(E.color2);
      const big = st.mods.includes('colossal') ? 1.6 : 1;
      const multi = st.mods.includes('multicast') ? 3 : 1;
      c.fillStyle = 'rgba(7,4,20,0.35)'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#1a1030'; c.fillRect(0, H - 22, W, 22);
      const cx = 46, cy = H - 34;
      c.fillStyle = '#e8e0ff'; c.beginPath(); c.arc(cx, cy - 10, 8, 0, 7); c.fill(); c.fillRect(cx - 5, cy - 2, 10, 14);
      const ex = W - 60;
      for (let i = 0; i < 3; i++) { c.fillStyle = '#ff6a80'; c.beginPath(); c.arc(ex + (i - 1) * 22, cy + 2 - (i % 2) * 6, 7, 0, 7); c.fill(); }
      c.save(); c.shadowColor = col; c.shadowBlur = 16; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 4 * big;
      const k = Math.min(1, t / 1.4);
      for (let m = 0; m < multi; m++) {
        const off = (m - (multi - 1) / 2) * 16, km = Math.max(0, Math.min(1, (t - m * 0.15) / 1.4));
        switch (st.form) {
          case 'arc': { const x = cx + km * (W - 110); c.beginPath(); c.arc(x - 20, cy - 10 + off, 22 * big, -1.1, 1.1); c.stroke(); break; }
          case 'beam': c.lineWidth = 8 * big * (1 - Math.abs(0.5 - k)); c.beginPath(); c.moveTo(cx + 10, cy - 10 + off * 0.5); c.lineTo(W - 10, cy - 10 + off * 0.5); c.stroke(); break;
          case 'meteor': { const y = -20 + km * (cy + 10); c.beginPath(); c.arc(ex - 30 + off * 2, y, 12 * big, 0, 7); c.fill(); if (km >= 1) { c.globalAlpha = 0.5; c.beginPath(); c.arc(ex - 30 + off * 2, cy, 40 * big, 0, 7); c.stroke(); c.globalAlpha = 1; } break; }
          case 'domain': c.globalAlpha = 0.35; c.beginPath(); c.arc(cx + 60, cy + 10, k * 120 * big, Math.PI, 0); c.fill(); c.globalAlpha = 1; c.stroke(); break;
          case 'summon': { const x = cx + 30 + m * 26 + km * 120; c.globalAlpha = Math.min(1, km * 3); c.beginPath(); c.arc(x, cy - 18, 7, 0, 7); c.fill(); c.fillRect(x - 6, cy - 10, 12, 18); c.globalAlpha = 1; break; }
          case 'blink': { const x = cx + km * (ex - cx - 40); c.globalAlpha = 0.4; c.fillRect(cx, cy - 6, x - cx, 4); c.globalAlpha = 1; c.beginPath(); c.arc(x, cy - 8, 8, 0, 7); c.fill(); break; }
          case 'orbit': for (let i = 0; i < 4; i++) { const a = t * 5 + i * Math.PI / 2 + m; c.beginPath(); c.arc(cx + Math.cos(a) * 30 * big, cy - 10 + Math.sin(a) * 14 * big, 5, 0, 7); c.fill(); } break;
          case 'barrage': for (let i = 0; i < 7; i++) { const kk = Math.max(0, Math.min(1, (t - i * 0.08 - m * 0.2) / 0.9)); if (kk > 0 && kk < 1) { c.beginPath(); c.arc(cx + kk * (ex - cx), cy - 10 + (i - 3) * 4 * (1 - kk), 4 * big, 0, 7); c.fill(); } } break;
          case 'barrier': c.globalAlpha = 0.6; c.fillRect(cx + 50 + m * 14, cy + 12 - k * 70 * big, 10, k * 70 * big); c.globalAlpha = 1; break;
          case 'nova': c.globalAlpha = 1 - k; c.beginPath(); c.ellipse(cx, cy, k * 160 * big, k * 40 * big, 0, 0, 7); c.stroke(); c.globalAlpha = 1; break;
          case 'chain': { c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx + 10, cy - 10); const n = Math.floor(k * 4); for (let i = 0; i <= n && i < 3; i++) { c.lineTo(ex + (i - 1) * 22 + Math.random() * 6, cy - Math.random() * 10); } c.stroke(); break; }
          case 'singularity': { const x = ex - 40; c.fillStyle = '#000'; c.beginPath(); c.arc(x, cy - 30, 12 * big * Math.min(1, k * 2), 0, 7); c.fill(); c.beginPath(); c.ellipse(x, cy - 30, 34 * big, 10 * big, t * 2, 0, 7); c.stroke(); break; }
          default: break;
        }
      }
      // element particles
      for (let i = 0; i < 6; i++) { c.fillStyle = Math.random() < 0.5 ? col : col2; c.globalAlpha = Math.random(); c.fillRect(Math.random() * W, Math.random() * (H - 22), 2, 2); }
      c.globalAlpha = 1; c.restore();
      c.fillStyle = '#fff'; c.font = '700 11px sans-serif'; c.fillText(`${E.name} ${FORMS[st.form].name}`, 8, 14);
    };
    loop();
  }
}
