import { HUD } from './HUD.js';
import { TouchControls } from './TouchControls.js';
import { CharacterCreator } from './CharacterCreator.js';
import { Grimoire } from './Grimoire.js';
import { Menu } from './Menu.js';
import { CreativePanel } from './CreativePanel.js';
import { Dialog } from './Window.js';
import { InventoryUI } from './InventoryUI.js';
import { GuildUI } from './GuildUI.js';
import { PartyUI } from './PartyUI.js';
import { KingdomUI } from './KingdomUI.js';
import { WorldMap } from './WorldMap.js';
import { TournamentUI, DivineUI } from './ArenaDivineUI.js';

// Coordinates screens and game modes ('title' | 'creator' | 'play' | 'paused').
export class UIManager {
  constructor(game) {
    this.game = game;
    this.hud = new HUD(game);
    this.touch = new TouchControls(game);
    this.creator = new CharacterCreator(game);
    this.grimoire = new Grimoire(game);
    this.menu = new Menu(game);
    this.creative = new CreativePanel(game);
    this.dialog = new Dialog(game);
    this.inventory = new InventoryUI(game);
    this.guild = new GuildUI(game);
    this.party = new PartyUI(game);
    this.kingdom = new KingdomUI(game);
    this.map = new WorldMap(game);
    this.tournament = new TournamentUI(game);
    this.divine = new DivineUI(game);
    this.windows = [this.inventory, this.guild, this.party, this.kingdom, this.map, this.dialog, this.tournament, this.divine];
  }
  openWin(w, ...args) { this.closeOverlays(); this.pauseMode(); w.open(...args); }
  openInventory(tab = 'bag', ctx) { this.openWin(this.inventory, tab, ctx); }
  openGuild(tab = 'board') { this.openWin(this.guild, tab); }
  openParty(tab = 'party') { this.openWin(this.party, tab); }
  openKingdom(tab = 'overview') { this.openWin(this.kingdom, tab); }
  openMap(travel = false) { this.openWin(this.map, travel); }
  openTournament(tab = 'duel') { this.openWin(this.tournament, tab); }
  openDivine(tab = 'rebirth') { this.openWin(this.divine, tab); }
  action(a) {
    const g = this.game;
    g.audio.init();
    if (a === 'menu') this.openMenu();
    else if (a === 'grimoire') this.openGrimoire();
    else if (a === 'creator') this.openCreator(false);
    else if (a === 'creative') this.creative.toggle();
    else if (a === 'map') this.openMap();
    else if (a === 'bag') this.openInventory();
    else if (a === 'guild') this.openGuild('active');
    else if (a === 'party') this.openParty();
    else if (a === 'kingdom') this.openKingdom();
    else if (a === 'mute') { const m = g.audio.toggleMute(); this.hud.toast(m ? '🔇 Sound muted' : '🔊 Sound on'); }
  }
  pauseMode(mode = 'paused') {
    const g = this.game;
    g.mode = mode;
    g.input.releaseLock();
    this.hud.setVisible(mode === 'paused');
    this.touch.setVisible(false);
  }
  openMenu() { this.closeOverlays(); this.pauseMode(); this.menu.open(); }
  openGrimoire() { this.closeOverlays(); this.pauseMode(); this.grimoire.open(); }
  openCreator(isNew) {
    this.closeOverlays();
    this.pauseMode('creator');
    this.hud.setVisible(false);
    this.game.rig.mode = 'showcase';
    this.game.rig.showcaseAngle = 0;
    this.game.rig.showcaseOffset = window.innerWidth > window.innerHeight ? (window.innerWidth > 860 ? -1.0 : -1.35) : 0;
    this.creator.open(isNew);
  }
  closeOverlays() { this.menu.close(); this.grimoire.close(); this.creator.close(); for (const w of this.windows || []) w.close(); }
  closeAll() {
    this.closeOverlays();
    this.game.startPlay();
  }
  anyOpen() { return this.menu.isOpen() || this.grimoire.isOpen() || !this.creator.root.classList.contains('hidden') || this.windows.some((w) => w.isOpen()); }
}
