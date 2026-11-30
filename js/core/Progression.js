// Story-mode "zero to hero" progression rules.
// A fresh hero starts with one class skill, one skill slot, no guild card and no kingdom.
export const SLOT_LEVELS = [1, 3, 6, 10];             // active skill slots unlock at these levels (max 4 in story mode)
export const CLASS_SKILL_LEVELS = [1, 3, 5, 8, 12, 16]; // the class's 6 signature skills are learned at these levels
export const ULT_LEVEL = 10;
export const KINGDOM_REQ = { level: 15, rank: 2 };      // Lv 15 + Guild D-Rank to raise a kingdom banner

export const isZero = (state) => !state.creative && state.progress.zeroStart === true;

export function slotCount(state) {
  if (!isZero(state)) return 6;
  return SLOT_LEVELS.filter((l) => state.progress.level >= l).length;
}
export function nextSlotLevel(state, i) { return SLOT_LEVELS[i] ?? null; }

export function kingdomUnlocked(game) {
  const s = game.state;
  if (s.creative || game.kingdom?.founded || s.progress.zeroStart !== true) return true;
  return s.progress.level >= KINGDOM_REQ.level && game.guild?.registered && game.guild.rank >= KINGDOM_REQ.rank;
}
