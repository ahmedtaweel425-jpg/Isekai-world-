import { RACES } from './CharacterData.js';
import { BUILD_HOOK } from './CharacterBuilder.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// 10 playable races + the apex True Dragon, Half-Breeds, racial day/night mechanics and
// 3-stage visual Racial Evolution. New races are added to the shared RACES table on import,
// so the existing Character Creator and rig builder pick them up automatically.
// ================================================================================================
Object.assign(RACES, {
  darkelf: {
    name: 'Dark Elf', desc: 'Exiled elves of the underdark. Shadow & Void affinity, deadly agility.',
    skins: ['#8a7a9a', '#6a5a80', '#5a4a6a', '#4a3a5a', '#3a3048', '#7a6a8a'],
    ears: 'elf', tail: null, defaults: { hairColor: '#f0f0ff' }, stats: { hp: -5, mp: 30, atk: 0.07, spd: 0.07 }, affinity: ['shadow', 'void'],
  },
  vampire: {
    name: 'Vampire Noble', short: 'Vampire', desc: 'Undying aristocrats. Night: +20% damage & blood regeneration. Sunlight: −15% damage, +10% damage taken.',
    skins: ['#f4ecf0', '#e8dce4', '#d8ccd8', '#c8bccc', '#b0a4b8'],
    ears: 'pointed', tail: null, defaults: { eyeColor: '#ff3048', hairColor: '#1a1a2a' }, stats: { hp: 10, mp: 20, atk: 0.1, spd: 0.05 }, affinity: ['blood', 'shadow'],
  },
  celestial: {
    name: 'Celestial', desc: 'Star-born envoys of the heavens. Holy & Time affinity, radiant halo and angel wings.',
    skins: ['#fffaf0', '#fdf2e0', '#f0e8ff', '#e0f0ff', '#ffe8c8'],
    ears: 'human', tail: null, defaults: { wings: 'angel', halo: true, hairColor: '#fff4c0', eyeColor: '#ffd040' }, stats: { hp: 5, mp: 35, atk: 0.04, spd: 0.04 }, affinity: ['holy', 'time'],
  },
  lich: {
    name: 'Undead Lich', short: 'Lich', desc: 'A sorcerer who cheated death. Colossal mana (+60), Soul & Ice affinity; weak to Holy (+25% taken).',
    skins: ['#c8d0c0', '#a8b0a0', '#8a9488', '#d8d4c8', '#7a8478'],
    ears: 'pointed', tail: null, glowEyes: true, defaults: { eyeColor: '#40ffd0', hairColor: '#e8e8f0' }, stats: { hp: -15, mp: 60, atk: 0.05, spd: -0.04 }, affinity: ['soul', 'ice'],
  },
  dragon: {
    name: 'True Dragon ★', short: 'Dragon', desc: 'The apex race. A dragon in humanoid form — choose your Dragon Tier colour. Huge stats, slower growth (−15% XP).',
    skins: ['#e8b040', '#c8302a', '#3a80d8', '#e8c040', '#7a40c8', '#1a1420'],
    ears: 'fin', tail: 'dragon', defaults: { horns: 'dragon', wings: 'dragon' }, stats: { hp: 60, mp: 30, atk: 0.18, spd: 0.02, xp: -0.15 }, affinity: ['fire', 'lightning'], scale: 1.1, bulk: 1.12,
  },
});
RACES.beastkin.desc = 'Wild hunters with keen senses. Fastest movement, Lightning affinity. FULL MOON FRENZY: +30% damage & speed.';

