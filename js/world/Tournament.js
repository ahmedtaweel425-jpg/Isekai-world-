import { xpUnit } from '../progression/XpCurve.js';
import * as THREE from 'three';
import { ENEMY_TYPES } from './Enemy.js';
import { Ally } from './Allies.js';
import { bus } from '../core/EventBus.js';
import { pick } from '../core/utils.js';

// Champions from every kingdom, registered as enemy types so they use the full combat AI.
const A = (o) => o;
export const CHAMPIONS = [
  { key: 'ch_squire', name: 'Squire Tobin', kingdom: 'Aurelia', lvl: 3, el: 'holy', app: A({ race: 'human', armor: 'leather', armorColor: '#6a5a3a', weapon: 'sword', hairStyle: 'short', hairColor: '#a8642a' }), skills: ['holy:arc:homing'] },
  { key: 'ch_ranger', name: 'Fae Sylwen', kingdom: 'Sylvanor', lvl: 6, el: 'nature', ranged: 'nature', app: A({ race: 'highelf', armor: 'leather', armorColor: '#2a6a3a', weapon: 'staff', hairStyle: 'long', hairColor: '#f0e6b8', cape: 'short', capeColor: '#3a8a4a' }), skills: ['nature:barrage:homing', 'wind:blink:homing'] },
  { key: 'ch_berserker', name: 'Brokk Ironhide', kingdom: 'Valkorath', lvl: 9, el: 'earth', app: A({ race: 'dwarf', armor: 'samurai', armorColor: '#5a3a2a', weapon: 'greatsword', hairStyle: 'wild', hairColor: '#e05020' }), skills: ['earth:nova:shatter', 'earth:arc:colossal'] },
  { key: 'ch_shadow', name: 'Kage of the Veil', kingdom: 'Netheris', lvl: 12, el: 'shadow', app: A({ race: 'demonkin', armor: 'ninja', armorColor: '#1a1a2a', weapon: 'daggers', horns: 'oni', hairStyle: 'ponytail', hairColor: '#1a1a1a' }), skills: ['shadow:blink:multicast', 'shadow:barrage:homing'] },
  { key: 'ch_paladin', name: 'Dame Celestine', kingdom: 'Aurelia', lvl: 15, el: 'holy', app: A({ race: 'human', armor: 'holy', armorColor: '#e8e4f0', trimColor: '#ffd36a', weapon: 'greatsword', cape: 'long', capeColor: '#2a4ab0', hairStyle: 'hime', hairColor: '#ffe0a0' }), skills: ['holy:meteor:homing', 'holy:arc:colossal', 'holy:barrier:lifesteal'] },
  { key: 'ch_archmage', name: 'Archmage Velithar', kingdom: 'Sylvanor', lvl: 18, el: 'ice', ranged: 'ice', app: A({ race: 'highelf', armor: 'robe', armorColor: '#2a3a6a', trimColor: '#a0f0ff', weapon: 'staff', halo: true, hairStyle: 'long', hairColor: '#ffffff' }), skills: ['ice:beam:timeslow', 'ice:domain:timeslow', 'lightning:chain:multicast'] },
  { key: 'ch_dragoon', name: 'Ryuga the Wyrmlord', kingdom: 'Valkorath', lvl: 22, el: 'fire', app: A({ race: 'dragonborn', armor: 'darklord', armorColor: '#5a1a1a', trimColor: '#ff8030', weapon: 'spear', horns: 'dragon', wings: 'dragon', hairStyle: 'spiky', hairColor: '#d8302a' }), skills: ['fire:blink:colossal', 'fire:meteor:multicast', 'plasma:beam:piercing'] },
  { key: 'ch_reaper', name: 'Lilith, Blade of the Demon Lord', kingdom: 'Netheris', lvl: 26, el: 'void', app: A({ race: 'demonkin', armor: 'darklord', armorColor: '#100810', trimColor: '#ff2040', weapon: 'scythe', horns: 'demon', wings: 'demon', aura: 'void', hairStyle: 'long', hairColor: '#f0f0ff', eyeColor: '#ff2040' }), skills: ['void:arc:colossal', 'void:singularity:shatter', 'u_eclipse'] },
];
export const TEAMS = [
  { id: 't_aurelia', name: 'Aurelian Royal Guard', members: ['ch_squire', 'ch_paladin', 'ch_squire'], lvl: 8 },
  { id: 't_sylvanor', name: 'Sylvan Moonblades', members: ['ch_ranger', 'ch_archmage', 'ch_ranger'], lvl: 14 },
  { id: 't_valkorath', name: 'Valkorath Forge-Kings', members: ['ch_berserker', 'ch_dragoon', 'ch_berserker'], lvl: 20 },
  { id: 't_netheris', name: 'Netheris Abyssal Court', members: ['ch_shadow', 'ch_reaper', 'ch_shadow'], lvl: 27 },
];
export const TOURNEY_RANKS = ['Unranked', 'Bronze Gladiator', 'Silver Duelist', 'Gold Champion', 'Platinum Hero', 'Diamond Warlord', 'Mythic Sovereign'];
for (const C of CHAMPIONS) {
  ENEMY_TYPES[C.key] = {
    name: C.name, title: `Champion of ${C.kingdom}`, model: 'humanoid', hp: 380 + C.lvl * 30, atk: 14 + C.lvl * 0.9, speed: 6, radius: 0.55, xp: 60 + C.lvl * 10, gold: 0, aggro: 80,
    app: { ...C.app, aura: C.app.aura || C.el, cape: C.app.cape || 'short' }, skills: C.skills, skillCd: 4.5, ranged: C.ranged,
    attack: C.ranged ? { anim: 'cast', dur: 0.9, hit: 0.5, range: 16, arc: 0.6, dmg: 0.8 } : { anim: pick(['slash1', 'slash2']), dur: 0.75, hit: 0.48, range: 2.8, arc: 0.2, dmg: 1 },
  };
}

