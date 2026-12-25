import { el } from '../core/utils.js';

// In-game replacement for confirm() / alert(): browsers can block those inside an embedded frame
// (game portals run games in one), which would silently cancel loading, importing or overwriting a save.
export function ask(text, { yes = 'OK', no = 'Cancel', danger = false } = {}) {
  return new Promise((done) => {
    const root = el('div', 'overlay ask', `<div class="panel ask-panel"><div class="ask-text"></div><div class="row">${no ? '<button class="btn" data-n></button>' : ''}<button class="btn ${danger ? 'danger' : 'primary'}" data-y></button></div></div>`);
    root.querySelector('.ask-text').textContent = text;
    root.querySelector('[data-y]').textContent = yes; if (no) root.querySelector('[data-n]').textContent = no;
    const end = (v) => { root.remove(); window.removeEventListener('keydown', key, true); done(v); };
    const key = (e) => { if (e.code === 'Escape') { e.stopPropagation(); end(!no); } };
    root.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('[data-y]')) end(true); else if (e.target.closest('[data-n]')) end(false); });
    window.addEventListener('keydown', key, true);
    document.getElementById('ui-root').appendChild(root);
    root.querySelector('[data-y]').focus();
  });
}
export const tell = (text) => ask(text, { no: '' });