// Dragon colour tiers (True Dragon race). Higher tiers unlock through evolution in Story Mode.
export const DRAGON_TIERS = {
  amber: { tier: 1, name: 'Yellow / Amber', power: 'Storm Dragon', skin: '#e8b040', eye: '#fff060', affinity: ['lightning', 'wind'], unlock: 1 },
  crimson: { tier: 2, name: 'Crimson', power: 'Inferno Dragon', skin: '#c8302a', eye: '#ffb040', affinity: ['fire', 'earth'], unlock: 1 },
  azure: { tier: 2, name: 'Azure', power: 'Frost Dragon', skin: '#3a80d8', eye: '#a0f0ff', affinity: ['ice', 'wind'], unlock: 1 },
  gold: { tier: 3, name: 'Royal Gold', power: 'Gravity Dragon', skin: '#e8c040', eye: '#ffffff', affinity: ['gravity', 'holy'], unlock: 45 },
  violet: { tier: 3, name: 'Violet', power: 'Space-Time Dragon', skin: '#7a40c8', eye: '#ff70ff', affinity: ['spatial', 'time'], unlock: 45 },
  obsidian: { tier: 4, name: 'Obsidian Black', power: 'Void Dragon — nullifies 25% of magic damage', skin: '#1a1420', eye: '#c040ff', affinity: ['void', 'shadow'], unlock: 80 },
};
export const EVOLUTION = [
  { level: 20, name: 'Awakened', mul: 0.06 },
  { level: 45, name: 'Ascended', mul: 0.14 },
  { level: 80, name: 'Transcendent', mul: 0.25 },
];
// visual changes per race at evolution stages 1..3
const EVOLVE_LOOK = {
  human: [{}, { halo: true }, { wings: 'angel', trimColor: '#ffd36a' }],
  highelf: [{}, { halo: true }, { wings: 'fairy' }],
  darkelf: [{}, { horns: 'unicorn' }, { wings: 'fallen' }],
  demonkin: [{}, { wings: 'demon' }, { horns: 'oni', scale: 1.08 }],
  dragonborn: [{}, { wings: 'dragon' }, { scale: 1.1 }],
  beastkin: [{}, { bulk: 1.12 }, { scale: 1.08, horns: 'ram' }],
  dwarf: [{}, { trimColor: '#ffd36a' }, { halo: true }],
  fallenangel: [{}, { horns: 'demon' }, { wings: 'demon', halo: true }],
  vampire: [{}, { wings: 'demon' }, { cape: 'tattered', scale: 1.06 }],
  celestial: [{}, { scale: 1.04 }, { wings: 'angel', scale: 1.1 }],
  lich: [{}, { cape: 'tattered' }, { horns: 'demon', scale: 1.08 }],
  dragon: [{}, { scale: 1.08 }, { scale: 1.16 }],
};

const avg = (a, b) => (a + b) / 2;
export function hybridDef(r1, r2) {
  const A = RACES[r1], B = RACES[r2];
  if (!A || !B || r1 === r2) return null;
  return {
    name: `Half-${A.short || A.name.split(' ')[0]} / ${B.short || B.name.split(' ')[0]}`,
    ears: A.ears, tail: A.tail || B.tail, glowEyes: A.glowEyes || B.glowEyes, beard: A.beard || B.beard,
    scale: avg(A.scale || 1, B.scale || 1), bulk: avg(A.bulk || 1, B.bulk || 1), skins: A.skins, defaults: A.defaults,
    stats: Object.fromEntries(['hp', 'mp', 'atk', 'spd', 'xp'].map((k) => [k, avg(A.stats[k] || 0, B.stats[k] || 0) + (k === 'xp' ? 0.05 : 0)])),
    affinity: [...new Set([...(A.affinity || []), ...(B.affinity || [])])].slice(0, 3),
  };
}

