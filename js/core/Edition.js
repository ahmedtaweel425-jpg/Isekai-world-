// ================================================================================================
// Dual Edition profiles. Both share the same saves, continents, buildings, ships and quests —
// they only change how the world is rendered.
//   ?edition=pc      → PC Ultra Shader Edition
//   ?edition=mobile  → Mobile Lite Edition
// Without a URL choice the last picked edition is used, otherwise it is auto-detected.
// ================================================================================================
export const EDITIONS = {
  pc: {
    key: 'pc', icon: '🖥', name: 'PC Ultra Shader Edition',
    desc: '4096 px soft golden shadows, god-rays, reflective animated water, cinematic Bloom, metallic reflections, 1024 px maps, max draw distance, 40,000 swaying grass blades, WASD + mouse-look.',
    tier: 'god', dprCap: 2.0, overlay: { grassField: 40000 },
  },
  mobile: {
    key: 'mobile', icon: '📱', name: 'Mobile Lite Edition',
    desc: 'Smooth 60 fps: no heavy shadows, Bloom or water reflections; fast anime rim lighting, 512 px mipmapped textures, tighter fog, 75% lighter foliage & NPC draw calls.',
    tier: 'adventurer',
    // iPhones / iPads and low-memory phones can run out of graphics memory at high resolutions
    get dprCap() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || (navigator.deviceMemory || 8) <= 4 ? 1 : 1.5; },
    overlay: { shadows: false, bloom: false, shafts: false, water: 1, texRes: 512, fogFar: 300, props: 0.3, grass: 650, sway: 0, outline: false, archOutline: false, charDist: 42, npcMax: 2, propCull: [40, 70, 110], maxEnemies: 12, grassField: 0, terrainRes: 260 },
  },
};
const KEY = 'isekai-chronicles-settings-v1';
export function autoEdition() {
  const coarse = matchMedia('(pointer: coarse)').matches, ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  // Chromebooks and computers with 4 GB of memory or less start light too (it can be switched in Graphics)
  const weak = /CrOS/.test(navigator.userAgent) || (navigator.deviceMemory || 8) <= 4;
  return coarse || ua || weak ? 'mobile' : 'pc';
}
// Resolve at boot (before the renderer exists) and remember the choice in settings.
export function resolveEdition(settings) {
  let pick = null;
  try { pick = new URLSearchParams(location.search).get('edition'); } catch { /* ignore */ }
  if (pick !== 'pc' && pick !== 'mobile') pick = null;
  const prev = settings.edition;
  const ed = pick || prev || autoEdition();
  if (ed !== prev) {
    settings.edition = ed;
    settings.quality = EDITIONS[ed].tier;       // a new edition starts from its own graphics preset
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }
  return EDITIONS[ed];
}
export function switchEdition(game, key) {
  game.save?.();
  const s = game.state.settings; s.edition = key; s.quality = EDITIONS[key].tier; game.state.saveSettings();
  const u = new URL(location.href); u.searchParams.set('edition', key);
  if (game.state.hasSave && game.mode !== 'title') sessionStorage.setItem('isekai-continue', '1');
  location.href = u.toString();
}
