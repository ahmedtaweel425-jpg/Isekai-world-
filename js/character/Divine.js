import { bus } from '../core/EventBus.js';

// Divine Reincarnation: prestige reset that grants permanent Divine Blessings and raises world difficulty.
export const BLESSINGS = {
  grace: { name: "Goddess's Grace", icon: '💖', desc: '+12% max HP per rank', max: 5 },
  war: { name: 'Blessing of the War God', icon: '⚔', desc: '+8% all damage per rank', max: 5 },
  arcane: { name: 'Arcane Wellspring', icon: '🔮', desc: '+12% max MP & mana regen per rank', max: 5 },
  sage: { name: "Sage's Wisdom", icon: '📚', desc: '+15% XP per rank', max: 5 },
  fortune: { name: 'Fortune Goddess', icon: '💰', desc: '+20% gold per rank', max: 5 },
  wind: { name: 'Gale Stride', icon: '💨', desc: '+5% move speed per rank', max: 4 },
  aegis: { name: 'Divine Aegis', icon: '🛡', desc: '-5% damage taken per rank', max: 5 },
  tamer: { name: "Beast Sovereign's Bond", icon: '🐉', desc: '+8% taming chance & pet power per rank', max: 3 },
  mandate: { name: 'Heavenly Mandate', icon: '👑', desc: '+15% kingdom income per rank', max: 4 },
  phoenix: { name: 'Phoenix Soul', icon: '🔥', desc: 'Auto-revive once every (6 − rank) minutes', max: 3 },
  luck: { name: 'Mythic Luck', icon: '🍀', desc: '+25% rare drop chance per rank', max: 4 },
  starter: { name: 'Reincarnated Prodigy', icon: '✨', desc: 'Start each new life +3 levels per rank', max: 3 },
};
export const TIER_NAMES = ['Mortal', 'Ascendant I', 'Ascendant II', 'Demigod', 'Divine', 'Transcendent', 'Celestial', 'Godslayer'];

export class Divine {
  constructor(game) {
    this.game = game;
    if (!game.state.divine) game.state.divine = { tier: 0, points: 0, spent: 0, blessings: {}, lives: 1, phoenixT: 0 };
    this.d = game.state.divine;
  }
  rank(k) { return this.d.blessings[k] || 0; }
  get tierName() { return TIER_NAMES[Math.min(TIER_NAMES.length - 1, this.d.tier)]; }
  requiredLevel() { return 30 + this.d.tier * 5; }
  canReincarnate() { return this.game.state.creative || this.game.player.level >= this.requiredLevel(); }
  pointsOnReincarnate() { const L = this.game.player.level; return 2 + Math.floor(L / 10) + this.d.tier; }
  mods() {
    return {
      hp: this.rank('grace') * 0.12, dmg: this.rank('war') * 0.08, mp: this.rank('arcane') * 0.12, xp: this.rank('sage') * 0.15, gold: this.rank('fortune') * 0.2,
      spd: this.rank('wind') * 0.05, def: this.rank('aegis') * 0.05, tame: this.rank('tamer') * 0.08, income: this.rank('mandate') * 0.15, luck: this.rank('luck') * 0.25,
      diffXp: this.d.tier * 0.3,
    };
  }
  buy(k) {
    const B = BLESSINGS[k];
    if (!B || this.rank(k) >= B.max) return;
    if (this.d.points < 1) { bus.emit('toast', { text: 'No Divine Points — reincarnate to earn more.' }); return; }
    this.d.points--; this.d.spent++;
    this.d.blessings[k] = this.rank(k) + 1;
    this.game.player.recalc();
    this.game.audio.play('levelup');
    bus.emit('toast', { text: `${B.icon} ${B.name} → Rank ${this.rank(k)}` });
  }
  reincarnate() {
    const g = this.game, pl = g.player, pr = g.state.progress;
    if (!this.canReincarnate()) { bus.emit('toast', { text: `Reach level ${this.requiredLevel()} to undergo Divine Reincarnation.` }); return; }
    const pts = this.pointsOnReincarnate();
    this.d.points += pts; this.d.tier++; this.d.lives++;
    pr.level = 1 + this.rank('starter') * 3; pr.xp = 0; pr.gold = Math.max(500, Math.floor(pr.gold * 0.1));
    pl.recalc(true);
    g.ui.closeAll();
    g.fx.pillar(pl.pos, 0xfff0c0, 6, 140, 3);
    g.fx.ring(pl.pos, 0xfff0c0, 40, 2);
    g.particles.burst({ pos: pl.pos.clone().setY(pl.pos.y + 2), count: 120, color: 0xffffff, color2: 0xffd36a, speed: 20, up: 8, life: 2, size: 1.2, shape: 1 });
    g.fx.slowMo(2, 0.2); g.rig.kickFov(18); g.audio.play('levelup');
    bus.emit('bossIntro', { name: 'DIVINE REINCARNATION', title: `You are reborn as a ${this.tierName} · +${pts} Divine Points · World Difficulty Tier ${this.d.tier}`, color: '#fff0c0' });
    g.save();
  }
  tryPhoenix() {
    const r = this.rank('phoenix');
    if (!r || this.d.phoenixT > 0) return false;
    this.d.phoenixT = (6 - r) * 60;
    return true;
  }
  update(dt) { if (this.d.phoenixT > 0) this.d.phoenixT -= dt; }
}
