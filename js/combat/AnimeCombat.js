import * as THREE from 'three';
import { ANIM_HOOK } from '../character/CharacterBuilder.js';
import { ELEMENTS } from '../skills/Elements.js';

// ================================================================================================
// Expansion Update 5 · Part B — AAA Anime Combat Animation Revolution.
//   • Weapon-archetype 4-hit combos (blade, spear, heavy, daggers, bow, staff) with special moves:
//     iaijutsu dash-slash with afterimages, 360° sweeps, aerial slams, ground shatter, whirlwinds,
//     shadow-step backstabs, backflip shots, charged sniper shots, levitating casts and domain snaps.
//   • Glowing element-coloured slash ribbon trail on every swing (one mesh, one draw call).
//   • Class stances: ninja sprint & shadow dash, arcane glide-dash, guardian shield charge, blade sprint.
//   • Every one of the 1,500+ skills maps by its form to 12 cinematic cast poses; the spell is released
//     on the hand/weapon release frame with a camera punch.
//   • Enemy hit reactions: flinch, knockback, squash pop, spark flash, hit-stop on finishers.
// Poses are keyframes interpolated per frame and fed into the rig through ANIM_HOOK (no new meshes).
// ================================================================================================
const TAU = Math.PI * 2;
const ease = (t) => t * t * (3 - 2 * t);
const { setP, P } = ANIM_HOOK;
const J = ['hips', 'torso', 'head', 'shoulderL', 'elbowL', 'shoulderR', 'elbowR', 'legL', 'kneeL', 'legR', 'kneeR'];

