import { Window } from './Window.js';
import { COMPANIONS, BOND_TITLES, PET_INFO } from '../character/Companions.js';
import { ELEMENTS } from '../skills/Elements.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { REGIONS, regionAt } from '../world/Regions.js';
import { hexToCss } from '../core/utils.js';

export class PartyUI extends Window {
  constructor(game) { super(game, '👥 Party, Companions & Stable', [['party', '⚔ Companions'], ['stable', '🐉 Pets & Mounts']]); }
  renderBody(B) {
    const P = this.game.party, d = P.d;
    this.extra.innerHTML = `<span class="muted">Active party: ${d.active.length}/3</span>`;
    if (this.tab === 'party') {
      B.innerHTML = `<div class="cards">${Object.entries(COMPANIONS).map(([k, C]) => {
        const rec = d.recruited[k];
        const active = d.active.includes(k);
        const loc = REGIONS[regionAt(C.x, C.z)]?.short || 'the Wilds';
        const bond = rec?.bond || 0;
        return `<div class="card ${rec ? '' : 'dim'}" style="border-color:${hexToCss(ELEMENTS[C.element].color)}55">
          <div class="t" style="color:${hexToCss(ELEMENTS[C.element].color)}">${C.name}</div>
          <div class="s">${C.title} · ${C.cls} · ${ELEMENTS[C.element].name}</div>
          <div class="s">${C.story}</div>
          ${rec ? `<div class="s">💞 Bond ${bond}/10 — ${BOND_TITLES[bond]} ${bond >= 5 ? `· Ultimate: <b>${SKILL_MAP.get(C.ult)?.name}</b>` : '· Ultimate unlocks at Bond 5'}</div>
            <div class="mini-bar"><i style="width:${bond * 10}%"></i></div>
            <div class="row"><button class="btn small ${active ? 'on' : 'primary'}" data-act="${k}">${active ? '✔ In Party' : '+ Add to Party'}</button><button class="btn small" data-gift="${k}">🎁 Gift (150g)</button></div>`
          : `<div class="s">📍 Found in ${loc} · ${P.reqText(k)}</div>`}
        </div>`;
      }).join('')}</div>`;
      this.on('[data-act]', 'click', (n) => { const k = n.dataset.act; P.setActive(k, !d.active.includes(k)); this.render(); });
      this.on('[data-gift]', 'click', (n) => { P.gift(n.dataset.gift); this.render(); });
    } else {
      B.innerHTML = `<div class="muted" style="margin-bottom:8px">Weaken a tameable beast (Slime, Dire Wolf, Griffin, Wyvern, Golem, Behemoth, Dragon) below ~35% HP (bosses 18%), then press <b>F</b> / Interact. Taming Charms add +35% success. Press <b>Shift+H</b> (or tap <b>RIDE</b>) to ride your selected mount.</div>
        <div class="cards">${d.pets.map((p) => {
          const I = PET_INFO[p.type];
          return `<div class="card"><div class="t">${I.icon} ${p.name}</div><div class="s">${I.kind === 'pet' ? 'Battle pet' : I.kind === 'fly' ? `Flying mount (speed ×${I.speed})` : `Ground mount (speed ×${I.speed})`}</div>
            <div class="row"><button class="btn small ${d.activePet === p.id ? 'on' : ''}" data-pet="${p.id}">${d.activePet === p.id ? '✔ Active Pet' : 'Set Active Pet'}</button>
            ${I.kind !== 'pet' ? `<button class="btn small ${d.mount === p.id ? 'on' : ''}" data-mount="${p.id}">${d.mount === p.id ? '✔ Mount' : 'Set as Mount'}</button>` : ''}
            <button class="btn small danger" data-free="${p.id}">Release</button></div></div>`;
        }).join('') || '<div class="muted">No tamed creatures yet.</div>'}</div>`;
      this.on('[data-pet]', 'click', (n) => { d.activePet = d.activePet === n.dataset.pet ? null : n.dataset.pet; P.sync(); this.render(); });
      this.on('[data-mount]', 'click', (n) => { d.mount = n.dataset.mount; if (this.game.player.mounted) this.game.player.toggleMount(); this.render(); });
      this.on('[data-free]', 'click', (n) => { d.pets = d.pets.filter((p) => p.id !== n.dataset.free); if (d.activePet === n.dataset.free) d.activePet = null; if (d.mount === n.dataset.free) d.mount = null; P.sync(); this.render(); });
    }
  }
}
