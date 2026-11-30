import * as THREE from 'three';
import { NPC } from './Allies.js';
import { Window } from '../ui/Window.js';
import { bus } from '../core/EventBus.js';
import { REGIONS } from './Regions.js';
import { CLASSES } from '../character/CharacterData.js';

// ================================================================================================
// World Factions — Mage Tower, Holy Church, Underworld Shadow Syndicate — with reputation ranks,
// perks, bounty boards, and tavern rumours that react to who you are and what you've done.
// The Church and the Syndicate are sworn enemies: helping one costs standing with the other.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const FACTIONS = {
  tower: { icon: '🔮', name: 'Mage Tower', leader: 'Archmagus Velandra', color: '#9a7aff', rival: null, look: { armor: 'robe', armorColor: '#3a2a8a', trimColor: '#c0a0ff', weapon: 'staff', hairStyle: 'long', hairColor: '#e8e8ff' },
    perks: ['30: −10% mana cost on all skills', '60: +10% spell power', '90: Arcane Library — a free random skill each rank-up'], serve: { label: '📚 Donate tomes (200 gold)', gold: 200, rep: 8 } },
  church: { icon: '✝', name: 'Holy Church', leader: 'Saint Ophelia', color: '#ffe08a', rival: 'syndicate', look: { armor: 'holy', armorColor: '#f0ece0', trimColor: '#ffd36a', weapon: 'staff', halo: true, cape: 'long', capeColor: '#e8e4f0' },
    perks: ['30: +10% max HP', '60: health regenerates twice as fast', '90: Divine Aegis — 15% less damage from undead & demons'], serve: { label: '🙏 Offer a tithe (200 gold)', gold: 200, rep: 8 } },
  syndicate: { icon: '🗝', name: 'Shadow Syndicate', leader: 'The Whisper', color: '#ff6a8a', rival: 'church', look: { armor: 'ninja', armorColor: '#1a1a24', trimColor: '#ff3060', weapon: 'daggers', cape: 'tattered', capeColor: '#2a1020' },
    perks: ['30: Black-market access', '60: +12% critical chance', '90: Fence — sell loot for 50% more'], serve: { label: '📦 Run a smuggling job (+150 gold)', gold: -150, rep: 8 } },
};
const RANKS = [[-100, 'Enemy'], [-30, 'Distrusted'], [0, 'Stranger'], [30, 'Associate'], [60, 'Ally'], [90, 'Champion']];
const rankOf = (v) => RANKS.filter(([t]) => v >= t).at(-1)[1];
const TARGETS = ['wolf', 'orc', 'golem', 'darkmage', 'skeleton', 'griffin', 'wyvern', 'imp'];
const BOUNTY_NAMES = { tower: ['Rogue Spellbreaker', 'Mana-Thief', 'Runaway Golem'], church: ['Grave Defiler', 'Plague Cultist', 'Night Ghoul'], syndicate: ['Turncoat Courier', 'Rival Fence', 'Debt-Dodging Knight'] };

