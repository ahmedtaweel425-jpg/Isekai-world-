import { ask } from './Ask.js';
import { Window } from './Window.js';
import { CHAMPIONS, TEAMS, TOURNEY_RANKS } from '../world/Tournament.js';
import { BLESSINGS, TIER_NAMES } from '../character/Divine.js';
import { WORLD_BOSSES, MINI_BOSSES } from '../world/Bosses.js';

export class TournamentUI extends Window {
  constructor(game) { super(game, '🏟 Royal Colosseum Tournament', [['duel', '⚔ 1v1 Ranked Ladder'], ['team', '🛡 3v3 Team Battles'], ['gauntlet', '🔥 Gauntlet'], ['records', '🏆 Records & Bosses']]); }
  renderBody(B) {
    const T = this.game.tournament, d = T.d, g = this.game;
    this.extra.innerHTML = `<b style="color:#ffd36a">${T.rankName}</b> <span class="muted">· ${d.points} pts · ${d.wins}W / ${d.losses}L</span>`;
    if (this.tab === 'duel') {
      B.innerHTML = `<div class="s" style="margin-bottom:8px">Defeat each kingdom's champion in a 1v1 duel (companions & pets sit out). Beat the current rung to unlock the next.</div><div class="cards">${CHAMPIONS.map((C, i) => {
        const locked = i > d.duel && !g.state.creative, beaten = i < d.duel;
        return `<div class="card ${locked ? 'dim' : ''}"><div class="t">${beaten ? '✔ ' : ''}#${i + 1} ${C.name}</div><div class="s">Champion of ${C.kingdom} · Lv.${C.lvl}+ · ${C.skills.length} signature arts</div><button class="btn small ${locked ? '' : 'primary'}" data-duel="${i}" ${locked ? 'disabled' : ''}>${beaten ? 'Rematch' : 'Challenge'}</button></div>`;
      }).join('')}</div>`;
      this.on('[data-duel]', 'click', (n) => T.start('duel', +n.dataset.duel));
    } else if (this.tab === 'team') {
      const comps = g.party.d.active.length;
      B.innerHTML = `<div class="s" style="margin-bottom:8px">3v3: you and your first two party companions (${comps >= 2 ? 'ready' : 'guild fighters fill empty slots'}) versus a kingdom's champion team.</div><div class="cards">${TEAMS.map((tm, i) => {
        const locked = i > d.team && !g.state.creative, beaten = i < d.team;
        return `<div class="card ${locked ? 'dim' : ''}"><div class="t">${beaten ? '✔ ' : ''}${tm.name}</div><div class="s">Lv.${tm.lvl}+ · ${tm.members.map((k) => CHAMPIONS.find((c) => c.key === k).name).join(', ')}</div><button class="btn small ${locked ? '' : 'primary'}" data-team="${i}" ${locked ? 'disabled' : ''}>${beaten ? 'Rematch' : 'Challenge'}</button></div>`;
      }).join('')}</div>`;
      this.on('[data-team]', 'click', (n) => T.start('team', +n.dataset.team));
    } else if (this.tab === 'gauntlet') {
      B.innerHTML = `<div class="card"><div class="t">🔥 Colosseum Gauntlet</div><div class="s">Survive 5 escalating waves ending with the Champion Fallen Hero. Companions may join.</div><button class="btn primary" data-g>Enter the Gauntlet</button></div>`;
      this.on('[data-g]', 'click', () => { g.ui.closeAll(); g.arena.start(); });
    } else {
      const slain = g.bosses.d.slain;
      B.innerHTML = `<div class="two"><div class="card"><div class="t">Tournament Ranks</div>${TOURNEY_RANKS.map((r, i) => `<div style="color:${r === T.rankName ? '#ffd36a' : 'var(--muted)'}">${i * 120}+ pts — ${r}</div>`).join('')}</div>
        <div class="card"><div class="t">Bestiary of Calamities</div>${WORLD_BOSSES.map((w) => `<div>☠ ${w.name} — <b>${slain[w.id] ? `slain ×${slain[w.id]}` : 'undefeated'}</b></div>`).join('')}<div class="s" style="margin-top:6px">Mini-bosses slain: ${MINI_BOSSES.filter((m) => slain[m.id]).length}/${MINI_BOSSES.length} · Mythic drops: ${g.bosses.d.mythics}</div></div></div>`;
    }
  }
}

export class DivineUI extends Window {
  constructor(game) { super(game, '✨ Divine Reincarnation', [['rebirth', '🌅 Reincarnate'], ['bless', '💫 Divine Blessings']]); }
  renderBody(B) {
    const D = this.game.divine, d = D.d, pl = this.game.player;
    this.extra.innerHTML = `<b style="color:#fff0c0">${D.tierName}</b> <span class="muted">· Tier ${d.tier} · ${d.points} Divine Points · Life #${d.lives}</span>`;
    if (this.tab === 'rebirth') {
      const ok = D.canReincarnate();
      B.innerHTML = `<div class="card" style="text-align:center;align-items:center">
        <div style="font-size:54px">🌅</div><div class="t" style="font-size:20px">The Goddess offers rebirth</div>
        <div class="s" style="max-width:560px">Reincarnate to return to level ${1 + D.rank('starter') * 3} while keeping your appearance, skills, gear, companions, pets and kingdom. You earn <b>${D.pointsOnReincarnate()} Divine Points</b> for permanent blessings, and the world grows harder: <b>Difficulty Tier ${d.tier} → ${d.tier + 1}</b> (monsters +5 levels, +60% HP, +30% damage, +30% XP & gold per tier).</div>
        <div class="s">Requirement: Level ${D.requiredLevel()} (you are Lv.${pl.level})${this.game.state.creative ? ' — waived in God Mode' : ''}</div>
        <div class="row" style="justify-content:center">${TIER_NAMES.map((t, i) => `<b style="color:${i <= d.tier ? '#fff0c0' : '#555'}">${t}</b>`).join(' › ')}</div>
        <button class="btn gold" data-re ${ok ? '' : 'disabled'}>✨ Undergo Divine Reincarnation</button></div>`;
      this.on('[data-re]', 'click', () => ask('Reincarnate now? Your level resets but you keep your gear, skills and kingdom.', { yes: 'Reincarnate' }).then((y) => { if (y) D.reincarnate(); }));
    } else {
      B.innerHTML = `<div class="cards">${Object.entries(BLESSINGS).map(([k, b]) => `<div class="card"><div class="t">${b.icon} ${b.name}</div><div class="s">${b.desc}</div><div class="mini-bar"><i style="width:${D.rank(k) / b.max * 100}%"></i></div><div class="row"><span class="s">Rank ${D.rank(k)}/${b.max}</span><button class="btn small primary" data-b="${k}" ${D.rank(k) >= b.max || d.points < 1 ? 'disabled' : ''}>+1 (1 pt)</button></div></div>`).join('')}</div>`;
      this.on('[data-b]', 'click', (n) => { D.buy(n.dataset.b); this.render(); });
    }
  }
}
