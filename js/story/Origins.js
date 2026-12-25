import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { ORIGINS } from '../expansion/Expansion.js';
import { NPC } from '../world/Allies.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import { makeGear, WEAPON_TYPES } from '../economy/Items.js';
import { CLASSES } from '../character/CharacterData.js';
import { HEROINES } from './HeroineData.js';

// ================================================================================================
// Polish Patch 7.5 · Five Isekai Origins with bespoke opening scenes.
//   👑 Royal Capital Summoning — glowing circle in Aurelia's throne room; King Aldric & Seraphina.
//   🏰 Noble Reincarnation     — your estate beside the castle; your steward, crest & inheritance.
//   🌲 Wilderness Drop         — fall out of a rift at an ancient forest shrine; a survival kit.
//   😈 Demon Continent Exile   — a dark altar on the Netheris border; a hooded Lilith's warning.
//   ✨ Celestia's Divine Summoning (new) — the goddess's own shrine, her blessing and Guild Pass,
//     then a teleport to Aurelia's gates.
// The intro plays once, right after the Character Creator, as a short paged cutscene.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const CELESTIA_ORIGIN = {
  icon: '✨', name: 'Celestia\'s Divine Summoning', x: -40, z: -30, gold: 150,
  desc: 'Summoned personally by Goddess Celestia in the Interdimensional Shrine. +15% Mana & Skill Regen, +25 Celestia Affection, and a Divine Guild Pass.',
};