export class Factions {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.fac = exp.d.fac || { rep: { tower: 0, church: 0, syndicate: 0 }, bounty: null };
    this.d = exp.d.fac;
    this.npcs = {};
    this.ui = new FactionUI(game, this); game.ui.windows.push(this.ui);
    this.placeHQs();
    bus.on('kill', (e) => { const B = this.d.bounty; if (B && this.bountyEnt === e) { this.rep(B.f, 15); this.game.player.addGold(B.gold); bus.emit('toast', { text: `🎯 Bounty "${B.name}" claimed: +${B.gold} gold, +15 ${FACTIONS[B.f].name} standing.`, cls: 'levelup' }); this.d.bounty = null; this.bountyEnt = null; } });
    this.hookRumours();
    this.t = 0;
  }
  placeHQs() {
    const g = this.game, B = g.builder;
    const tower = B.placed.find((p) => p.type === 'tower'), statue = B.placed.find((p) => p.type === 'goddessStatue'), inn = B.placed.find((p) => p.type === 'inn' && Math.hypot(p.x, p.z) < 140);
    this.hq = { tower: tower ? V3(tower.x + 4, 0, tower.z + 5) : V3(36, 0, -44), church: statue ? V3(statue.x + 4, 0, statue.z + 4) : V3(-20, 0, -14), syndicate: inn ? V3(inn.x + Math.sin(inn.yaw) * 8 + 3, 0, inn.z + Math.cos(inn.yaw) * 8) : V3(-30, 0, 40) };
  }
  rep(f, v) {
    const r = this.d.rep, before = rankOf(r[f]);
    r[f] = Math.max(-100, Math.min(100, r[f] + v));
    const riv = FACTIONS[f].rival; if (riv && v > 0) r[riv] = Math.max(-100, r[riv] - Math.ceil(v / 2));
    const after = rankOf(r[f]);
    if (after !== before && v > 0) { bus.emit('toast', { text: `${FACTIONS[f].icon} ${FACTIONS[f].name}: you are now a ${after}!`, cls: 'levelup' }); if (f === 'tower' && r[f] >= 90) this.game.player.learnRandomSkill(1); }
    this.game.player.recalc(false);
  }
  applyStats(pl) {
    const r = this.d.rep;
    if (r.tower >= 30) pl.passive.manaCost = (pl.passive.manaCost || 0) - 0.1;
    if (r.church >= 30) pl.maxHp = Math.round(pl.maxHp * 1.1);
    if (r.church >= 60) pl.passive.hpRegen = (pl.passive.hpRegen || 0) + 0.004;
    if (r.syndicate >= 60) pl.passive.crit = (pl.passive.crit || 0) + 0.12;
  }
  spellMul() { return this.d.rep.tower >= 60 ? 1.1 : 1; }
  incomingMul(src) { return this.d.rep.church >= 90 && src && /skeleton|lich|imp|demon|ghoul/i.test(src.type || '') ? 0.85 : 1; }
  // ---------------------------------------------------------------------------------------------
  postBounty(f) {
    const g = this.game, pl = g.player;
    if (this.d.bounty) { bus.emit('toast', { text: 'Finish your current bounty first.' }); return; }
    const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 120;
    let x = pl.pos.x + Math.cos(a) * r, z = pl.pos.z + Math.sin(a) * r;
    for (let i = 0; i < 20 && g.terrain.getHeight(x, z) < 2; i++) { x -= Math.cos(a) * 10; z -= Math.sin(a) * 10; }
    const name = BOUNTY_NAMES[f][Math.floor(Math.random() * 3)], gold = 250 + pl.level * 40;
    this.d.bounty = { f, name, gold, x: Math.round(x), z: Math.round(z), type: TARGETS[Math.floor(Math.random() * TARGETS.length)] };
    bus.emit('toast', { text: `🎯 Bounty accepted: hunt the ${name} (★ on your minimap).` });
    g.ui.closeAll();
  }
  target() { const B = this.d.bounty; return B ? { x: B.x, z: B.z } : null; }
  // ---------------------------------------------------------------------------------------------
  hookRumours() {
    const R = this.exp.residents, prev = R.extraOptions?.bind(R);
    R.extraOptions = (rec, who) => {
      const out = prev ? prev(rec, who) : [];
      if (rec.service === 'inn') out.push({ label: '👂 Listen for rumours', fn: () => this.game.ui.dialog.show(who, this.rumours().map((r) => `• ${r}`).join('<br><br>'), []) });
      return out;
    };
  }
  rumours() {
    const g = this.game, pl = g.player, C = this.exp.classes, K = g.kingdom, Ro = this.exp.royal?.d, r = this.d.rep, out = [];
    const cname = C ? C.title() : CLASSES[pl.profile.classId]?.name;
    out.push(pl.level < 10 ? `"Another summoned hero? This one's just a ${cname}. Give it a week."` : pl.level < 40 ? `"That ${cname} — ${pl.name}, was it? Cut through a pack of monsters single-handed, they say."` : `"${pl.name} the ${cname}… bards in three kingdoms are already singing about them."`);
    out.push(g.guild.registered ? `"The Guild's listed ${pl.name} as ${g.guild.rankName}-Rank now.${g.guild.rank >= 4 ? ' A-Rank adventurers can buy their own castles, you know.' : ''}"` : '"Funny thing — the hero never even signed up at the Guild."');
    if (K.founded) out.push(`"${K.d.name} grows by the day. ${Ro?.style === 'military' ? 'They say its legions drill from dawn to dusk.' : Ro?.style === 'magitech' ? 'Mana engines and trade caravans everywhere — the place smells of money.' : Ro?.style === 'shadow' ? 'Odd — nobody\'s ever seen the real ruler.' : 'Nobody knows what kind of ruler they\'ll be yet.'}"`);
    if (Ro?.vassals && Object.keys(Ro.vassals).length) out.push(`"${Object.keys(Ro.vassals).map((k) => REGIONS[k].short).join(' and ')} pay tribute now. The world map is being redrawn."`);
    if (Ro?.spouse) out.push('"Did you hear about the royal wedding? Half the realm was drunk for a week."');
    if (r.syndicate >= 30) out.push('"Keep your voice down… the Syndicate says you\'re one of theirs."'); else if (r.church >= 30) out.push('"The Church speaks well of you. The Saint herself prayed for your health."');
    if (r.tower >= 30) out.push('"The Mage Tower lets you in their library? Lucky. I\'ve been on the waiting list for nine years."');
    const city = this.exp.cityLife?.d?.rep; if (city) { const foe = Object.entries(city).find(([, v]) => v <= -15); if (foe) out.push(`"Watch the alleys at night. House ${foe[0][0].toUpperCase() + foe[0].slice(1)} has put a price on someone's head."`); }
    out.push(['"A Red Gate opened near the river last week. Took three adventurer parties to close it."', '"They say the Dragon Lord above the clouds is older than the gods."', '"The Abyss Rift in Netheris goes down seven layers. Nobody\'s come back from the seventh."'][Math.floor(Math.random() * 3)]);
    return out.sort(() => Math.random() - 0.5).slice(0, 3);
  }
  // ---------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, p = g.player.pos;
    this.t -= dt; if (this.t > 0) return; this.t = 0.5;
    for (const [f, pos] of Object.entries(this.hq)) {
      const near = Math.hypot(pos.x - p.x, pos.z - p.z) < 70;
      if (near && !this.npcs[f]) {
        const F = FACTIONS[f], n = new NPC(g.world, V3(pos.x, g.terrain.getHeight(pos.x, pos.z), pos.z), 'villager', { static: true, app: F.look });
        n.name = `${F.leader} (${F.name})`; n.custom = () => this.ui.openFor(f);
        const it = g.world.interactables.find((x) => x.npc === n); if (it) it.label = `${F.icon} ${F.name}: speak to ${F.leader}`;
        g.world.add(n); this.npcs[f] = n;
      } else if (!near && this.npcs[f]) { this.npcs[f].removeMe = true; g.world.interactables = g.world.interactables.filter((x) => x.npc !== this.npcs[f]); this.npcs[f] = null; }
    }
    const B = this.d.bounty;
    if (B && !this.bountyEnt && Math.hypot(B.x - p.x, B.z - p.z) < 70) {
      const e = g.spawner.spawnEnemy(B.type, V3(B.x, g.terrain.getHeight(B.x, B.z), B.z), g.player.level + 3);
      if (e) { e.name = `🎯 ${B.name}`; e.maxHp *= 3; e.hp = e.maxHp; e.atk *= 1.5; e.elite = true; this.bountyEnt = e; bus.emit('toast', { text: `🎯 You found the ${B.name}!` }); }
    }
  }
}

