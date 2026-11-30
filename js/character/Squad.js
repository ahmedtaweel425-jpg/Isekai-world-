import { COMPANIONS } from './Companions.js';
import { CLASSES } from './CharacterData.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { mulberry32 } from '../core/utils.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// 3-member Companion Squad: besides the legendary companions, any town resident you've befriended
// (50+ friendship) can be recruited as a squad hero with a real class kit. When the player's
// Awakening (ultimate) gauge is full and you unleash it, the whole squad joins in a Combo Ultimate.
// ================================================================================================
const ROLE_CLASS = { 'Master Blacksmith': 'paladin', Alchemist: 'artificer', 'Scroll Merchant': 'mage', Tailor: 'assassin', Innkeeper: 'swordsman', 'Stablemaster & Sky Captain': 'archer', Artisan: 'artificer', 'Lesser Noble': 'mage', 'Royal Steward': 'cleric', 'Keep Castellan': 'paladin', Auctioneer: 'necromancer', 'Court Magus': 'mage', 'Guild Master': 'swordsman' };
const CLASS_ROLE = { swordsman: 'bruiser', paladin: 'tank', mage: 'mage', assassin: 'rogue', archer: 'rogue', cleric: 'healer', necromancer: 'mage', artificer: 'support', ronin: 'bruiser', dragoon: 'bruiser' };
const ARMOR = { swordsman: 'knight', paladin: 'knight', mage: 'robe', assassin: 'ninja', archer: 'leather', cleric: 'holy', necromancer: 'darklord', artificer: 'leather' };
const CORE = ['swordsman', 'paladin', 'mage', 'assassin', 'archer', 'cleric', 'necromancer', 'artificer'];

export class Squad {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    this.party = game.party;
    this.party.d.heroes = this.party.d.heroes || [];
    const R = exp.residents, prev = R.extraOptions?.bind(R);
    R.extraOptions = (rec, who) => { const out = prev ? prev(rec, who) : []; const o = this.inviteOption(rec); if (o) out.push(o); return out; };
    const pl = game.player, castUlt = pl.castUltimate.bind(pl);
    pl.castUltimate = () => { const full = pl.ult >= 100 || pl.godMode; castUlt(); if (full && pl.ult < 100) this.combo(); };
    this.readyShown = false;
  }
  keyFor(rec) { return 'hero_' + rec.id.replace(/[^a-z0-9]/gi, '').slice(-14); }
  inviteOption(rec) {
    if (rec.service === 'royal' || rec.service === 'guild') return null;
    const key = this.keyFor(rec), P = this.party;
    if (P.isRecruited(key)) return { label: `⚔ ${rec.owner} is in your squad roster`, disabled: true, fn: () => {} };
    const f = this.exp.residents.d.friend[rec.id] || 0, ok = f >= 50 || this.game.state.creative;
    return { label: ok ? `⚔ Invite ${rec.owner.split(' ')[0]} to your squad` : `⚔ Invite to squad (needs 50 friendship · ${f})`, cls: ok ? 'primary' : '', disabled: !ok, fn: () => { this.recruit(rec); this.game.ui.closeAll(); } };
  }
  recruit(rec) {
    const key = this.keyFor(rec), P = this.party, rng = mulberry32([...rec.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 3));
    const cls = rec.noble ? 'swordsman' : ROLE_CLASS[rec.role] || CORE[Math.floor(rng() * CORE.length)], C = CLASSES[cls];
    const hair = ['#1a1a2a', '#5a3a2a', '#a8642a', '#f0e6b8', '#c8c8d8', '#d8304a', '#3080ff'][Math.floor(rng() * 7)];
    const data = {
      key, name: rec.owner, title: `${C.name} of ${rec.town}`, cls: C.name, role: CLASS_ROLE[cls] || 'bruiser', element: C.element, x: rec.x, z: rec.z, hero: true,
      app: { race: ['human', 'highelf', 'dwarf', 'beastkin', 'darkelf'][Math.floor(rng() * 5)], hairStyle: ['short', 'ponytail', 'long', 'spiky', 'bob', 'braid'][Math.floor(rng() * 6)], hairColor: hair, armor: ARMOR[cls] || 'casual', armorColor: ['#3c4a8a', '#8a1c3c', '#3a6a4a', '#5a3a8a', '#2a2a34'][Math.floor(rng() * 5)], trimColor: '#e8c060', cape: rng() < 0.5 ? 'short' : 'none', capeColor: '#8a1c3c', weapon: C.weapon, eyeColor: '#38c8ff' },
      req: {}, skills: C.skills.slice(0, 3), ult: C.ultimate,
      story: `${rec.owner}, ${rec.role.toLowerCase()} of ${rec.town}, put down their old life to fight at your side as a ${C.name}.`,
    };
    COMPANIONS[key] = data; P.d.heroes.push(data);
    P.d.recruited[key] = { bond: 0, bondXp: 0 };
    if (P.d.active.length < 3) P.setActive(key, true);
    this.game.expansion?.banner(`🤝 ${rec.owner.toUpperCase()} JOINS THE SQUAD`, `${C.name.toUpperCase()} · MANAGE YOUR 3-MEMBER PARTY IN 👥 PARTY (P)`, '#7affc8');
    this.game.audio?.play('levelup'); this.game.state.save();
  }
  members() { return [...this.party.ents.values()].filter((c) => c.alive && !c.isDown && c.pos.distanceToSquared(this.game.player.pos) < 60 * 60); }
  combo() {
    const g = this.game, pl = g.player, M = this.members().slice(0, 3); if (!M.length) return;
    g.fx.slowMo(0.4, 1.4); g.rig.addShake(0.4);
    g.expansion?.banner('✨ COMBO ULTIMATE ✨', [pl.name, ...M.map((c) => c.C.name.split(' ')[0])].join(' × ').toUpperCase(), '#ff90ff');
    M.forEach((c, i) => setTimeout(() => {
      if (!c.alive || c.isDown) return;
      const u = SKILL_MAP.get(c.C.ult); if (!u) return;
      const t = pl.lockTarget?.alive ? pl.lockTarget : g.world.nearestHostile(c.pos, 'player', 40, null, -1);
      if (t) c.facing = Math.atan2(t.pos.x - c.pos.x, t.pos.z - c.pos.z);
      g.caster.cast(u, c, { power: 0.9 }); c.ultCharge = 0;
      g.fx.pillar(c.pos, 0xff90ff, 1.4, 25, 0.8);
      bus.emit('toast', { text: `✨ ${c.C.name}: 「${u.name}」!` });
    }, 350 + i * 300));
  }
  update() {
    const pl = this.game.player, full = pl.ult >= 100;
    if (full && !this.readyShown && this.members().length) { this.readyShown = true; bus.emit('toast', { text: '✨ Awakening gauge full — your squad is ready for a COMBO ULTIMATE!', color: '#ff90ff' }); }
    if (!full) this.readyShown = false;
  }
}