export class RaceSystem {
  constructor(game) {
    this.game = game;
    this.day = 0; this._lastT = game.sky.time;
    this.frenzy = false; this.sunburn = false;
    const pl = game.player;
    // player rig: evolution + half-breed visuals
    const rebuild = pl.rebuild.bind(pl);
    pl.rebuild = () => { BUILD_HOOK.fn = (a) => this.decorate(a); try { rebuild(); } finally { BUILD_HOOK.fn = null; } };
    pl.rebuild();
    this.patchCreator();
    this.lastStage = this.stage();
    // race getter: half-breeds and dragon tiers change affinities used by skills
    const proto = Object.getPrototypeOf(pl);
    const desc = Object.getOwnPropertyDescriptor(proto, 'race');
    Object.defineProperty(pl, 'race', { get: () => this.effectiveRace(desc.get.call(pl)) });
  }
  get profile() { return this.game.state.profile; }
  stage() { const L = this.game.player.level; return EVOLUTION.filter((e) => L >= e.level).length; }
  effectiveRace(base) {
    const p = this.profile;
    let R = base;
    if (p.race2) { const h = hybridDef(p.race, p.race2); if (h) R = h; }
    if (p.race === 'dragon') { const T = DRAGON_TIERS[p.dragonTier] || DRAGON_TIERS.amber; R = { ...R, affinity: T.affinity }; }
    return R;
  }
  decorate(a) {
    const p = this.profile;
    if (p.race2) { const h = hybridDef(p.race, p.race2); if (h) a._raceDef = h; }
    if (p.race === 'dragon') { const T = DRAGON_TIERS[p.dragonTier] || DRAGON_TIERS.amber; a.eyeColor = T.eye; if (!a.aura) a.aura = T.affinity[0]; if (p.dragonTier === 'obsidian') a.trimColor = '#c040ff'; }
    const st = this.stage();
    const look = EVOLVE_LOOK[p.race] || EVOLVE_LOOK.human;
    for (let i = 1; i < st; i++) { const L = look[i] || {}; for (const [k, v] of Object.entries(L)) a[k] = (k === 'scale' || k === 'bulk') ? (a[k] || 1) * v : v; }
    if (st >= 1 && !a.aura) a.aura = (this.effectiveRace(RACES[p.race] || RACES.human).affinity || ['holy'])[0];
  }
  applyStats(pl) {
    const p = this.profile;
    // half-breed stats already flow through pl.race (effectiveRace) inside recalc()
    const st = this.stage(), m = st ? EVOLUTION[st - 1].mul : 0;
    const dt = p.race === 'dragon' ? ((DRAGON_TIERS[p.dragonTier] || DRAGON_TIERS.amber).tier - 1) * 0.05 : 0;
    pl.maxHp = Math.round(pl.maxHp * (1 + m + dt)); pl.atk *= 1 + m + dt; pl.maxMp = Math.round(pl.maxMp * (1 + m));
    if (this.frenzy) { pl.speed *= 1.15; }
    pl.hp = Math.min(pl.hp, pl.maxHp); pl.mp = Math.min(pl.mp, pl.maxMp);
  }
  isFullMoon() { return this.game.sky.isNight() && this.day % 3 === 0; }
  inSunlight() { const g = this.game; return !g.sky.isNight() && !g.dungeon.active && g.sky.sunDir.y > 0.15; }
  outgoingMul(target, o) {
    const p = this.profile, g = this.game;
    let m = 1;
    if (this.frenzy) m *= 1.3;
    if (p.race === 'vampire' || p.race2 === 'vampire') {
      if (g.sky.isNight()) m *= 1.2;
      else if (this.inSunlight()) m *= (g.expansion?.d.weather === 'solarflare' ? 0.75 : 0.85);
    }
    return m;
  }
  incomingMul(o) {
    const p = this.profile, g = this.game;
    let m = 1;
    if ((p.race === 'vampire' || p.race2 === 'vampire') && this.inSunlight()) m *= 1.1;
    if ((p.race === 'lich' || p.race2 === 'lich') && o.element === 'holy') m *= 1.25;
    if (p.race === 'dragon' && p.dragonTier === 'obsidian' && !o.melee) m *= 0.75;
    return m;
  }
  update(dt) {
    const g = this.game, p = this.profile, pl = g.player;
    if (g.sky.time < this._lastT - 0.5) this.day++;
    this._lastT = g.sky.time;
    const beast = p.race === 'beastkin' || p.race2 === 'beastkin';
    const fr = beast && this.isFullMoon();
    if (fr !== this.frenzy) {
      this.frenzy = fr; pl.recalc(false);
      bus.emit('toast', { text: fr ? '🌕 FULL MOON FRENZY! Your beast blood boils: +30% damage, +15% speed.' : '🌘 The full moon sets. Your frenzy fades.', cls: fr ? 'levelup' : '', color: '#ffb040' });
    }
    if (fr && Math.random() < dt * 3) g.particles.burst({ pos: pl.pos.clone().setY(pl.pos.y + 1.2), count: 2, color: 0xff4020, color2: 0xffb040, speed: 2, up: 2, life: 0.6, size: 0.4 });
    // vampire blood regeneration at night
    if ((p.race === 'vampire' || p.race2 === 'vampire') && g.sky.isNight() && pl.alive) pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * 0.006 * dt);
    const sb = (p.race === 'vampire' || p.race2 === 'vampire') && this.inSunlight();
    if (sb !== this.sunburn) { this.sunburn = sb; if (sb) bus.emit('toast', { text: '☀ The sun sears your vampire skin: −15% damage, +10% damage taken. Seek shade or wait for night.', color: '#ff9060' }); }
    // racial evolution
    const st = this.stage();
    if (st > this.lastStage) {
      this.lastStage = st;
      const E = EVOLUTION[st - 1];
      pl.rebuild(); pl.recalc(false);
      g.fx.pillar(pl.pos, 0xffd36a, 3, 50, 1.5); g.audio?.play('levelup');
      g.expansion?.banner(`✦ RACIAL EVOLUTION: ${E.name.toUpperCase()}`, `${(RACES[p.race] || RACES.human).name} · +${Math.round(E.mul * 100)}% HP / ATK`, '#ffd36a');
      if (p.race === 'dragon') for (const [k, T] of Object.entries(DRAGON_TIERS)) if (T.unlock === pl.level || (T.unlock > 1 && T.unlock <= pl.level && T.unlock > (EVOLUTION[st - 2]?.level || 0))) bus.emit('toast', { text: `🐉 Dragon Tier unlocked: ${T.name} (${T.power}). Change it in the Character menu (C).`, cls: 'levelup' });
    }
  }

  // Creator: Half-Breed and Dragon Tier sections, injected into the existing 3D Character Creator.
  patchCreator() {
    const cr = this.game.ui.creator, g = this.game, render = cr.render.bind(cr);
    cr.render = () => {
      render();
      const p = cr.p, body = cr.root.querySelector('.creator-body');
      const raceSec = [...body.querySelectorAll('.creator-section')][1];
      if (!raceSec) return;
      const story = !g.state.creative, L = g.player.level;
      const others = Object.entries(RACES).filter(([k]) => k !== p.race && k !== 'dragon');
      let html = `<div class="creator-section"><label>Half-Breed (mix a second race)</label><div class="opt-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="opt ${!p.race2 ? 'on' : ''}" data-race2="">Pure-blood</div>${others.map(([k, R]) => `<div class="opt ${p.race2 === k ? 'on' : ''}" data-race2="${k}">${R.name}</div>`).join('')}</div>
        <div class="muted" style="font-size:11px;margin-top:3px">Half-breeds average both races' stats, combine affinities (max 3) and gain +5% XP.</div></div>`;
      if (p.race === 'dragon') {
        html += `<div class="creator-section"><label>Dragon Tier</label><div class="opt-grid" style="grid-template-columns:repeat(2,1fr)">${Object.entries(DRAGON_TIERS).map(([k, T]) => {
          const locked = story && L < T.unlock;
          return `<div class="opt ${(p.dragonTier || 'amber') === k ? 'on' : ''} ${locked ? 'dim' : ''}" data-dtier="${k}" ${locked ? 'data-locked="1"' : ''}><span style="color:${T.skin}">●</span> T${T.tier} ${T.name}<small>${locked ? `🔒 Evolves at Lv ${T.unlock}` : T.power}</small></div>`;
        }).join('')}</div></div>`;
      }
      raceSec.insertAdjacentHTML('afterend', html);
      body.querySelectorAll('[data-race2]').forEach((o) => o.addEventListener('click', () => { p.race2 = o.dataset.race2 || null; cr.set('race2', p.race2, true); }));
      body.querySelectorAll('[data-dtier]').forEach((o) => o.addEventListener('click', () => {
        if (o.dataset.locked) { bus.emit('toast', { text: '🔒 This Dragon Tier unlocks through Racial Evolution.' }); return; }
        const T = DRAGON_TIERS[o.dataset.dtier]; p.dragonTier = o.dataset.dtier; p.skinColor = T.skin; cr.set('dragonTier', p.dragonTier, true);
      }));
    };
    const setRace = cr.setRace.bind(cr);
    cr.setRace = (r) => { if (cr.p.race2 === r) cr.p.race2 = null; if (r === 'dragon' && !cr.p.dragonTier) cr.p.dragonTier = 'amber'; setRace(r); };
  }
}