export class FactionUI extends Window {
  constructor(game, F) { super(game, '🏛 World Factions', [['tower', '🔮 Mage Tower'], ['church', '✝ Holy Church'], ['syndicate', '🗝 Shadow Syndicate']]); this.F = F; }
  openFor(f) { this.game.ui.openWin(this, f); }
  renderBody(B) {
    const g = this.game, F = this.F, k = this.tab, D = FACTIONS[k], rep = F.d.rep[k], hq = F.hq[k];
    const near = hq && Math.hypot(hq.x - g.player.pos.x, hq.z - g.player.pos.z) < 12;
    this.extra.innerHTML = Object.entries(FACTIONS).map(([f, X]) => `<span style="color:${X.color}">${X.icon} ${rankOf(F.d.rep[f])} (${F.d.rep[f]})</span>`).join(' · ');
    const B0 = F.d.bounty;
    B.innerHTML = `<div class="two"><div class="card"><div class="t" style="color:${D.color}">${D.icon} ${D.name}</div><div class="s">Leader: ${D.leader}${D.rival ? ` · Sworn rival: ${FACTIONS[D.rival].name}` : ''}</div>
        <div class="s">Your standing: <b>${rankOf(rep)}</b> (${rep})</div><div class="mini-bar"><i style="width:${(rep + 100) / 2}%"></i></div>
        <div class="s">${D.perks.map((p) => { const t = +p.split(':')[0]; return `<div style="${rep >= t ? 'color:#7affc8' : 'opacity:.6'}">${rep >= t ? '✔' : '🔒'} ${p.split(': ')[1]} <span class="muted">(${t}+)</span></div>`; }).join('')}</div></div>
      <div class="card"><div class="t">Serve the ${D.name}</div>
        ${near ? `<button class="btn small" data-serve>${D.serve.label}</button>` : `<div class="s muted">Visit their headquarters in Aurelia to serve them in person (marked by ${D.leader}).</div>`}
        <div class="t" style="margin-top:8px">🎯 Bounty board</div>${B0 ? `<div class="s">Active: <b>${B0.name}</b> for the ${FACTIONS[B0.f].name} — ${B0.gold} gold (★ on minimap)</div>` : `<button class="btn small primary" data-bounty>Take a bounty</button>`}
        ${k === 'syndicate' && rep >= 30 ? '<button class="btn small pink" data-bm>🕶 Black market</button>' : ''}</div></div>`;
    this.on('[data-serve]', 'click', () => { const S = D.serve; if (S.gold > 0 && g.state.progress.gold < S.gold) { bus.emit('toast', { text: 'Not enough gold.' }); return; } g.state.progress.gold -= S.gold; F.rep(k, S.rep); this.render(); });
    this.on('[data-bounty]', 'click', () => F.postBounty(k));
    this.on('[data-bm]', 'click', () => g.ui.openInventory('shop', { shop: 'netheris' }));
  }
}
