import { STATUS, ELEMENTS, ELEMENT_KEYS } from './Elements.js';
import { pick } from '../core/utils.js';

// Status effect system. Statuses live on entity.status (Map key -> {t, power, src, acc}).
export const StatusEffects = {
  apply(ent, key, power = 1, src = null, durMul = 1) {
    if (!ent.alive) return;
    if (key === 'chaos') key = pick(['burn', 'chill', 'shock', 'corrode', 'bleed', 'fear', 'stun', 'poison', 'timeslow', 'melt']);
    const def = STATUS[key];
    if (!def) return;
    const resist = ent.isBoss ? 0.45 : 1;
    if (key === 'chill') {
      ent.chillStacks = (ent.chillStacks || 0) + 1;
      if (ent.chillStacks >= 4) { ent.chillStacks = 0; key = 'freeze'; }
    }
    const d = STATUS[key];
    let dur = d.dur * durMul * (d.stun || d.fear ? resist : 1);
    if ((d.stun || d.fear) && ent === ent.world?.game?.player) {   // no stun-lock: 4 s of immunity after every stun / freeze / fear on the hero
      if (ent.ccT > 0) return;
      ent.ccT = dur + 4;
    }
    if (key === 'knock') { ent.vel.y = Math.max(ent.vel.y, 7 * resist * power); }
    const cur = ent.status.get(key);
    if (cur) { cur.t = Math.max(cur.t, dur); cur.power = Math.max(cur.power, power); cur.src = src || cur.src; }
    else ent.status.set(key, { t: dur, power, src, acc: 0 });
  },
  clear(ent) { ent.status.clear(); ent.chillStacks = 0; },
  // Recompute modifiers and tick DoTs. Returns nothing; writes ent.slowMul, ent.stunned, ent.vulnMul, ent.feared, ent.localTime.
  update(ent, dt, world) {
    if (ent.ccT > 0) ent.ccT -= dt;
    let slow = 0, vuln = 0, stunned = false, feared = false, timeSlow = 0;
    for (const [key, s] of ent.status) {
      s.t -= dt;
      const d = STATUS[key];
      if (s.t <= 0) { ent.status.delete(key); continue; }
      if (d.slow) { if (d.timeSlow) timeSlow = Math.max(timeSlow, d.slow); else slow = Math.max(slow, d.slow); }
      if (d.vuln) vuln += d.vuln * s.power;
      if (d.stun) stunned = true;
      if (d.fear) feared = true;
      if (d.dot) {
        s.acc += dt;
        if (s.acc >= 0.5) {
          s.acc -= 0.5;
          const base = Math.max(4, (s.src?.atk || 12) * 1.2);
          const dmg = (base * 0.5 + ent.maxHp * d.dot * (ent.dotMul ?? (ent.isBoss ? 0.15 : 0.5))) * s.power;
          world.damage(ent, dmg, { source: s.src, element: null, dot: true, color: d.color, noStatus: true, noKnock: true });
          if (key === 'drain' && s.src?.gainMana) s.src.gainMana(dmg * 0.15);
          if (key === 'bleed' && s.src?.heal && s.src.alive) s.src.heal(dmg * 0.1, true);
        }
      }
    }
    ent.slowMul = 1 - slow;
    ent.localTime = 1 - timeSlow;
    ent.vulnMul = 1 + vuln;
    ent.stunned = stunned;
    ent.feared = feared;
  },
  list(ent) { return [...ent.status.keys()]; },
  statusForElement(el) { return ELEMENTS[el]?.status || null; },
  randomElement() { return pick(ELEMENT_KEYS); },
};