// Keyframe helper: frames = [[t, {joint: [x,y,z] | x, ..., y: bodyY, spin, flip}], ...]
function pose(frames, k) {
  let i = 0; while (i < frames.length - 2 && k > frames[i + 1][0]) i++;
  const [t0, a] = frames[i], [t1, b] = frames[Math.min(i + 1, frames.length - 1)], u = t1 > t0 ? ease(Math.min(1, Math.max(0, (k - t0) / (t1 - t0)))) : 1;
  const val = (f, key) => { const v = f[key]; return v === undefined ? [0, 0, 0] : typeof v === 'number' ? [v, 0, 0] : [v[0] || 0, v[1] || 0, v[2] || 0]; };
  for (const key of J) { if (a[key] === undefined && b[key] === undefined) continue; const A = val(a, key), B = val(b, key); setP(key, A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u); }
  const n = (f, key) => f[key] || 0;
  return { y: n(a, 'y') + (n(b, 'y') - n(a, 'y')) * u, spin: n(a, 'spin') + (n(b, 'spin') - n(a, 'spin')) * u, flip: n(a, 'flip') + (n(b, 'flip') - n(a, 'flip')) * u };
}
const N = {};
const ARMS_OUT = { shoulderR: [-1.5, 0, -1.1], shoulderL: [-1.5, 0, 1.1], elbowR: -0.1, elbowL: -0.1 };
// ------------------------------------------------------------------------------------------------
// Pose library (weapon combos, class dashes, 12 skill casts)
export const POSES = {
  // Sword / Katana
  cb_h: [[0, { shoulderR: [-1.4, 1.1, -0.4], elbowR: -0.3, torso: [0.1, 0.8, 0], shoulderL: [-0.5, 0, 0.6], legL: [-0.3, 0, 0.1], legR: [0.3, 0, -0.1] }], [0.3, { shoulderR: [-1.4, 1.2, -0.4], elbowR: -0.3, torso: [0.1, 0.9, 0], shoulderL: [-0.5, 0, 0.6], legL: [-0.3, 0, 0.1], legR: [0.3, 0, -0.1] }], [0.55, { shoulderR: [-1.4, -1.3, -0.4], elbowR: -0.1, torso: [0.15, -0.9, 0], shoulderL: [-0.4, 0, 0.7], legL: [-0.4, 0, 0.1], legR: [0.4, 0, -0.1], kneeR: 0.3 }], [1, N]],
  cb_rise: [[0, { shoulderR: [0.3, 0.8, -0.2], torso: [0.25, 0.6, 0], legL: -0.4, kneeL: 0.5, legR: 0.3, y: -0.1 }], [0.3, { shoulderR: [0.4, 0.9, -0.2], torso: [0.3, 0.7, 0], legL: -0.4, kneeL: 0.6, legR: 0.3, y: -0.15 }], [0.55, { shoulderR: [-2.9, -0.6, -0.6], elbowR: -0.1, torso: [-0.25, -0.5, 0], shoulderL: [-0.6, 0, 0.7], legL: -0.2, legR: 0.4, y: 0.12 }], [1, N]],
  cb_thrust: [[0, { shoulderR: [-0.6, 0, -0.1], elbowR: -1.6, torso: [-0.1, 0.5, 0], legL: -0.2, legR: 0.2 }], [0.3, { shoulderR: [-0.5, 0, -0.1], elbowR: -1.8, torso: [-0.15, 0.6, 0], legL: -0.3, legR: 0.3 }], [0.5, { shoulderR: [-1.6, 0, -0.1], elbowR: 0, torso: [0.35, -0.3, 0], shoulderL: [0.5, 0, 0.4], legL: -0.95, kneeL: 0.4, legR: 0.65, kneeR: 0.3, y: -0.15 }], [0.8, { shoulderR: [-1.6, 0, -0.1], torso: [0.3, -0.3, 0], legL: -0.9, legR: 0.6, y: -0.12 }], [1, N]],
  cb_iai: [[0, { shoulderR: [0.2, 0.7, 0.55], elbowR: -1.3, shoulderL: [-0.3, 0, 0.3], elbowL: -0.6, torso: [0.45, 0.55, 0], legL: -0.75, kneeL: 0.9, legR: 0.65, kneeR: 0.8, y: -0.25 }], [0.4, { shoulderR: [0.25, 0.8, 0.6], elbowR: -1.4, shoulderL: [-0.3, 0, 0.3], torso: [0.5, 0.6, 0], legL: -0.8, kneeL: 1.0, legR: 0.7, kneeR: 0.9, y: -0.3 }], [0.55, { shoulderR: [-1.5, -1.7, -0.9], elbowR: 0, shoulderL: [0.6, 0, 0.6], torso: [0.55, -0.85, 0], legL: -1.0, kneeL: 0.5, legR: 0.95, y: -0.3 }], [0.85, { shoulderR: [-1.4, -1.7, -0.9], torso: [0.5, -0.8, 0], legL: -0.9, legR: 0.9, y: -0.28 }], [1, N]],
  // Spear / Polearm
  cs_jab: [[0, { shoulderR: [-0.8, 0, -0.2], elbowR: -1.4, shoulderL: [-0.9, 0, 0.4], elbowL: -1.2, torso: [0, 0.4, 0] }], [0.4, { shoulderR: [-1.5, 0, -0.1], elbowR: -0.1, shoulderL: [-1.4, 0.4, 0.3], elbowL: -0.3, torso: [0.2, -0.2, 0], legL: -0.6, legR: 0.4 }], [1, N]],
  cs_flurry: [0, 0.15, 0.3, 0.45, 0.6, 0.75].map((t, i) => [t, i % 2 ? { shoulderR: [-1.55, 0, -0.1], elbowR: -0.05, shoulderL: [-1.4, 0.4, 0.3], torso: [0.25, -0.25, 0], legL: -0.6, legR: 0.4 } : { shoulderR: [-0.8, 0, -0.2], elbowR: -1.4, shoulderL: [-0.9, 0, 0.4], elbowL: -1.1, torso: [0.05, 0.35, 0], legL: -0.5, legR: 0.4 }]).concat([[1, N]]),
  cs_sweep: [[0, { ...ARMS_OUT, torso: [0.25, 0.4, 0], legL: [-0.4, 0, 0.3], legR: [0.4, 0, -0.3], y: -0.12 }], [0.15, { ...ARMS_OUT, torso: [0.25, 0.4, 0], legL: [-0.4, 0, 0.3], legR: [0.4, 0, -0.3], y: -0.15 }], [0.7, { ...ARMS_OUT, torso: [0.2, -0.3, 0], legL: [-0.4, 0, 0.3], legR: [0.4, 0, -0.3], y: -0.15, spin: TAU }], [1, { spin: TAU }]],
  cs_slam: [[0, { legL: -0.6, kneeL: 1.0, legR: 0.4, kneeR: 1.0, torso: 0.4, shoulderR: -0.4, shoulderL: -0.4, y: -0.3 }], [0.35, { shoulderR: [-3.0, 0, -0.2], shoulderL: [-3.0, 0, 0.2], torso: -0.5, legL: -0.3, kneeL: 0.6, legR: 0.2, kneeR: 0.8, y: 0.25 }], [0.58, { shoulderR: [-0.5, 0, -0.15], shoulderL: [-0.5, 0, 0.15], torso: 0.75, legL: -0.8, kneeL: 0.9, legR: 0.6, kneeR: 1.0, y: -0.4 }], [0.85, { shoulderR: -0.5, shoulderL: -0.5, torso: 0.7, legL: -0.8, legR: 0.6, y: -0.38 }], [1, N]],
  // Greatsword / Hammer
  ch_heavy: [[0, { shoulderR: [-2.6, 0.8, -0.4], shoulderL: [-2.4, 0.8, 0.4], torso: [-0.2, 0.9, 0], legL: -0.3, legR: 0.4 }], [0.45, { shoulderR: [-2.7, 0.9, -0.4], shoulderL: [-2.5, 0.9, 0.4], torso: [-0.25, 1.0, 0], legL: -0.3, legR: 0.4 }], [0.65, { shoulderR: [-0.3, -0.9, -0.3], shoulderL: [-0.3, -0.9, 0.3], torso: [0.45, -0.8, 0], legL: -0.6, kneeL: 0.5, legR: 0.5, y: -0.15 }], [1, N]],
  ch_cleave: [[0, { torso: 0.35, legL: -0.4, kneeL: 0.7, legR: 0.3, kneeR: 0.7, y: -0.2 }], [0.4, { shoulderR: [-3.15, 0, -0.15], shoulderL: [-3.15, 0, 0.15], elbowR: -0.1, elbowL: -0.1, torso: -0.55, legL: -0.3, legR: 0.3, y: 0.1 }], [0.55, { shoulderR: [0.4, 0, -0.15], shoulderL: [0.4, 0, 0.15], torso: 0.8, legL: [-0.8, 0, 0.2], kneeL: 0.8, legR: [0.6, 0, -0.2], kneeR: 0.9, y: -0.4 }], [0.85, { shoulderR: 0.3, shoulderL: 0.3, torso: 0.75, legL: -0.8, legR: 0.6, y: -0.38 }], [1, N]],
  ch_whirl: [[0, { ...ARMS_OUT, torso: [0.15, 0.6, 0], legL: [-0.3, 0, 0.3], legR: [0.3, 0, -0.3], y: -0.1 }], [0.15, { ...ARMS_OUT, torso: [0.15, 0.7, 0], y: -0.15 }], [0.85, { ...ARMS_OUT, torso: [0.15, -0.2, 0], legL: [-0.3, 0, 0.3], legR: [0.3, 0, -0.3], y: -0.15, spin: TAU * 2 }], [1, { spin: TAU * 2 }]],
  ch_upper: [[0, { shoulderR: [0.5, 0, -0.2], shoulderL: [0.5, 0, 0.2], torso: 0.45, legL: -0.6, kneeL: 1.0, legR: 0.4, kneeR: 0.9, y: -0.3 }], [0.35, { shoulderR: [0.6, 0, -0.2], shoulderL: [0.6, 0, 0.2], torso: 0.5, legL: -0.6, kneeL: 1.1, legR: 0.4, kneeR: 1.0, y: -0.35 }], [0.55, { shoulderR: [-3.0, 0, -0.2], shoulderL: [-3.0, 0, 0.2], torso: -0.35, head: -0.3, legL: 0.2, legR: -0.1, y: 0.3 }], [1, N]],
  // Daggers
  cd_f1: [[0, { shoulderR: [-1.3, 1.0, -0.2], elbowR: -1.4, shoulderL: [0.4, 0, 0.3], torso: [0.35, 0.6, 0], legL: -0.5, kneeL: 0.6, legR: 0.5, kneeR: 0.6, y: -0.15 }], [0.45, { shoulderR: [-1.2, -1.1, -0.6], elbowR: -0.4, shoulderL: [0.5, 0, 0.3], torso: [0.4, -0.6, 0], legL: -0.5, legR: 0.5, y: -0.15 }], [1, N]],
  cd_f2: [[0, { shoulderL: [-1.3, -1.0, 0.2], elbowL: -1.4, shoulderR: [0.4, 0, -0.3], torso: [0.35, -0.6, 0], legL: 0.5, kneeL: 0.6, legR: -0.5, kneeR: 0.6, y: -0.15 }], [0.45, { shoulderL: [-1.2, 1.1, 0.6], elbowL: -0.4, shoulderR: [0.5, 0, -0.3], torso: [0.4, 0.6, 0], legL: 0.5, legR: -0.5, y: -0.15 }], [1, N]],
  cd_f3: [[0, { shoulderR: [-1.4, 0, -1.2], shoulderL: [-1.4, 0, 1.2], torso: 0.5, legL: -0.7, kneeL: 1.1, legR: 0.5, kneeR: 1.0, y: -0.35 }], [0.75, { shoulderR: [-1.4, 0, -1.2], shoulderL: [-1.4, 0, 1.2], torso: 0.5, legL: -0.7, kneeL: 1.1, legR: 0.5, kneeR: 1.0, y: -0.35, spin: TAU }], [1, { spin: TAU }]],
  cd_back: [[0, { torso: 0.7, shoulderR: [-2.5, 0, -0.3], shoulderL: [-2.5, 0, 0.3], elbowR: -0.8, elbowL: -0.8, legL: -0.8, kneeL: 1.2, legR: 0.5, kneeR: 1.3, y: -0.3 }], [0.4, { torso: 0.6, shoulderR: [-2.7, 0, -0.3], shoulderL: [-2.7, 0, 0.3], elbowR: -0.9, elbowL: -0.9, legL: -0.7, kneeL: 1.1, legR: 0.5, kneeR: 1.2, y: -0.25 }], [0.55, { shoulderR: [-0.6, 0, -0.2], shoulderL: [-0.6, 0, 0.2], torso: 0.9, legL: -0.9, kneeL: 1.0, legR: 0.6, kneeR: 1.1, y: -0.45 }], [1, N]],
  // Bow / Magic Gunner
  cr_shot: [[0, { shoulderR: [-1.55, -0.2, -0.1], elbowR: 0, shoulderL: [-1.5, -0.7, 0.3], elbowL: -2.2, torso: [0, 0.5, 0], legL: -0.3, legR: 0.3 }], [0.5, { shoulderR: [-1.55, -0.2, -0.1], shoulderL: [-1.3, -0.2, 0.9], elbowL: -0.6, torso: [-0.05, 0.6, 0], legL: -0.3, legR: 0.3 }], [1, N]],
  cr_flip: [[0, { shoulderR: [-1.5, 0, -0.1], shoulderL: [-1.4, -0.5, 0.3], elbowL: -2, legL: -1.2, kneeL: 1.8, legR: -1.2, kneeR: 1.8, y: 0.2 }], [0.55, { shoulderR: [-1.5, 0, -0.1], shoulderL: [-1.3, -0.2, 0.9], legL: -1.3, kneeL: 1.9, legR: -1.3, kneeR: 1.9, y: 0.9, flip: -TAU }], [0.8, { shoulderR: -1.5, legL: -0.4, kneeL: 0.6, legR: 0.3, kneeR: 0.7, y: -0.15, flip: -TAU }], [1, { flip: -TAU }]],
  cr_snipe: [[0, { legL: -1.3, kneeL: 1.3, legR: 0.15, kneeR: 2.0, torso: [0.15, 0.5, 0], shoulderR: [-1.55, -0.2, -0.1], shoulderL: [-1.5, -0.7, 0.3], elbowL: -2.3, y: -0.55 }], [0.6, { legL: -1.3, kneeL: 1.3, legR: 0.15, kneeR: 2.0, torso: [0.15, 0.5, 0], shoulderR: [-1.6, -0.2, -0.1], shoulderL: [-1.55, -0.75, 0.3], elbowL: -2.5, y: -0.55 }], [0.7, { legL: -1.3, kneeL: 1.3, legR: 0.15, kneeR: 2.0, torso: [-0.1, 0.5, 0], shoulderR: [-1.8, -0.2, -0.1], shoulderL: [-1.2, -0.2, 1.0], elbowL: -0.5, y: -0.5 }], [1, N]],
  // Staff / Grimoire
  cm_bolt: [[0, { shoulderR: [-0.6, 0, -0.3], elbowR: -1.2, torso: [-0.1, 0.4, 0] }], [0.45, { shoulderR: [-1.7, 0, -0.1], elbowR: 0, shoulderL: [-0.6, 0, 0.6], torso: [0.15, -0.2, 0], legL: -0.4, legR: 0.3 }], [1, N]],
  cm_lev: [[0, { y: 0 }], [0.3, { shoulderR: [-1.3, 0, -1.1], shoulderL: [-1.3, 0, 1.1], head: -0.35, legL: 0.15, kneeL: 0.55, legR: 0.3, kneeR: 0.7, torso: -0.15, y: 0.6 }], [0.85, { shoulderR: [-1.7, 0, -1.2], shoulderL: [-1.7, 0, 1.2], head: -0.4, legL: 0.15, kneeL: 0.6, legR: 0.3, kneeR: 0.75, torso: -0.2, y: 0.7 }], [1, N]],
  cm_slam: [[0, { shoulderR: [-2.9, 0, -0.15], shoulderL: [-2.9, 0, 0.15], torso: -0.35, y: 0.1 }], [0.4, { shoulderR: [-3.0, 0, -0.15], shoulderL: [-3.0, 0, 0.15], torso: -0.45, y: 0.15 }], [0.55, { shoulderR: [-0.4, 0, -0.15], shoulderL: [-0.4, 0, 0.15], torso: 0.6, legL: -0.6, kneeL: 0.7, legR: 0.5, kneeR: 0.8, y: -0.3 }], [1, N]],
  cm_snap: [[0, { shoulderL: [-1.0, 0.3, 0.2], elbowL: -1.2, torso: [0, -0.3, 0] }], [0.45, { shoulderL: [-1.75, 0.6, 0.2], elbowL: -1.5, torso: [-0.1, -0.4, 0], head: -0.1 }], [0.55, { shoulderL: [-1.9, 0.2, 0.5], elbowL: -0.9, torso: [-0.15, -0.3, 0], head: -0.2, y: 0.05 }], [1, N]],
  // Class dashes
  dash_ninja: [[0, { torso: 1.0, head: -0.6, shoulderR: [1.25, 0, -0.45], shoulderL: [1.25, 0, 0.45], legL: -1.1, kneeL: 1.1, legR: 0.9, kneeR: 0.7, y: -0.25 }], [1, { torso: 0.9, head: -0.5, shoulderR: [1.2, 0, -0.4], shoulderL: [1.2, 0, 0.4], legL: -1.0, kneeL: 1.0, legR: 0.8, kneeR: 0.6, y: -0.2 }]],
  dash_arcane: [[0, { torso: -0.1, shoulderR: [0.5, 0, -1.2], shoulderL: [0.5, 0, 1.2], legL: 0.25, kneeL: 0.4, legR: 0.35, kneeR: 0.5, y: 0.35 }], [1, { torso: -0.1, shoulderR: [0.6, 0, -1.25], shoulderL: [0.6, 0, 1.25], legL: 0.3, kneeL: 0.45, legR: 0.4, kneeR: 0.55, y: 0.3 }]],
  dash_guard: [[0, { torso: [0.5, 0.6, 0], shoulderL: [-1.3, 0.6, 0.2], elbowL: -1.4, shoulderR: [0.4, 0, -0.3], legL: -0.9, kneeL: 0.6, legR: 0.7, kneeR: 0.5, y: -0.1 }], [1, { torso: [0.5, 0.6, 0], shoulderL: [-1.3, 0.6, 0.2], elbowL: -1.4, legL: -0.8, legR: 0.7, y: -0.1 }]],
  // 12 skill cast poses (by skill form)
  sk_arc: [[0, { shoulderR: [-1.5, 1.3, -0.5], torso: [0.1, 1.0, 0], shoulderL: [-0.6, 0, 0.7], legL: -0.4, legR: 0.4 }], [0.4, { shoulderR: [-1.5, -1.4, -0.5], torso: [0.2, -1.0, 0], shoulderL: [-0.4, 0, 0.8], legL: -0.6, kneeL: 0.4, legR: 0.5, y: -0.1 }], [1, N]],
  sk_beam: [[0, { shoulderR: [0.2, 0, -0.3], shoulderL: [0.2, 0, 0.3], elbowR: -1.6, elbowL: -1.6, torso: [0.1, 0.4, 0], legL: -0.3, legR: 0.4 }], [0.35, { shoulderR: [-1.55, 0, -0.15], shoulderL: [-1.55, 0, 0.15], elbowR: 0, elbowL: 0, torso: [-0.15, 0, 0], legL: -0.5, kneeL: 0.3, legR: 0.5, y: -0.08 }], [0.85, { shoulderR: [-1.5, 0, -0.15], shoulderL: [-1.5, 0, 0.15], torso: -0.2, legL: -0.5, legR: 0.5, y: -0.08 }], [1, N]],
  sk_meteor: [[0, { shoulderR: [-3.0, 0, -0.2], elbowR: 0, shoulderL: [-0.4, 0, 0.5], head: -0.4, torso: -0.2, y: 0.08 }], [0.45, { shoulderR: [-3.1, 0, -0.25], head: -0.5, torso: -0.25, y: 0.12 }], [0.6, { shoulderR: [-1.0, 0, -0.1], shoulderL: [-0.3, 0, 0.5], head: 0.1, torso: 0.35, legL: -0.5, legR: 0.4, y: -0.1 }], [1, N]],
  sk_domain: [[0, { shoulderR: [-0.5, 0, -0.4], shoulderL: [-0.5, 0, 0.4] }], [0.4, { shoulderR: [-2.3, 0, -1.3], shoulderL: [-2.3, 0, 1.3], head: -0.45, torso: -0.2, legL: [0, 0, 0.25], legR: [0, 0, -0.25], y: 0.2 }], [0.85, { shoulderR: [-2.3, 0, -1.35], shoulderL: [-2.3, 0, 1.35], head: -0.45, torso: -0.2, y: 0.22 }], [1, N]],
  sk_summon: [[0, { torso: 0.3 }], [0.35, { torso: 0.85, shoulderR: [-0.5, 0, -0.1], elbowR: -0.2, shoulderL: [0.3, 0, 0.4], legL: -1.1, kneeL: 1.4, legR: 0.3, kneeR: 1.9, y: -0.5 }], [0.6, { torso: 0.1, shoulderR: [-2.8, 0, -0.3], shoulderL: [-2.8, 0, 0.3], legL: -0.2, legR: 0.1, y: 0.1 }], [1, N]],
  sk_blink: [[0, POSES_DASH()], [1, POSES_DASH()]],
  sk_orbit: [[0, { ...ARMS_OUT, torso: [0, 0.5, 0] }], [0.8, { ...ARMS_OUT, torso: [0, -0.5, 0], spin: Math.PI }], [1, { spin: Math.PI }]],
  sk_barrage: [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72].map((t, i) => [t, i % 2 ? { shoulderR: [-1.55, 0, -0.1], elbowR: 0, shoulderL: [-0.4, 0, 0.3], elbowL: -1.4, torso: [0.1, -0.35, 0] } : { shoulderL: [-1.55, 0, 0.1], elbowL: 0, shoulderR: [-0.4, 0, -0.3], elbowR: -1.4, torso: [0.1, 0.35, 0] }]).concat([[1, N]]),
  sk_barrier: [[0, { shoulderR: [-1.4, 0.9, -0.2], elbowR: -1.6, shoulderL: [-1.4, -0.9, 0.2], elbowL: -1.6, torso: 0.15, legL: [-0.2, 0, 0.15], legR: [0.2, 0, -0.15], y: -0.08 }], [0.5, { shoulderR: [-1.45, 0.95, -0.2], elbowR: -1.7, shoulderL: [-1.45, -0.95, 0.2], elbowL: -1.7, torso: 0.2, y: -0.1 }], [0.7, { shoulderR: [-1.3, 0, -1.2], shoulderL: [-1.3, 0, 1.2], torso: -0.1, y: 0.05 }], [1, N]],
  sk_nova: [[0, { shoulderR: [-1.2, 0.8, -0.2], elbowR: -1.6, shoulderL: [-1.2, -0.8, 0.2], elbowL: -1.6 }], [0.35, { shoulderR: [-1.3, 0.9, -0.2], elbowR: -1.8, shoulderL: [-1.3, -0.9, 0.2], elbowL: -1.8, torso: 0.6, legL: -0.7, kneeL: 1.1, legR: 0.5, kneeR: 1.1, y: -0.35 }], [0.5, { shoulderR: [-1.0, 0, -1.6], shoulderL: [-1.0, 0, 1.6], elbowR: 0, elbowL: 0, torso: -0.3, head: -0.3, legL: [0, 0, 0.3], legR: [0, 0, -0.3], y: 0.15 }], [1, N]],
  sk_chain: [[0, { shoulderR: [0.6, 0.6, -0.4], elbowR: -0.8, torso: [0, 0.6, 0] }], [0.4, { shoulderR: [-1.7, -0.3, -0.1], elbowR: 0, shoulderL: [-0.3, 0, 0.5], torso: [0.15, -0.4, 0], legL: -0.5, legR: 0.4 }], [1, N]],
  sk_singularity: [[0, { shoulderR: [-1.4, 0.5, -0.1], shoulderL: [-1.4, -0.5, 0.1], elbowR: -0.9, elbowL: -0.9 }], [0.4, { shoulderR: [-1.5, 0.75, -0.05], shoulderL: [-1.5, -0.75, 0.05], elbowR: -1.4, elbowL: -1.4, torso: 0.2, y: -0.05 }], [0.6, { shoulderR: [-1.4, -0.3, -0.9], shoulderL: [-1.4, 0.3, 0.9], elbowR: 0, elbowL: 0, torso: -0.15, y: 0.05 }], [1, N]],
};
function POSES_DASH() { return { torso: 0.8, head: -0.5, shoulderR: [0.9, 0, -0.5], shoulderL: [0.9, 0, 0.5], legL: -0.9, kneeL: 0.9, legR: 0.7, kneeR: 0.6, y: -0.15 }; }
// skill form → [pose, duration, release fraction]
export const SKILL_POSE = { arc: ['sk_arc', 0.55, 0.38], beam: ['sk_beam', 0.75, 0.35], meteor: ['sk_meteor', 0.7, 0.55], domain: ['sk_domain', 0.75, 0.4], summon: ['sk_summon', 0.75, 0.45], blink: ['sk_blink', 0.35, 0.1], orbit: ['sk_orbit', 0.6, 0.3], barrage: ['sk_barrage', 0.75, 0.12], barrier: ['sk_barrier', 0.6, 0.5], nova: ['sk_nova', 0.65, 0.48], chain: ['sk_chain', 0.5, 0.38], singularity: ['sk_singularity', 0.7, 0.58] };

