import { Window } from './Window.js';
import { RANKS, RANK_PTS, RANK_COLORS } from '../guild/Guild.js';

const TYPE_ICON = { kill: '⚔', boss: '☠', escort: '🐂', dungeon: '⛩', gather: '🌿' };
export class GuildUI extends Window {
  constructor(game) { super(game, '📜 Adventurer\'s Guild', [['board', '📋 Quest Board'], ['active', '🗒 Active Quests'], ['rank', '🏅 Rank & Rivals']]); }
  get G() { return this.game.guild; }
  renderBody(B) {
    const G = this.G, d = G.d;
    if (!G.registered) {
      this.extra.innerHTML = '<b style="color:#a0a0a0">Unregistered</b>';
      B.innerHTML = `<div class="card"><div class="t">🪪 You are not an adventurer yet</div><div class="s">Walk into the <b>Adventurer's Guild HQ</b> in Aurelia (the 📜 marker on your minimap) and speak to the <b>Guild Clerk</b> at the counter to register and receive your F-Rank Adventurer Card.</div><div class="s">Only registered adventurers can take quests and earn guild rank.</div></div>`;
      return;
    }
    this.extra.innerHTML = `<b style="color:${RANK_COLORS[d.rank]}">${RANKS[d.rank]}-Rank</b> <span class="muted">· ${d.points} pts · ${d.completed} quests done</span>`;
    const qcard = (q, active) => `<div class="card ${q.rank > d.rank + 1 && !active && !this.game.state.creative ? 'dim' : ''}">
      <div class="t">${TYPE_ICON[q.type]} ${q.title}</div>
      <div class="s">${q.desc}</div>
      <div class="s">Rank ${RANKS[Math.max(0, q.rank - 1)]}+ · Reward: 💰${q.gold} · ✦${q.xp} XP · 🏅${q.pts} pts</div>
      ${active ? `<div class="mini-bar"><i style="width:${q.progress / q.n * 100}%"></i></div><div class="row"><span class="s">${q.progress}/${q.n}</span><button class="btn small" data-abandon="${q.id}">Abandon</button></div>` : `<button class="btn small primary" data-accept="${q.id}">Accept</button>`}
    </div>`;
    if (this.tab === 'board') {
      B.innerHTML = `<div class="row" style="margin-bottom:8px"><span class="muted">The board refreshes in ${Math.ceil(d.boardT)}s. Active: ${d.active.length}/3</span><button class="btn small" data-reroll>🔄 New Quests (50g)</button></div><div class="cards">${d.board.map((q) => qcard(q, false)).join('') || '<div class="muted">No quests posted.</div>'}</div>`;
      this.on('[data-accept]', 'click', (n) => { G.accept(n.dataset.accept); this.render(); });
      this.on('[data-reroll]', 'click', () => { const g = this.game; if (g.state.progress.gold >= 50 || g.state.creative) { if (!g.state.creative) g.state.progress.gold -= 50; G.refreshBoard(); this.render(); } });
    } else if (this.tab === 'active') {
      B.innerHTML = `<div class="cards">${d.active.map((q) => qcard(q, true)).join('') || '<div class="muted">No active quests. Visit the Quest Board.</div>'}</div>`;
      this.on('[data-abandon]', 'click', (n) => { G.abandon(n.dataset.abandon); this.render(); });
    } else {
      const next = RANK_PTS[d.rank + 1];
      B.innerHTML = `<div class="two"><div class="card" style="align-items:center;text-align:center">
          <div style="font-size:64px;font-weight:900;color:${RANK_COLORS[d.rank]};text-shadow:0 0 24px ${RANK_COLORS[d.rank]}">${RANKS[d.rank]}</div>
          <div class="t">${this.game.player.name} — Adventurer Card</div>
          <div class="s">${next ? `${d.points} / ${next} pts to ${RANKS[d.rank + 1]}-Rank` : 'Maximum rank: SSS — Living Legend'}</div>
          <div class="mini-bar" style="width:100%"><i style="width:${next ? (d.points - RANK_PTS[d.rank]) / (next - RANK_PTS[d.rank]) * 100 : 100}%"></i></div>
          <div class="s">Perks: ${d.rank * 2}% merchant discount · higher-rank quests · companions unlock at D/C rank</div>
          <div class="row" style="justify-content:center">${RANKS.map((r, i) => `<b style="color:${i <= d.rank ? RANK_COLORS[i] : '#555'}">${r}</b>`).join(' ')}</div>
        </div>
        <div class="card"><div class="t">🏆 Guild Leaderboard</div>${G.leaderboard().map((r, i) => `<div class="row" style="justify-content:space-between;${r.me ? 'color:#ffd36a;font-weight:800' : ''}"><span>${i + 1}. ${r.name}</span><span>${r.rank} · ${r.points}</span></div>`).join('')}
          <div class="s">Rival parties roam the world hunting monsters. Out-rank them!</div></div></div>`;
    }
  }
}
