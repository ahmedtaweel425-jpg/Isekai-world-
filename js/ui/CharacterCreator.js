import { el, pick } from '../core/utils.js';
import { RACES, CLASSES, HAIR_STYLES, HAIR_COLORS, EYE_COLORS, HORNS, WINGS, SCARS, ARMORS, CAPES, ARMOR_COLORS, CAPE_COLORS, RANDOM_NAMES } from '../character/CharacterData.js';
import { ELEMENTS, ELEMENT_KEYS } from '../skills/Elements.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { defaultProgress } from '../core/GameState.js';

// Full-screen character creator with live 3D preview (uses the main renderer in showcase mode).
export class CharacterCreator {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'creator hidden');
    document.getElementById('ui-root').appendChild(this.root);
    this.isNew = false;
  }
  open(isNew = false) {
    this.isNew = isNew;
    this.origClass = this.game.state.profile.classId;
    this.render();
    this.root.classList.remove('hidden');
  }
  close() { this.root.classList.add('hidden'); }
  get p() { return this.game.state.profile; }
  set(key, val, rerender = false) {
    this.p[key] = val;
    clearTimeout(this._rb);
    this._rb = setTimeout(() => { this.game.player.rebuild(); this.game.player.recalc(true); }, 40);
    this.game.audio.play('ui');
    if (rerender) this.render(); else this.updateInfo();
  }
  setRace(r) {
    const R = RACES[r];
    this.p.race = r;
    this.p.skinColor = R.skins[1] || R.skins[0];
    this.p.horns = R.defaults.horns || 'none';
    this.p.wings = R.defaults.wings || 'none';
    this.p.halo = !!R.defaults.halo;
    if (R.defaults.hairColor) this.p.hairColor = R.defaults.hairColor;
    this.set('race', r, true);
  }
  randomize() {
    const p = this.p;
    p.name = pick(RANDOM_NAMES);
    const r = pick(Object.keys(RACES)); const R = RACES[r];
    Object.assign(p, {
      race: r, skinColor: pick(R.skins), horns: R.defaults.horns || (Math.random() < 0.15 ? pick(Object.keys(HORNS)) : 'none'),
      wings: R.defaults.wings || (Math.random() < 0.2 ? pick(Object.keys(WINGS)) : 'none'), halo: !!R.defaults.halo || Math.random() < 0.1,
      hairStyle: pick(Object.keys(HAIR_STYLES)), hairColor: pick(HAIR_COLORS), eyeColor: pick(EYE_COLORS), scar: Math.random() < 0.25 ? pick(['eye', 'cheek', 'cross']) : 'none',
      armor: pick(Object.keys(ARMORS)), armorColor: pick(ARMOR_COLORS), trimColor: pick(['#e8c060', '#c0c8d8', '#ff7ab0', '#60d0ff', '#ff4040']),
      cape: pick(Object.keys(CAPES)), capeColor: pick(CAPE_COLORS), classId: pick(Object.keys(CLASSES)), aura: 'auto',
    });
    this.set('name', p.name, true);
  }
  opts(key, table, cols = 3, extra = null) {
    const cur = this.p[key];
    return `<div class="opt-grid" style="grid-template-columns:repeat(${cols},1fr)">${Object.entries(table).map(([k, v]) => {
      const name = typeof v === 'string' ? v : v.name;
      const sub = extra ? extra(k, v) : '';
      return `<div class="opt ${String(cur) === String(k) ? 'on' : ''}" data-k="${key}" data-v="${k}">${name}${sub ? `<small>${sub}</small>` : ''}</div>`;
    }).join('')}</div>`;
  }
  swatches(key, colors) {
    const cur = (this.p[key] || '').toLowerCase();
    return `<div class="swatches">${colors.map((c) => `<div class="swatch ${c.toLowerCase() === cur ? 'on' : ''}" style="background:${c}" data-sw="${key}" data-c="${c}"></div>`).join('')}<input type="color" value="${this.p[key]}" data-color="${key}"></div>`;
  }
  render() {
    const p = this.p;
    const auraTable = { auto: 'Class', none: 'None', ...Object.fromEntries(ELEMENT_KEYS.map((k) => [k, ELEMENTS[k].name])) };
    this.root.innerHTML = `
      <div class="creator-panel panel">
        <div class="row" style="justify-content:space-between"><div class="h1">${this.isNew ? 'Reincarnation' : 'Character'}</div><button class="btn small" data-act="random">🎲 Random</button></div>
        <div class="creator-body scroll">
          <div class="creator-section"><label>Name</label><input type="text" maxlength="18" value="${p.name.replace(/"/g, '')}" data-name></div>
          <div class="creator-section"><label>Race</label>${this.opts('race', RACES, 3)}</div>
          <div class="creator-section"><label>Starting Class</label>${this.opts('classId', CLASSES, 3, (k, v) => v.weapon)}</div>
          <div class="creator-section"><label>Hair Style</label>${this.opts('hairStyle', HAIR_STYLES, 3)}</div>
          <div class="creator-section"><label>Hair Color</label>${this.swatches('hairColor', HAIR_COLORS)}</div>
          <div class="creator-section"><label>Eye Color (glow)</label>${this.swatches('eyeColor', EYE_COLORS)}</div>
          <div class="creator-section"><label>Skin</label>${this.swatches('skinColor', RACES[p.race].skins)}</div>
          <div class="creator-section"><label>Horns</label>${this.opts('horns', HORNS, 3)}</div>
          <div class="creator-section"><label>Wings</label>${this.opts('wings', WINGS, 3)}</div>
          <div class="creator-section"><label>Halo</label>${this.opts('halo', { false: 'None', true: 'Halo' }, 2)}</div>
          <div class="creator-section"><label>Scars</label>${this.opts('scar', SCARS, 4)}</div>
          <div class="creator-section"><label>Armor Set</label>${this.opts('armor', ARMORS, 2)}</div>
          <div class="creator-section"><label>Armor Color</label>${this.swatches('armorColor', ARMOR_COLORS)}</div>
          <div class="creator-section"><label>Trim / Accent</label>${this.swatches('trimColor', ['#e8c060', '#c0c8d8', '#ff7ab0', '#60d0ff', '#ff4040', '#60ff90', '#1a1a1a'])}</div>
          <div class="creator-section"><label>Cape</label>${this.opts('cape', CAPES, 3)}</div>
          <div class="creator-section"><label>Cape Color</label>${this.swatches('capeColor', CAPE_COLORS)}</div>
          <div class="creator-section"><label>Elemental Aura</label>${this.opts('aura', auraTable, 3)}</div>
        </div>
        <div class="row"><button class="btn primary" style="flex:1" data-act="confirm">${this.isNew ? '⚔ Begin Adventure' : '✔ Apply'}</button>${this.isNew ? '' : '<button class="btn" data-act="cancel">Close</button>'}</div>
      </div>
      <div class="creator-stage">
        <div class="creator-info panel"></div>
        <div class="creator-rotate"><button class="btn" data-act="rotL">⟲</button><button class="btn" data-act="rotR">⟳</button></div>
      </div>`;
    this.root.querySelectorAll('.opt').forEach((o) => o.addEventListener('click', () => {
      const k = o.dataset.k; let v = o.dataset.v;
      if (k === 'race') return this.setRace(v);
      if (k === 'halo') v = v === 'true';
      this.set(k, v, true);
    }));
    this.root.querySelectorAll('.swatch').forEach((s) => s.addEventListener('click', () => this.set(s.dataset.sw, s.dataset.c, true)));
    this.root.querySelectorAll('input[type=color]').forEach((c) => c.addEventListener('input', () => this.set(c.dataset.color, c.value)));
    const nm = this.root.querySelector('[data-name]');
    nm.addEventListener('input', () => { this.p.name = nm.value.trim() || 'Summoned Hero'; this.game.player.name = this.p.name; this.updateInfo(); });
    this.root.querySelector('[data-act=random]').addEventListener('click', () => this.randomize());
    this.root.querySelector('[data-act=confirm]').addEventListener('click', () => this.confirm());
    this.root.querySelector('[data-act=cancel]')?.addEventListener('click', () => this.game.ui.closeAll());
    this.root.querySelector('[data-act=rotL]').addEventListener('click', () => { this.game.rig.showcaseAngle -= 0.6; });
    this.root.querySelector('[data-act=rotR]').addEventListener('click', () => { this.game.rig.showcaseAngle += 0.6; });
    this.updateInfo();
  }
  updateInfo() {
    const info = this.root.querySelector('.creator-info');
    if (!info) return;
    const p = this.p, R = RACES[p.race], C = CLASSES[p.classId];
    const pl = this.game.player;
    const stat = (n, v, max) => `<span>${n}</span><div class="sbar"><i style="width:${Math.min(100, v / max * 100)}%"></i></div><span>${Math.round(v)}</span>`;
    const ult = SKILL_MAP.get(C.ultimate);
    info.innerHTML = `
      <div class="h2">${p.name}</div>
      <div style="margin:6px 0"><b>${R.name}</b> — <span class="muted">${R.desc}</span></div>
      <div style="margin:6px 0"><b>${C.name}</b> (${C.weapon}) — <span class="muted">${C.desc}</span></div>
      <div class="stat-grid" style="margin:8px 0">${stat('HP', pl.maxHp, 260)}${stat('MP', pl.maxMp, 220)}${stat('ATK', pl.atk, 30)}${stat('SPD', pl.speed, 11)}</div>
      ${R.affinity ? `<div class="muted">Affinity: ${R.affinity.map((a) => ELEMENTS[a].name).join(', ')} (+15% dmg)</div>` : ''}
      <div style="margin-top:8px" class="muted">Starting arts: ${C.skills.slice(0, 3).map((id) => SKILL_MAP.get(id)?.name).join(' · ')}…</div>
      <div style="margin-top:4px;color:#ffd36a">Ultimate: ${ult?.name || '-'}</div>`;
  }
  confirm() {
    const g = this.game;
    const classChanged = this.origClass !== this.p.classId;
    if (this.isNew) {
      g.state.progress = defaultProgress();
      g.player.progress = g.state.progress;
      g.player.ensureStarterSkills();
    } else if (classChanged) {
      const pr = g.state.progress;
      pr.active = [null, null, null, null, null, null];
      pr.ultimate = null;
      g.player.ensureStarterSkills();
    }
    g.player.rebuild();
    g.player.recalc(true);
    g.state.save();
    this.close();
    g.ui.closeAll();
    if (this.isNew) g.ui.hud.toast(`Welcome to Astraea, ${this.p.name}! The goddess has granted you the [Grimoire] of 1,500+ skills.`, 'levelup');
  }
}