// ------------------------------------------------------------------------------------------------
// Weapon combos. fx: special behaviour at start (pre) / on hit (post).
const S = (anim, dur, hit, mul, arc, lunge, o = {}) => ({ anim, dur, hit, mul, arc, lunge, ...o });
export const COMBOS = {
  blade: [S('cb_h', 0.42, 0.45, 1.0, 0.1, 6), S('cb_rise', 0.44, 0.5, 1.1, 0.2, 5), S('cb_thrust', 0.46, 0.5, 1.25, 0.6, 10, { reach: 1.3 }), S('cb_iai', 0.8, 0.55, 2.2, -2, 0, { heavy: true, fx: 'iai', reach: 1.4 })],
  spear: [S('cs_jab', 0.36, 0.4, 0.9, 0.5, 5, { reach: 1.2 }), S('cs_flurry', 0.6, 0.15, 0.55, 0.5, 4, { fx: 'multi', hits: 3, reach: 1.2 }), S('cs_sweep', 0.62, 0.45, 1.3, -2, 2, { reach: 1.1 }), S('cs_slam', 0.8, 0.58, 2.0, -2, 4, { heavy: true, fx: 'slam', reach: 1.0 })],
  heavy: [S('ch_heavy', 0.62, 0.6, 1.3, 0.0, 6), S('ch_cleave', 0.78, 0.55, 2.0, 0.3, 5, { heavy: true, fx: 'shatter' }), S('ch_whirl', 0.9, 0.3, 0.7, -2, 3, { fx: 'multi', hits: 3, interval: 0.17 }), S('ch_upper', 0.6, 0.55, 1.6, 0.2, 7, { heavy: true, fx: 'launch' })],
  dagger: [S('cd_f1', 0.26, 0.45, 0.6, 0.2, 5, { fx: 'multi', hits: 2, interval: 0.06 }), S('cd_f2', 0.26, 0.45, 0.6, 0.2, 5, { fx: 'multi', hits: 2, interval: 0.06 }), S('cd_f3', 0.42, 0.5, 0.9, -2, 3), S('cd_back', 0.6, 0.55, 2.6, -2, 0, { heavy: true, fx: 'backstab' })],
  bow: [S('cr_shot', 0.36, 0.5, 1.0, 0, 0, { ranged: true }), S('cr_shot', 0.3, 0.5, 1.0, 0, 0, { ranged: true }), S('cr_flip', 0.62, 0.55, 1.3, 0, 0, { ranged: true, fx: 'flip' }), S('cr_snipe', 0.95, 0.68, 3.2, 0, 0, { ranged: true, heavy: true, fx: 'snipe' })],
  staff: [S('cm_bolt', 0.4, 0.45, 1.0, 0, 0, { ranged: true }), S('cm_lev', 0.75, 0.6, 0.8, 0, 0, { ranged: true, heavy: true, fx: 'levitate' }), S('cm_slam', 0.6, 0.55, 1.5, -2, 0, { fx: 'shock', reach: 1.6 }), S('cm_snap', 0.7, 0.52, 2.2, -2, 0, { heavy: true, fx: 'domain' })],
};
export const archetypeOf = (w) => ({ sword: 'blade', katana: 'blade', scythe: 'blade', spear: 'spear', greatsword: 'heavy', hammer: 'heavy', axe: 'heavy', club: 'heavy', daggers: 'dagger', bow: 'bow', staff: 'staff' })[w] || 'blade';
const STYLE = { assassin: 'ninja', archer: 'ninja', mage: 'arcane', cleric: 'arcane', necromancer: 'arcane', paladin: 'guardian', artificer: 'guardian', swordsman: 'blade', ronin: 'blade', dragoon: 'blade' };
const ROLE_STYLE = { rogue: 'ninja', mage: 'arcane', healer: 'arcane', support: 'arcane', tank: 'guardian', bruiser: 'blade' };