export class Tournament {
  constructor(game) {
    this.game = game;
    if (!game.state.tourney) game.state.tourney = { duel: 0, team: 0, points: 0, wins: 0, losses: 0 };
    this.d = game.state.tourney;
    this.active = null;
  }
  get rankName() { return TOURNEY_RANKS[Math.min(TOURNEY_RANKS.length - 1, Math.floor(this.d.points / 120))]; }
  get center() { return this.game.builder.colosseum; }
  start(mode, idx) {
    const g = this.game;
    if (this.active || g.arena.active) { bus.emit('toast', { text: 'A match is already in progress.' }); return; }
    const c = this.center;
    g.ui.closeAll();
    g.travel.teleportTo(c.x, c.z + 16);
    const pl = g.player; pl.facing = Math.PI; g.rig.snapBehind(Math.PI);
    if (pl.mounted) pl.toggleMount();
    // stash companions/pets/followers for duels
    this.stash = { party: [...g.party.d.active], pet: g.party.d.activePet, squads: g.kingdom.d.squads.map((s) => s.mode) };
    g.party.d.active = []; g.party.d.activePet = null; g.party.sync();
    for (const s of g.kingdom.d.squads) if (s.mode === 'follow') s.mode = 'patrol';
    g.military.sync();
    for (const e of g.world.entities) if (e.team === 'enemy' && e.pos.distanceTo(pl.pos) < 70 && !e.isBoss) { e.alive = false; e.removeMe = true; }
    const foes = [], partners = [];
    // the match is live from here on: the Colosseum lies inside Aurelia's safe zone, where nothing may spawn
    // unless a match is running (WorldRules.exempt)
    this.active = { mode, idx, foes, partners, t: 0, countdown: 3 };
    const lvlBase = Math.max(pl.level, 1);
    if (mode === 'duel') {
      const C = CHAMPIONS[idx];
      foes.push(this.spawnChamp(C.key, c.x, c.z - 16, Math.max(C.lvl, lvlBase + idx)));
    } else {
      const T = TEAMS[idx];
      T.members.forEach((k, i) => foes.push(this.spawnChamp(k, c.x + (i - 1) * 6, c.z - 16, Math.max(T.lvl, lvlBase + idx * 2))));
      const comp = this.stash.party.slice(0, 2);
      comp.forEach((k) => { g.party.d.active.push(k); });
      g.party.sync();
      let i = 0;
      for (const e of g.party.ents.values()) { e.pos.set(c.x + (i++ ? 6 : -6), pl.pos.y, c.z + 16); partners.push(e); }
      while (partners.length < 2) { const al = new Ally(g.world, new THREE.Vector3(c.x + (partners.length ? 6 : -6), pl.pos.y, c.z + 16), partners.length); g.world.add(al); al.tourney = true; partners.push(al); }
    }
    if (foes.includes(null)) {   // a champion could not enter: call the match off and give the party back
      this.active.foes = foes.filter(Boolean); this.cancel();
      bus.emit('toast', { text: 'The Tournament is postponed. Please try again in a moment.' }); return;
    }
    for (const f of foes) { f.status.set('stun', { t: 3, power: 1, src: null, acc: 0 }); f.home = new THREE.Vector3(c.x, 0, c.z); }
    bus.emit('bossIntro', { name: mode === 'duel' ? `VS ${CHAMPIONS[idx].name}` : `VS ${TEAMS[idx].name}`, title: mode === 'duel' ? `ROYAL TOURNAMENT · RANKED DUEL ${idx + 1}/${CHAMPIONS.length}` : `ROYAL TOURNAMENT · 3v3 TEAM BATTLE ${idx + 1}/${TEAMS.length}`, color: '#ffd36a' });
    g.audio.play('roar');
  }
  spawnChamp(key, x, z, lvl) {
    const e = this.game.spawner.spawnEnemy(key, new THREE.Vector3(x, 0, z), lvl);
    if (!e) return null;
    e.tourney = true; e.facing = 0;
    e.name = `${ENEMY_TYPES[key].name} 〔${ENEMY_TYPES[key].title.replace('Champion of ', '')}〕`;
    return e;
  }
  onPlayerDown() { if (!this.active) return false; this.end(false); return true; }
  // clear the ring and hand back the companions, pet and squads stashed at the start
  cancel() {
    const g = this.game, A = this.active;
    this.active = null;
    for (const f of A.foes) if (f.alive) { f.alive = false; f.removeMe = true; }
    for (const p of A.partners) if (p.tourney) p.removeMe = true;
    g.party.d.active = this.stash.party; g.party.d.activePet = this.stash.pet; g.party.sync();
    g.kingdom.d.squads.forEach((s, i) => { if (this.stash.squads[i]) s.mode = this.stash.squads[i]; });
  }
  end(win) {
    const g = this.game, A = this.active;
    if (!A) return;
    this.cancel();
    const pl = g.player;
    if (!pl.alive) { pl.alive = true; }
    pl.hp = Math.max(pl.hp, pl.maxHp * 0.5);
    if (win) {
      const pts = (A.mode === 'duel' ? 30 : 50) + A.idx * 15;
      const before = this.rankName;
      this.d.points += pts; this.d.wins++;
      if (A.mode === 'duel' && A.idx === this.d.duel) this.d.duel = Math.min(CHAMPIONS.length, this.d.duel + 1);
      if (A.mode === 'team' && A.idx === this.d.team) this.d.team = Math.min(TEAMS.length, this.d.team + 1);
      const gold = 400 + A.idx * 350;
      pl.addGold(gold); pl.addXp(xpUnit(pl.level) * (4 + 2 * A.idx), 'event'); g.guild.addPoints(25 + A.idx * 10);
      if (A.idx >= 3) g.inventory.add(pick(['elixir', 'phoenix', 'dragon_scale']), 1);
      if ((A.mode === 'duel' && this.d.duel === CHAMPIONS.length) || (A.mode === 'team' && this.d.team === TEAMS.length)) pl.learnRandomSkill(1, { isBoss: true });
      bus.emit('bossIntro', { name: 'VICTORY!', title: `+${pts} Tournament Points · +${gold} gold${before !== this.rankName ? ` · NEW RANK: ${this.rankName}` : ''}`, color: '#ffd36a' });
      g.audio.play('levelup');
      g.fx.pillar(pl.pos, 0xffd36a, 3, 50, 1.5);
    } else {
      this.d.losses++;
      bus.emit('bossIntro', { name: 'DEFEAT', title: 'The crowd jeers… train harder and return, challenger!', color: '#ff5060' });
    }
  }
  update(dt) {
    const A = this.active;
    if (!A) return;
    const g = this.game, c = this.center;
    A.t += dt;
    if (A.countdown > 0) {
      const prev = Math.ceil(A.countdown);
      A.countdown -= dt;
      const now = Math.ceil(A.countdown);
      if (now !== prev) bus.emit('toast', { text: now > 0 ? `⚔ ${now}…` : '⚔ FIGHT!', cls: 'levelup' });
    }
    if (Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.z) > 48) { bus.emit('toast', { text: 'You fled the arena — forfeit!' }); this.end(false); return; }
    if (A.foes.every((f) => !f.alive)) this.end(true);
  }
  status() {
    const A = this.active; if (!A) return null;
    return `🏟 ${A.mode === 'duel' ? 'Ranked Duel' : '3v3 Team Battle'} — ${A.foes.filter((f) => f.alive).length} opponent(s) standing${A.countdown > 0 ? ` · starts in ${Math.ceil(A.countdown)}` : ''}`;
  }
}