export class Origins {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.temp = [];
    ORIGINS.celestia = ORIGINS.celestia || CELESTIA_ORIGIN;
    if (game.state.hasSave && exp.d.introDone === undefined) exp.d.introDone = true;   // worlds from before this patch skip the new intro   // 5th card in New World Setup (registered here: Expansion ↔ Origins import cycle)
    const ap = exp.applyOrigin.bind(exp);
    exp.applyOrigin = () => { const fresh = !exp.d.originDone && !game.state.hasSave; ap(); if (fresh) this.place(); };
    exp.originIntro = () => this.play();
    // Celestia's blessing: +15% mana regen and +15% skill recovery
    const pl = game.player, rc = pl.recalc.bind(pl);
    pl.recalc = (fill) => { rc(fill); if (exp.setup.origin === 'celestia') { pl.passive.regenMul = (pl.passive.regenMul || 0) + 0.15; pl.passive.cdr = Math.min(0.6, (pl.passive.cdr || 0) + 0.13); } };
  }
  get origin() { return this.exp.setup.origin; }
  get done() { return !!this.exp.d.introDone; }

  // ---------------------------------------------------------------------------------------------
  // exact opening locations
  spot() {
    const g = this.game, o = this.origin, B = g.builder;
    if (o === 'royal' && B.throne) {
      const hall = B.placed.find((p) => p.type === 'throneHall'), T = B.throne;
      const x = T.x + ((hall?.x ?? T.x) - T.x) * 0.55, z = T.z + ((hall?.z ?? T.z) - T.z) * 0.55;
      return { x, z, y: T.y - 2.2, face: Math.atan2(T.x - x, T.z - z) };
    }
    if (o === 'celestia') { const p = this.exp.fates?.spot('celestia') || V3(-40, 0, -30); return { x: p.x, z: p.z + 4.5, face: Math.PI }; }
    const O = ORIGINS[o]; if (!O) return null;
    return { x: O.x, z: O.z, face: Math.atan2(-O.x, -O.z) };
  }
  place() {
    const g = this.game, S = this.spot(); if (!S) return;
    if (this.origin === 'royal') { const cl = this.exp.cityLife?.d; if (cl) { cl.pass = cl.pass || {}; cl.pass.royal = true; } }   // guest of the Crown: the Royal Ward lets you in
    const pl = g.player, y = S.y ?? g.world.getHeight(S.x, S.z);
    pl.pos.set(S.x, y + 0.2, S.z); pl.facing = S.face; g.rig.snapBehind(pl.facing);
  }
  prop(kind, at) {
    const { part, UNIT, bake } = MeshKit, m = MeshKit.root();
    if (kind === 'shrine') {
      part(m, UNIT.box, 0x7a8a6a, 0, 0.25, 0, 4.2, 0.5, 4.2); for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) part(m, UNIT.box, 0x8a9a7a, x, 1.8, z, 0.5, 3.2, 0.5);
      part(m, UNIT.box, 0x6a4030, 0, 3.6, 0, 4.6, 0.35, 4.6); part(m, UNIT.oct, 0x80ffd0, 0, 1.2, 0, 0.35, 0.55, 0.35, { glow: true });
    } else {
      part(m, UNIT.box, 0x2a1a24, 0, 0.4, 0, 3.2, 0.8, 2.2); part(m, UNIT.box, 0x1a0a14, 0, 1.0, 0, 2.6, 0.4, 1.6);
      for (const s of [-1, 1]) { part(m, UNIT.cone, 0x3a1a2a, s * 1.8, 1.6, 0, 0.35, 3.2, 0.35); part(m, UNIT.oct, 0xff2040, s * 1.8, 3.4, 0, 0.25, 0.35, 0.25, { glow: true }); }
      part(m, UNIT.cyl, 0xff2040, 0, 1.22, 0, 0.9, 0.04, 0.9, { glow: true });
    }
    bake(m, false); MeshKit.texturize(m); m.position.copy(at); this.game.renderer.scene.add(m);
    return m;
  }
  npc(at, app, name) {
    const g = this.game, n = new NPC(g.world, at, 'villager', { static: true, app });
    n.name = name; n.custom = () => {}; g.world.add(n); this.temp.push(n); return n;
  }
  beside(dist, side = 0) { const pl = this.game.player, a = pl.facing + side; const x = pl.pos.x + Math.sin(a) * dist, z = pl.pos.z + Math.cos(a) * dist; return V3(x, this.game.world.getHeight(x, z, pl.pos.y + 1), z); }

  // ---------------------------------------------------------------------------------------------
  // paged cutscene
  scene(pages, end) {
    const g = this.game, D = g.ui.dialog;
    const show = (i) => {
      const P = pages[i]; if (!P) { g.ui.closeAll(); end?.(); return; }
      P.fx?.();
      const f = (t) => (this.exp.fates ? this.exp.fates.fmt(t) : t);
      D.show({ ...P.who, name: f(P.who.name) }, f(P.text), [{ label: i < pages.length - 1 ? 'Continue ▶' : (P.last || 'Begin the adventure ▶'), cls: 'primary', fn: () => show(i + 1) }]);
    };
    show(0);
  }
  // PLAY on the title screen: the same summoning and royal gifts as below, but the hero starts at the training
  // meadow outside Aurelia's gate with a first fight in sight instead of a five-page audience.
  quick(F, cls) {
    const g = this.game, pl = g.player, M = this.exp.guide.meadow();
    this.exp.guide.begin(false);
    const wsub = WEAPON_TYPES[cls?.weapon] ? cls.weapon : 'sword', w = makeGear('weapon', wsub, 1, {}), a = makeGear('armor', 'chest', 1, {});
    for (const it of [w, a]) { g.inventory.addGear(it, true); g.inventory.equip(it.uid); }
    g.inventory.add('potion_hp', 3, true);
    if (F) F.d.h.seraphina.met = true;
    this.place();                                                       // royal guest pass
    if (M) {
      const RU = this.exp.rules; RU.d.visitor[M.city.key] = RU.clock + 3600; RU.setPortcullis(M.city, true);   // the Crown's guest may walk in and out of the capital
      pl.pos.copy(M.at); pl.facing = M.face; pl.vel?.set(0, 0, 0); g.rig.snapBehind(pl.facing); g.party?.teleportAll?.(pl.pos);
      this.exp.guide.spawnDummies(M.mobs);
    }
    g.fx.ring(pl.pos, 0xffd36a, 7, 1.2); g.fx.pillar(pl.pos, 0xffd36a, 2.5, 40, 1.4);
    this.exp.banner('✨ SUMMONED TO ASTRAEA', 'THE MEADOWS OF AURELIA', '#ffd36a');
    g.state.save({ world: { x: pl.pos.x, z: pl.pos.z, time: g.sky.time } });
  }
  play() {
    const g = this.game, pl = g.player, o = this.origin, F = this.exp.fates, cls = CLASSES[pl.profile.classId];
    if (this.done || !ORIGINS[o]) return;
    this.exp.d.introDone = true;
    this.exp.guide?.begin(['royal', 'noble', 'celestia'].includes(o));
    if (this.exp.setup.quick && o === 'royal') return this.quick(F, cls);
    this.place();
    const ring = (c, r = 6) => { g.fx.ring(pl.pos, c, r, 1.2); g.fx.pillar(pl.pos, c, 2.5, 40, 1.4); g.particles.burst({ pos: pl.pos.clone().setY(pl.pos.y + 1), count: 40, color: c, color2: 0xffffff, speed: 6, up: 6, life: 1.2, size: 0.6, shape: 1 }); };
    const gear = (sub) => { const w = makeGear('weapon', sub, 1, {}); g.inventory.addGear(w, true); if (!g.inventory.d.equip.weapon) g.inventory.equip(w.uid); return w; };
    const wsub = WEAPON_TYPES[cls?.weapon] ? cls.weapon : 'sword';   // Task 6: every class (Bow, Hammer, Staff…) starts with its own weapon
    const banner = (t, s, c) => this.exp.banner(t, s, c);
    g.audio?.play('domain', { element: 'holy', dur: 2 });
    switch (o) {
      case 'royal': {
        ring(0xffd36a, 7); banner('👑 ROYAL CAPITAL SUMMONING', 'THE THRONE ROOM OF AURELIA', '#ffd36a');
        const S = HEROINES.seraphina, sera = this.npc(this.beside(4, 0.9), S.app, 'Crown Princess Seraphina');
        sera.facing = Math.atan2(pl.pos.x - sera.pos.x, pl.pos.z - sera.pos.z);
        const king = { name: 'King Aldric IV', sub: 'Sovereign of Aurelia', icon: '👑' }, sw = { name: 'Crown Princess Seraphina', sub: 'Heir to the Throne of Aurelia', icon: '👑' };
        this.scene([
          { who: { name: 'The Summoning Circle', sub: 'Aurelia · Royal Throne Room', icon: '✨' }, text: 'Light folds around you. Marble beneath your feet, banners of gold and crimson overhead, and a hundred courtiers falling silent as the summoning circle fades.' },
          { who: king, text: 'It worked… The prophecy spoke true. Welcome, otherworlder — welcome, <b>{hero}</b>. You stand in the throne room of Aurelia, and our kingdom is in your debt before you have even drawn breath.' },
          { who: king, text: 'Astraea is in crisis. The Demon King stirs in Netheris, Red Gates tear open across the land, and the Four Gods watch in silence. We need a hero who can grow faster than any of us ever could.' },
          { who: sw, text: 'Father exaggerates nothing, {hero}. But a hero without a name in this world is just a stranger with a sword. Register at the <b>Adventurer\'s Guild</b> in the Grand Plaza — your Guild Badge opens every city gate and every quest board.' },
          { who: king, text: `Take these as the Crown's first gift: a ${makeGear('weapon', wsub, 1, {}).name.replace(/^.*? /, '')} from the royal armoury, travelling armour, and <b>${ORIGINS.royal.gold} gold</b>. Go — Aurelia will be watching.`, fx: () => { gear(wsub); g.inventory.addGear(makeGear('armor', 'chest', 1, {}), true); g.inventory.add('potion_hp', 3, true); g.audio?.play('coin'); }, last: 'Kneel, then rise as a hero ▶' },
        ], () => { F && (F.d.h.seraphina.met = true); setTimeout(() => { sera.removeMe = true; }, 60000); });
        break;
      }
      case 'noble': {
        ring(0xc8a0ff, 4); banner('🏰 NOBLE REINCARNATION', 'YOUR ESTATE BESIDE AURELIA CASTLE', '#c8a0ff');
        const st = this.npc(this.beside(3), { race: 'human', armor: 'casual', armorColor: '#1a1a24', trimColor: '#e8c060', hairStyle: 'short', hairColor: '#c8c8d8', cape: 'none', weapon: 'none' }, 'Steward Albrecht');
        st.facing = Math.atan2(pl.pos.x - st.pos.x, pl.pos.z - st.pos.z);
        const who = { name: 'Steward Albrecht', sub: 'Loyal steward of your house', icon: '🎩' };
        this.scene([
          { who: { name: 'A Second Life', sub: 'Minor noble estate · Aurelia', icon: '🏰' }, text: 'You wake in a canopy bed that is not yours… and yet it is. Memories of another world tangle with the memories of the young heir of a minor noble house.' },
          { who, text: 'Young master {hero}! Thank the goddess — the fever has broken. You have been asleep for three days. Your late father\'s affairs could not wait any longer.' },
          { who, text: 'Aurelia\'s court is a nest of vipers. House <b>Vane</b> covets our lands, House <b>Lumina</b> plays the saint, and House <b>Draven</b> buys loyalty with blood. A noble who cannot hold a sword or a ledger is soon a noble without a house.' },
          { who, text: `Your inheritance: <b>${ORIGINS.noble.gold.toLocaleString()} gold</b>, and the <b>Noble Crest</b> of our house — show it at the Noble Ward gates and to any city guard. I would also suggest the Adventurer's Guild. Even heirs need a reputation of their own.`, fx: () => { const cl = this.exp.cityLife?.d; if (cl) { cl.pass = cl.pass || {}; cl.pass.noble = true; } if (this.exp.rules) this.exp.rules.d.access.aurelia = true; gear(wsub); g.audio?.play('coin'); }, last: 'Take up the family name ▶' },
        ], () => setTimeout(() => { st.removeMe = true; }, 60000));
        break;
      }
      case 'wilderness': {
        const at = this.beside(5); this.prop('shrine', at);
        g.fx.pillar(pl.pos, 0x9a60ff, 4, 60, 1.8); g.rig.addShake(0.7); banner('🌲 WILDERNESS DROP', 'A RIFT TEARS OPEN ABOVE AN ANCIENT FOREST SHRINE', '#7affc8');
        const me = { name: '{hero}', sub: 'Inner monologue', icon: '💭' };
        this.scene([
          { who: { name: 'The Rift', sub: 'Somewhere between the kingdoms', icon: '🌀' }, text: 'The sky splits like glass. You fall — through branches, through mist — and slam into the moss beside a crumbling stone shrine. Above you, the dimensional rift seals itself shut.' },
          { who: me, text: 'No king. No goddess. No welcome party. Just trees taller than buildings, and something howling far away… Okay. Breathe. First rule of survival: check what you have.' },
          { who: me, text: 'A satchel in the shrine\'s alcove — left by some pilgrim? Healing potions, mana draughts, rations… and an old but sharp weapon. Someone up there has a sense of humour.', fx: () => { g.inventory.add('potion_mp', 3, true); g.inventory.add('potion_hp', 2, true); gear(wsub); g.audio?.play('coin'); } },
          { who: me, text: 'Smoke on the horizon means people. Roads mean towns. Towns mean a Guild — and a Guild means work. The wilds won\'t wait for me to be ready.', last: 'Survive ▶' },
        ]);
        break;
      }
      case 'demon': {
        const at = this.beside(4, Math.PI); this.prop('altar', at);
        g.fx.pillar(pl.pos, 0xff2040, 3, 50, 1.6); banner('😈 DEMON CONTINENT EXILE', 'A DARK ALTAR ON THE BORDERS OF NETHERIS', '#ff4060');
        const L = HEROINES.lilith, lil = this.npc(this.beside(4, 0.6), { ...L.app, cape: 'long', capeColor: '#14080e', armorColor: '#14080e', wings: 'none' }, 'Hooded Stranger');
        lil.facing = Math.atan2(pl.pos.x - lil.pos.x, pl.pos.z - lil.pos.z);
        const who = { name: 'Hooded Stranger', sub: 'Crimson eyes beneath the hood', icon: '🧥' };
        this.scene([
          { who: { name: 'Exile', sub: 'Netheris border · Blood Moon sky', icon: '🩸' }, text: 'Chains clatter off your wrists as you wake on a cold obsidian altar. The sky is the colour of a bruise. Whoever summoned you here did not want you found.' },
          { who, text: 'Ara~ the altar actually spat out something alive. Listen closely, otherworlder {hero}, because I am only saying this once: at night, the fiends of Netheris hunt by the scent of fear. Don\'t smell like fear.' },
          { who, text: 'Here — a blade. Don\'t ask where I got it. And don\'t ask who I am. If you live long enough, perhaps you\'ll find out.', fx: () => { gear(wsub); g.audio?.play('coin'); } },
          { who, text: 'Ah. Torches on the ridge — the border guard. Run west, toward the human lands. …Try not to die. It would bore me.', fx: () => { g.particles.burst({ pos: lil.pos.clone().setY(lil.pos.y + 1), count: 40, color: 0x2a0a2a, color2: 0xc060ff, speed: 6, life: 0.8, size: 0.8 }); lil.removeMe = true; if (F) F.d.flags.hoodedLilith = true; }, last: 'Run ▶' },
        ], () => {
          for (let i = 0; i < 2; i++) { const p = this.beside(30, Math.PI + (i - 0.5) * 0.8), e = g.spawner.spawnEnemy('goblin', p, 1); if (e) { e.name = 'Netheris Border Scout'; e.target = pl; } }
          bus.emit('toast', { text: '🔥 Border scouts are coming — fight or flee west!', color: '#ff8090' });
        });
        break;
      }
      case 'celestia': {
        ring(0xffffff, 6); banner('✨ CELESTIA\'S DIVINE SUMMONING', 'THE INTERDIMENSIONAL SHRINE', '#ffffff');
        const who = { name: 'Celestia, the Summoning Goddess', sub: 'Interdimensional Shrine', icon: '✨' };
        this.scene([
          { who: { name: 'Between Worlds', sub: 'The Interdimensional Shrine', icon: '🌌' }, text: 'Stars spin beneath a floor of white marble. A golden circle hums under your feet, and a woman with wings of light lowers a cup of tea — then hurriedly hides it behind her back.' },
          { who, text: 'Welcome, {hero}. I am Celestia, who drew your soul across the void. Of all the souls I could have chosen… I chose you. Personally. Do you understand how rare that is?' },
          { who, text: 'Astraea is a world of branching fates. Demon Kings, dragons, gods — and many hearts that will cling to you. Every choice you make grows a new branch on the Tree of Fates. And when a branch ends… come back to me.' },
          { who, text: 'Take my <b>blessing</b> — your mana and skills will recover 15% faster — and this <b>Divine Guild Pass</b>. No gate in any kingdom will bar you. Oh — and a weapon fit for your calling.', fx: () => {
            gear(wsub); pl.recalc(false);
            const R = this.exp.rules; if (R) for (const C of R.cities) R.d.access[C.key] = true;
            if (F) { const s = F.d.h.celestia; s.met = true; s.aff = Math.min(100, s.aff + 25); }
            g.fx.pillar(pl.pos, 0xffd36a, 2, 30, 1.2); g.audio?.play('levelup');
          } },
          { who, text: 'Now go. I will send you to the gates of Aurelia. …And {hero}? Visit sometimes. Bring snacks. That is a divine command.', last: 'Step through the light ▶' },
        ], () => {
          const R = this.exp.rules, A = R?.cities.find((c) => c.key === 'aurelia');
          if (A) { const G = A.gates.reduce((a, b) => (Math.abs(b.a + 2) < Math.abs(a.a + 2) ? b : a)), x = A.x + Math.cos(G.a) * (A.R + 8), z = A.z + Math.sin(G.a) * (A.R + 8); g.fx.pillar(pl.pos, 0xffffff, 2, 40, 1); pl.pos.set(x, g.world.getHeight(x, z) + 0.5, z); pl.facing = Math.atan2(A.x - x, A.z - z); g.rig.snapBehind(pl.facing); g.party?.teleportAll(pl.pos); g.fx.pillar(pl.pos, 0xffffff, 2, 40, 1); }
          bus.emit('toast', { text: '✨ Celestia\'s blessing: +15% Mana & Skill Regen · Divine Guild Pass (every gate opens)', cls: 'levelup' });
        });
        break;
      }
      default: break;
    }
    this.exp.fates?.ep({ royal: 'Summoned to the Throne Room of Aurelia', noble: 'The Heir Who Remembered Another World', wilderness: 'Fallen from the Rift', demon: 'Exile at the Dark Altar', celestia: 'Chosen by the Goddess Herself' }[o], 'Origin Arc', ORIGINS[o].name);
    g.state.save();
  }
  update() {
    // temporary intro NPCs leave once you walk away
    const p = this.game.player.pos;
    this.temp = this.temp.filter((n) => { if (n.removeMe) return false; if (n.pos.distanceTo(p) > 60) { n.removeMe = true; return false; } return true; });
  }
}