// ================================================================================================
export class AnimeCombat {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    this.t = 0; this.stopT = 0;
    ANIM_HOOK.action = (rig, name, k, t) => this.actionPose(rig, name, k, t);
    ANIM_HOOK.move = (rig, s, mv, t, sw) => this.stance(rig, s, mv, t, sw);
    this.buildTrail(); this.buildGhosts();
    this.hookPlayer(); this.hookHits();
  }

  // ---------------------------------------------------------------------------------------------
  // poses
  actionPose(rig, name, k) {
    const F = POSES[name]; if (!F) return 0;
    const r = pose(F, k);
    rig.root.rotation.y = r.spin; rig.root.rotation.x = r.flip; rig._spun = !!(r.spin || r.flip);
    return r.y;
  }
  stance(rig, s, mv, t, sw) {
    if (rig._spun && !(s.action && POSES[s.action])) { rig.root.rotation.y = 0; rig.root.rotation.x = 0; rig._spun = false; }
    const st = rig.style; if (!st || s.action || !s.grounded || s.flying || s.riding) return 0;
    const idle = 1 - Math.min(1, mv * 2);
    switch (st) {
      case 'ninja':
        if (mv > 0.15) { P.torso[0] += 0.45 * mv; P.head[0] -= 0.3 * mv; setP('shoulderR', 1.0 * mv, 0, -0.35); setP('shoulderL', 1.0 * mv, 0, 0.35); setP('elbowR', -0.2, 0, 0); setP('elbowL', -0.2, 0, 0); return -0.12 * mv; }
        P.kneeL[0] += 0.35 * idle; P.kneeR[0] += 0.35 * idle; P.legL[0] -= 0.2 * idle; P.legR[0] -= 0.15 * idle; P.torso[0] += 0.2 * idle; P.shoulderR[2] -= 0.2 * idle;
        return -0.07 * idle;
      case 'arcane': {
        P.legL[0] *= 0.35; P.legR[0] *= 0.35; P.kneeL[0] = 0.25 + 0.15 * mv; P.kneeR[0] = 0.35 + 0.15 * mv;
        P.shoulderL[2] += 0.35; P.shoulderR[2] -= 0.35; P.torso[0] += 0.12 * mv;
        return 0.12 + 0.12 * mv + Math.sin(t * 2.2) * 0.05;
      }
      case 'guardian':
        setP('shoulderL', -1.15 + 0.1 * Math.sin(sw), 0.45, 0.25); setP('elbowL', -1.25, 0, 0); P.torso[0] += 0.18 * mv;
        P.legL[2] += 0.1 * idle; P.legR[2] -= 0.1 * idle; P.kneeL[0] += 0.15 * idle; P.kneeR[0] += 0.15 * idle;
        return -0.03 * idle;
      case 'blade':
        if (mv > 0.15) { setP('shoulderR', 0.75 * mv, 0, -0.3); setP('elbowR', -0.3, 0, 0); P.torso[0] += 0.22 * mv; return 0; }
        setP('shoulderR', -0.6, 0.3, -0.3); setP('elbowR', -0.9, 0, 0); P.legL[0] -= 0.25 * idle; P.legR[0] += 0.2 * idle; P.kneeR[0] += 0.2 * idle;
        return -0.03 * idle;
      default: return 0;
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Player: combos, dashes, skill casts
  hookPlayer() {
    const g = this.game, pl = g.player, self = this;
    const resolve = pl.resolveAttack.bind(pl);
    pl.startAttack = function () {
      const C = COMBOS[archetypeOf(this.weaponType)];
      if (this.comboTimer <= 0) this.comboIdx = 0;
      const idx = this.comboIdx % C.length, step = C[idx];
      this.action = step.anim; this.actionT = 0; this.actionDur = step.dur / (this.cls.stats.spd || 1); this.actionData = { step, struck: false, ranged: !!step.ranged };
      const t = this.lockTarget?.alive ? this.lockTarget : this.world.nearestHostile(this.pos, 'player', step.ranged ? 30 : 8, null, -1);
      if (t) this.facing = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
      if (!step.ranged && step.lunge) { this.vel.x += fx * step.lunge; this.vel.z += fz * step.lunge; }
      self.pre(this, step, t);
      g.audio?.play('swing', { element: this.cls.element, heavy: step.heavy });
      this.comboIdx = (idx + 1) % C.length; this.comboTimer = this.actionDur + 0.6;
      self.trailOn = !step.ranged; self.trailEl = this.cls.element;
    };
    pl.resolveAttack = function () {
      const step = this.actionData.step;
      if (step.fx === 'snipe') { const tgt = this.lockTarget?.alive ? this.lockTarget : this.world.nearestHostile(this.pos, 'player', 45, null, -1); this.world.caster.castBolt(this, this.cls.element, this.atk * step.mul, tgt, { homing: true, speed: 55, scale: 2.2 }); g.rig.kickFov(8); g.rig.addShake(0.2); }
      else resolve();
      self.post(this, step);
    };
    const fa = pl.forceAction.bind(pl);
    pl.forceAction = function (name, dur) {
      if (name === 'dash') { const st = this.rig?.style; name = st === 'ninja' ? 'dash_ninja' : st === 'arcane' ? 'dash_arcane' : st === 'guardian' ? 'dash_guard' : 'dash'; self.dashFx(this, st); }
      return fa(name, dur);
    };
    const cs = pl.castSkill.bind(pl);
    pl.castSkill = function (skill, isUlt = false) {
      const form = skill.form || skill.stages?.[0]?.form || 'arc', [anim, dur0, rel] = SKILL_POSE[form] || SKILL_POSE.arc, dur = dur0 * (isUlt ? 1.3 : 1);
      const caster = this.world.caster, own = Object.prototype.hasOwnProperty.call(caster, 'cast'), oc = caster.cast;
      let delayed = false;
      caster.cast = (sk, c, o) => {
        caster.cast = oc; if (!own) delete caster.cast;
        delayed = true;
        caster.after(dur * rel, () => { if (c.alive) { oc.call(caster, sk, c, o); self.release(c, isUlt, form); } });
      };
      let ok;
      try { ok = cs(skill, isUlt); } finally { if (!delayed) { caster.cast = oc; if (!own) delete caster.cast; } }
      if (ok) { this.action = anim; this.actionT = 0; this.actionDur = dur; this.actionData = null; self.windup(this, skill); }
      return ok;
    };
  }
  pre(pl, step, t) {
    const g = this.game;
    if (step.fx === 'iai' || step.fx === 'backstab') {
      // dash-through / shadow-step: vanish, reappear past (or behind) the target with afterimages
      const from = pl.pos.clone();
      if (t?.alive) {
        const dx = t.pos.x - pl.pos.x, dz = t.pos.z - pl.pos.z, d = Math.hypot(dx, dz) || 1, over = step.fx === 'backstab' ? t.radius + 1.6 : t.radius + 3;
        pl.pos.x = t.pos.x + dx / d * over; pl.pos.z = t.pos.z + dz / d * over; pl.pos.y = g.world.getHeight(pl.pos.x, pl.pos.z) + 0.05;
        pl.facing = Math.atan2(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z);
      } else { const fx = Math.sin(pl.facing), fz = Math.cos(pl.facing); pl.pos.x += fx * 7; pl.pos.z += fz * 7; }
      pl.invuln = Math.max(pl.invuln, 0.5);
      this.ghostLine(from, pl.pos, step.fx === 'backstab' ? 0x4020a0 : ELEMENTS[pl.cls.element].color);
      g.rig.kickFov(9); g.audio?.play('dash', { element: pl.cls.element });
    } else if (step.fx === 'slam') { pl.vel.y = 9; pl.grounded = false; }
    else if (step.fx === 'flip') { const fx = Math.sin(pl.facing), fz = Math.cos(pl.facing); pl.vel.x -= fx * 9; pl.vel.z -= fz * 9; pl.vel.y = 8; pl.grounded = false; pl.invuln = Math.max(pl.invuln, 0.4); }
    else if (step.fx === 'levitate') { pl.vel.y = 4; }
  }
  post(pl, step) {
    const g = this.game, w = pl.world, el = ELEMENTS[pl.cls.element];
    const f = new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
    const aoe = (r, mul, c, center = pl.pos) => {
      let n = 0;
      for (const e of w.hostilesOf('player')) { const d = e.pos.distanceTo(center); if (d < r + e.radius) { n++; w.damage(e, pl.atk * mul, { source: pl, melee: true, element: pl.cls.element, knockDir: e.pos.clone().sub(center).setY(0).normalize().setY(0.6), knock: 10 }); } }
      g.fx.ring(center, c, r, 0.45); return n;
    };
    switch (step.fx) {
      case 'multi': for (let i = 1; i < (step.hits || 2); i++) w.caster.after(i * (step.interval || 0.1), () => { if (pl.alive && pl.actionData?.step === step) pl.constructor.prototype.resolveAttack.call(pl); }); break;
      case 'slam': aoe(4.5, 0.9, el.color); g.rig.addShake(0.35); this.hitStop(); break;
      case 'shatter': { const c = pl.pos.clone().addScaledVector(f, 2.5); aoe(5, 0.8, 0xffd080, c); g.particles.burst({ pos: c.clone().setY(c.y + 0.3), count: 30, color: 0x8a7a6a, color2: el.color, speed: 9, up: 7, life: 0.8, size: 0.7 }); g.rig.addShake(0.45); this.hitStop(); this.exp.crater?.(c, 3); break; }
      case 'launch': for (const e of w.hostilesOf('player')) if (e.pos.distanceTo(pl.pos) < 4 && !e.isBoss) e.vel && (e.vel.y = 12); break;
      case 'shock': aoe(5.5, 0.7, el.color); break;
      case 'domain': { aoe(7, 1.0, el.color); g.fx.pillar(pl.pos, el.color, 7, 10, 0.6); g.rig.kickFov(7); this.hitStop(); break; }
      case 'iai': case 'backstab': g.fx.flash(pl.pos.clone().setY(pl.pos.y + 1.2), 0xffffff, 3, 0.2); this.hitStop(); g.rig.addShake(0.25); break;
      case 'levitate': for (let i = 0; i < 2; i++) w.caster.after(0.1 + i * 0.1, () => { const t = w.nearestHostile(pl.pos, 'player', 30, null, -1); if (t) w.caster.castBolt(pl, pl.cls.element, pl.atk * step.mul, t, { homing: true, speed: 30 }); }); break;
      default: break;
    }
    if (step.heavy) g.rig.addShake(0.12);
  }
  windup(pl, skill) {
    const g = this.game, el = ELEMENTS[skill.element] || ELEMENTS[pl.cls.element];
    g.particles.burst({ pos: pl.pos.clone().setY(pl.pos.y + 1.2), count: Math.round(14 * (g.particleMul || 1)), color: el.color, color2: 0xffffff, speed: 2, radius: 1.2, up: 1, life: 0.45, size: 0.45 });
    g.rig.kickFov(2);
  }
  release(c, isUlt, form) {
    const g = this.game;
    g.rig.kickFov(isUlt ? 12 : form === 'beam' || form === 'meteor' || form === 'domain' ? 6 : 3.5);
    g.rig.addShake(isUlt ? 0.35 : 0.08);
  }
  dashFx(pl, st) {
    const g = this.game, p = pl.pos.clone().setY(pl.pos.y + 1);
    if (st === 'ninja') { g.particles.burst({ pos: p, count: 16, color: 0x201030, color2: 0x6040a0, speed: 4, life: 0.5, size: 0.8 }); this.ghostLine(pl.pos, pl.pos.clone().addScaledVector(pl.dashDir, 7), 0x5030a0); }
    else if (st === 'arcane') { g.particles.burst({ pos: p, count: 18, color: 0x9ae8ff, color2: 0xc080ff, speed: 3, life: 0.6, size: 0.5, shape: 1 }); pl.vel.y = Math.max(pl.vel.y, 3); }
    else if (st === 'guardian') { for (const e of pl.world.hostilesOf('player')) if (e.pos.distanceTo(pl.pos) < 5 && !e.isBoss) e.knockback?.(e.pos.clone().sub(pl.pos).setY(0.3).normalize(), 12); g.rig.addShake(0.15); }
  }
  hitStop() { if (this.stopT > 0) return; this.stopT = 0.25; this.game.fx.slowMo(0.07, 0.08); }

  // ---------------------------------------------------------------------------------------------
  // Hit reactions: flinch, knockback, squash pop, spark + flash
  hookHits() {
    const g = this.game, W = g.world, dmg = W.damage.bind(W);
    W.damage = (target, amount, o = {}) => {
      const hp0 = target.hp, r = dmg(target, amount, o), src = o.source;
      if (target.team === 'enemy' && src && src.team === 'player' && hp0 > target.hp && target.rig?.root) {
        const big = o.melee && (amount > target.maxHp * 0.05 || this.game.player.actionData?.step?.heavy);
        target._flinch = target.isBoss ? 0.12 : 0.22; target._pop = 0.12;
        if (!target.isBoss && target.alive && (target.action === 'none' || target.action === 'attack' && big)) target.startAction?.('hurt', 0.22);
        if (!o.knockDir && !target.isBoss && target.knockback && src.pos) target.knockback(target.pos.clone().sub(src.pos).setY(0.2).normalize(), 2.5);
        const hp = o.hitPos || target.pos.clone().setY(target.pos.y + (target.height || 1.6) * 0.55);
        g.particles.burst({ pos: hp, count: big ? 10 : 4, color: 0xffffff, color2: 0xffe080, speed: big ? 9 : 5, life: 0.22, size: big ? 0.55 : 0.35, shape: 1 });
        if (big) g.fx.flash(hp, 0xffffff, 1.4, 0.1);
        if (target._baseScale === undefined) target._baseScale = target.rig.root.scale.x;
        this.flinching.add(target);
      }
      return r;
    };
    this.flinching = new Set();
  }

  // ---------------------------------------------------------------------------------------------
  // Slash ribbon trail (player) and afterimage ghosts (instanced)
  buildTrail() {
    const n = this.TN = 16;
    const geo = new THREE.BufferGeometry();
    this.tPos = new Float32Array(n * 2 * 3); this.tCol = new Float32Array(n * 2 * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.tCol, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.trail = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.trail.frustumCulled = false; this.trail.visible = false; this.trail.renderOrder = 5;
    this.game.renderer.scene.add(this.trail);
    this.samples = []; this.trailOn = false;
  }
  updateTrail(dt) {
    const pl = this.game.player, rig = pl.rig, d = pl.actionData;
    const hand = rig?.attach?.handR || rig?.joints?.handR, swinging = this.trailOn && d && !d.ranged && pl.actionT > 0.18 && pl.actionT < 0.85 && rig?.weaponTip && hand;
    if (swinging) {
      const tip = rig.weaponTip.getWorldPosition(new THREE.Vector3()), hand = (rig.attach?.handR || rig.joints.handR).getWorldPosition(new THREE.Vector3());
      const base = hand.lerp(tip, 0.25);
      this.samples.unshift({ a: base, b: tip, life: 1 });
    }
    for (const s of this.samples) s.life -= dt * 5;
    while (this.samples.length > this.TN || (this.samples.length && this.samples[this.samples.length - 1].life <= 0)) this.samples.pop();
    const n = this.samples.length;
    this.trail.visible = n > 1;
    if (n < 2) return;
    const c = new THREE.Color(ELEMENTS[this.trailEl || pl.cls.element]?.color ?? 0xffffff);
    for (let i = 0; i < this.TN; i++) {
      const s = this.samples[Math.min(i, n - 1)], k = i * 6, ci = i * 8, a = Math.max(0, s.life) * (1 - i / this.TN);
      this.tPos.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], k);
      this.tCol.set([c.r, c.g, c.b, a * 0.25, 1, 1, 1, a * 0.95], ci);
      if (i >= n) { this.tCol[ci + 3] = 0; this.tCol[ci + 7] = 0; }
    }
    const G = this.trail.geometry; G.attributes.position.needsUpdate = true; G.attributes.color.needsUpdate = true;
  }
  buildGhosts() {
    const geo = new THREE.CapsuleGeometry(0.38, 1.1, 3, 8);
    this.ghost = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 10);
    this.ghost.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(30), 3);
    this.ghost.frustumCulled = false; this.ghost.count = 0; this.ghost.visible = false;
    this.game.renderer.scene.add(this.ghost);
    this.ghosts = [];
  }
  ghostLine(a, b, color) {
    for (let i = 0; i < 5; i++) { const p = a.clone().lerp(b, i / 5); p.y += 0.95; this.ghosts.push({ p, c: new THREE.Color(color), life: 0.45 - i * 0.04 }); }
    while (this.ghosts.length > 10) this.ghosts.shift();
  }
  updateGhosts(dt) {
    this.ghosts = this.ghosts.filter((g) => (g.life -= dt) > 0);
    const G = this.ghost, m4 = new THREE.Matrix4();
    G.count = this.ghosts.length; G.visible = G.count > 0; if (!G.visible) return;
    this.ghosts.forEach((g, i) => { const k = Math.min(1, g.life / 0.45); G.setMatrixAt(i, m4.makeTranslation(g.p.x, g.p.y, g.p.z)); G.setColorAt(i, g.c.clone().multiplyScalar(0.7 * k)); });
    G.instanceMatrix.needsUpdate = true; G.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, pl = g.player;
    this.stopT -= dt;
    if (pl.rig) pl.rig.style = STYLE[pl.profile?.classId] || STYLE[this.exp.classes?.d?.cls] || 'blade';
    this.t -= dt;
    if (this.t <= 0) { this.t = 1; for (const e of g.party?.ents.values() || []) if (e.rig) e.rig.style = ROLE_STYLE[e.C?.role] || null; }
    this.updateTrail(dt); this.updateGhosts(dt);
    // flinch lean-back & squash pop on struck enemies
    for (const e of this.flinching) {
      const r = e.rig?.root; if (!r || e.removeMe) { this.flinching.delete(e); continue; }
      e._flinch -= dt; e._pop -= dt;
      const f = Math.max(0, e._flinch), p = Math.max(0, e._pop);
      r.rotation.x = -Math.sin(Math.min(1, f / 0.22) * Math.PI) * (e.isBoss ? 0.08 : 0.3);
      const b = e._baseScale || 1, sq = p * 0.5; r.scale.set(b * (1 + sq), b * (1 - sq), b * (1 + sq));
      if (f <= 0 && p <= 0) { r.rotation.x = 0; r.scale.setScalar(b); this.flinching.delete(e); }
    }
  }
}
