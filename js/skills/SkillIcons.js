import { ELEMENTS } from './Elements.js';
import { hexToCss } from '../core/utils.js';

// Procedural 2D sigil icons: element gradient + form pictogram + modifier pips + element glyph.
const cache = new Map();

function pictogram(c, form, s, col) {
  c.save();
  c.translate(s / 2, s / 2);
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = s * 0.06; c.lineCap = 'round'; c.shadowColor = col; c.shadowBlur = s * 0.15;
  const r = s * 0.3;
  c.beginPath();
  switch (form) {
    case 'arc': c.arc(-r * 0.3, 0, r, -1.1, 1.1); c.stroke(); c.beginPath(); c.arc(-r * 0.55, 0, r * 0.75, -0.9, 0.9); c.stroke(); break;
    case 'beam': c.lineWidth = s * 0.12; c.moveTo(-r, r); c.lineTo(r, -r); c.stroke(); c.lineWidth = s * 0.03; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(-r, r); c.lineTo(r, -r); c.stroke(); break;
    case 'meteor': c.arc(r * 0.3, r * 0.3, r * 0.45, 0, 7); c.fill(); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(r * 0.0 - i * 4, r * 0.0 - i * 2); c.lineTo(-r - i * 3, -r + i * 5); c.stroke(); } break;
    case 'domain': c.arc(0, r * 0.4, r * 1.05, Math.PI, 0); c.stroke(); c.beginPath(); c.ellipse(0, r * 0.4, r * 1.05, r * 0.3, 0, 0, 7); c.stroke(); break;
    case 'summon': c.arc(0, -r * 0.45, r * 0.3, 0, 7); c.fill(); c.beginPath(); c.moveTo(-r * 0.55, r); c.lineTo(0, -r * 0.1); c.lineTo(r * 0.55, r); c.closePath(); c.fill(); break;
    case 'blink': for (let i = 0; i < 3; i++) { c.globalAlpha = 0.35 + i * 0.3; c.beginPath(); c.moveTo(-r + i * r * 0.5, -r * 0.6); c.lineTo(-r * 0.4 + i * r * 0.5, 0); c.lineTo(-r + i * r * 0.5, r * 0.6); c.stroke(); } break;
    case 'orbit': c.arc(0, 0, r * 0.85, 0, 7); c.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; c.beginPath(); c.arc(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, s * 0.06, 0, 7); c.fill(); } break;
    case 'barrage': for (let i = 0; i < 5; i++) { const y = (i - 2) * r * 0.42; c.beginPath(); c.moveTo(-r, y * 0.6); c.lineTo(r * 0.4, y); c.stroke(); c.beginPath(); c.arc(r * 0.6, y, s * 0.05, 0, 7); c.fill(); } break;
    case 'barrier': for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = (i - 1) * r * 0.65 + (j % 2) * r * 0.33, y = (j - 0.5) * r * 0.75; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.lineTo(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32); } c.closePath(); c.stroke(); } break;
    case 'nova': for (let i = 1; i <= 3; i++) { c.globalAlpha = 1.1 - i * 0.28; c.beginPath(); c.arc(0, 0, r * i * 0.36, 0, 7); c.stroke(); } break;
    case 'chain': c.moveTo(-r, -r * 0.7); c.lineTo(-r * 0.3, r * 0.1); c.lineTo(-r * 0.1, -r * 0.4); c.lineTo(r * 0.4, r * 0.4); c.lineTo(r * 0.5, -r * 0.1); c.lineTo(r, r * 0.7); c.stroke(); break;
    case 'singularity': c.fillStyle = '#000'; c.arc(0, 0, r * 0.45, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, 0, r * 1.05, r * 0.38, -0.4, 0, 7); c.stroke(); break;
    default: c.arc(0, 0, r, 0, 7); c.stroke();
  }
  c.restore();
}

export function drawSkillIcon(canvas, skill, size = 64) {
  if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
  const c = canvas.getContext('2d');
  if (!skill) { c.clearRect(0, 0, size, size); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, 0, size, size); return; }
  const key = skill.id + '|' + size;
  if (cache.has(key)) { c.clearRect(0, 0, size, size); c.drawImage(cache.get(key), 0, 0); return; }
  const off = document.createElement('canvas'); off.width = off.height = size;
  const o = off.getContext('2d');
  const E = ELEMENTS[skill.element];
  const c1 = hexToCss(E.color), c2 = hexToCss(E.color2);
  const g = o.createRadialGradient(size * 0.5, size * 0.45, size * 0.05, size * 0.5, size * 0.5, size * 0.75);
  g.addColorStop(0, c1); g.addColorStop(0.55, '#140a2a'); g.addColorStop(1, '#05020c');
  o.fillStyle = g; o.fillRect(0, 0, size, size);
  // rune ring
  o.strokeStyle = c2; o.globalAlpha = 0.35; o.lineWidth = 1;
  o.beginPath(); o.arc(size / 2, size / 2, size * 0.44, 0, 7); o.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; o.beginPath(); o.moveTo(size / 2 + Math.cos(a) * size * 0.4, size / 2 + Math.sin(a) * size * 0.4); o.lineTo(size / 2 + Math.cos(a) * size * 0.46, size / 2 + Math.sin(a) * size * 0.46); o.stroke(); }
  o.globalAlpha = 0.22; o.fillStyle = c2; o.font = `900 ${size * 0.62}px serif`; o.textAlign = 'center'; o.textBaseline = 'middle';
  o.fillText(E.glyph, size / 2, size / 2 + size * 0.04);
  o.globalAlpha = 1;
  pictogram(o, skill.form, size, skill.unique ? '#fff' : c2);
  if (skill.unique) {
    o.strokeStyle = '#ffd36a'; o.lineWidth = size * 0.05; o.strokeRect(1, 1, size - 2, size - 2);
    o.fillStyle = '#ffd36a'; o.font = `900 ${size * 0.2}px sans-serif`; o.textAlign = 'right'; o.textBaseline = 'bottom'; o.fillText('★', size - 3, size - 1);
  } else {
    const rc = { common: '#c8c8d8', rare: '#4db8ff', epic: '#c070ff', legendary: '#ffb340' }[skill.rarity];
    o.fillStyle = rc; o.fillRect(0, size - size * 0.07, size, size * 0.07);
    // modifier pip
    o.fillStyle = 'rgba(0,0,0,.6)'; o.beginPath(); o.arc(size * 0.82, size * 0.18, size * 0.13, 0, 7); o.fill();
    o.fillStyle = '#fff'; o.font = `800 ${size * 0.14}px sans-serif`; o.textAlign = 'center'; o.textBaseline = 'middle';
    const mk = { homing: '➹', multicast: '×3', lifesteal: '♥', timeslow: '◷', shatter: '✖', split: '⁂', piercing: '➤', colossal: '⬆' }[skill.mods[0]] || '';
    o.fillText(mk, size * 0.82, size * 0.19);
  }
  cache.set(key, off);
  c.clearRect(0, 0, size, size); c.drawImage(off, 0, 0);
}
