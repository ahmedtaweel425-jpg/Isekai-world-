# DEV NOTES — Chrono Sovereign: Shattered Fates (handoff for the next session)

> The game was renamed from "Isekai Chronicles" after Expansion 8. Internal save keys (`isekai-chronicles-*`) were kept on purpose so existing saves still load.

Read this first. It explains how the game is put together, how to test and deploy it, the conventions to keep, and what is still open. The owner doesn't write code and speaks Arabic. Reply in simple Arabic, and confirm in plain words what changed and what didn't.

## Basics
- A 3D anime isekai RPG in **Three.js r160** (bundled at `vendor/three.module.js`, with a CDN fallback). Plain ES modules, **no build step**. All models, textures and audio are procedural (code-generated); there are no asset files.
- `vendor/jsm/` holds the post-processing modules for Bloom (EffectComposer, UnrealBloomPass, OutputPass…), copied from the three@0.160.0 npm package.
- **Live:** https://ahmedtaweel425-jpg.github.io/Isekai-world-/ (GitHub Pages).
- **Deploy:** push to `main`. `.github/workflows/pages.yml` uses separate build and deploy jobs. If deploy fails with "No artifacts named github-pages", that's a GitHub glitch: push an empty commit and try again.
- Git identity used so far: `ahmedtaweel425-jpg` / `355379345+ahmedtaweel425-jpg@users.noreply.github.com`.

## How to test (headless Playwright)
- `python3 -m http.server 8765` in the repo root, then use Playwright with `?edition=mobile` (viewport 830×300, `hasTouch`, `isMobile`) or `?edition=pc` (960×540).
- **The PC edition is very slow in headless (no GPU).** Use `setDefaultTimeout(240000)` and trigger clicks through `page.evaluate(() => el.click())`.
- Start flow: `[data-t=setup]` → (optional `.ws-card[data-k=creative]`) → `[data-go]` → wait for `game.mode === 'creator'` → `[data-act=confirm]`.
- `window.game` exposes everything: `game.expansion.*`, `game.player`, `game.ui`, and so on.
- Check draw calls with `game.renderer.renderer.info.render.calls`. **Mobile Lite must stay under 250 while exploring.** Mobile Lite now caps neutral townsfolk + rival adventurers to the 3 nearest (`npcMax`, 0 during a nearby boss fight) and distance-culls small/medium MeshKit props (`propCull: [40, 70, 110]` m by size) in `Visuals.update`. Measured peak in the Aurelia plaza: ~235 (was ~365); Academy campus with all 7 heroine NPCs: ~216; after Expansion 5 (walls + gates) the plaza peaks at ~242 and a city gate at ~233; the Seraphina + Iris tragedy boss spawn: ~255. Multi-boss fights with a full party still peak around ~360 (each character is ~18–20 draw calls).

## Architecture
**Original core** (`main.js`, `World`, `Player`, `Landmarks`, `Kingdom`, `Guild`, `Bosses`, `Dungeon`…): 1.8 km map, 4 kingdoms plus the Frontier, 1,536 generated skills (`element:form:modifier`) plus `u_*` ultimates.

**Expansion layer: everything new hooks in from outside.** It's created in `js/expansion/Expansion.js` (constructed in `main.js` after the UI). It mostly works by **wrapping existing methods** (monkey-patching) rather than editing core files. Expansion owns:

| Module | What it does |
|---|---|
| `core/Progression.js` | Story "zero to hero": 1 skill at start, skill slots unlock at Lv 1/3/6/10, unregistered guild, kingdom at Lv 15 + Guild D |
| `core/GameState.js` | Separate Story / Creative saves (`SAVE_KEYS`), seeded `Math.random` from the world seed, extra save keys (`setup`, `expansion`). **Save fix:** saves carry `worldMode` + `version: SAVE_FORMAT (4)` + `savedAt`; manual slots are `isekai-chronicles-slot-{story|creative}-{1..3}`; pre-fix shared slots `isekai-chronicles-slot-{1..3}` are legacy (read-only except confirmed `loadLegacySlot`/`deleteLegacySlot`). `inspectJSON` validates without writing; `_writeCurrent` refuses other-mode data, needs `allowLegacy` for unknown mode, and backs up the replaced autosave to `isekai-chronicles-backup-{mode}`. `modeOf` never infers mode from `creative` (God Mode). Export: `{game:'chrono-sovereign', format, mode, exportedAt, data}`. **Task 2 validation:** `parseFile(obj)` accepts only (1) current exports: game must be `chrono-sovereign`, integer `format` 4..SAVE_FORMAT, `mode` story|creative, parseable `exportedAt`, `data.version` ≤ format, `data.worldMode` = mode if present; (2) pre-fix exports `{game:'isekai-chronicles', data}` with data.version ≤ 3 and no worldMode → legacy; (3) bare pre-fix saves (version ≤ 3, no worldMode) → legacy. A bare v4 object is refused as raw browser data. `checkData(d)` type-checks the fields read on load (profile keys vs `defaultProfile` types, progress level/xp/gold/skills, creative flags, world x/z (null ok)/time, EXTRA blocks are objects, inv items/gear/equip, party arrays, guild numbers); extra fields are allowed. Slots go through `checkData` too. `_writeCurrent` is all-or-nothing: if a write throws, the autosave and backup are restored |
| `core/Edition.js` | PC Ultra / Mobile Lite (`?edition=`). Sets the renderer `overlay` and `dprCap` |
| `ui/WorldSetup.js` | New World Setup wizard (mode, art style, graphics tier, origin, death law, threat, seed) |
| `engine/Renderer.js` | 5 named graphics tiers: mortal, adventurer, noble, sovereign, god (`QUALITY`, `normTier`) |
| `engine/Textures.js` | Procedural triplanar detail textures, shared uniforms `U`, material families (toon / pbr), terrain patterns, water ripples, rim light |
| `engine/Visuals.js` | 5 art styles, Bloom, sun shafts, water, PC grass field (40k blades), camera far plane follows fog, character draw distance |
| `character/RaceSystem.js` | 12 races including True Dragon tiers, half-breeds, racial evolution, moon frenzy, vampire sun/night |
| `character/ClassSystem.js` | 8 classes (+ronin, dragoon), Job Awakening (Lv 30/70), Dual-Class Fusion (Lv 50), Mana Core, magic circles; `ClassUI` (K) |
| `character/Squad.js` | Recruit residents (50+ friendship) as companions; Combo Ultimate |
| `expansion/Realms.js` | Sky Realm + Dragon Lord, Pantheon, 7-layer Abyss, Red Gates, warp gates |
| `world/Geography.js` | Organic straits splitting the core into continents, Aurelia river, ocean coasts, outer continents (Dragon Archipelago, Calamity) |
| `world/Planet.js` | Streams 256 m terrain chunks outside the core map; planet map; outer monsters; storms |
| `world/Voyage.js` | Ships and airships, harbors, warp network |
| `world/Townscape.js` | New buildings (scroll shop, tailor, auction, stables, inn, cottage, noble estates) + `findSpot` |
| `world/Cities.js` | Dense class-stratified cities (5 styles × 8 templates × 3 variants), no-twin layout, **InstancedMesh per variant**; braziers |
| `world/Residents.js` | Names/owners/roles for every building, nameplates, NPC routines, friendship, bespoke quests, discounts, clues. `extraOptions` hook chain |
| `world/CityLife.js` | Gated noble/royal wards, noble house rivalry (Vane/Lumina/Draven), pickpockets, carriages, Red Gate panic |
| `world/Factions.js` | Mage Tower / Holy Church / Shadow Syndicate, bounties, tavern rumours (Y) |
| `kingdom/Royal.js` | Royal Governance (O): rule styles, trials, espionage, vassals, marriage, war |
| `kingdom/Legion.js` | Legion siege battles (instanced armies, dragon riders, orders) |
| `economy/Artifacts.js` | 50 artifacts F–SSS, sources, effects, vault (L) |
| `world/CombatFeel.js` | Skill clash QTE, boss shield gauges, siege deploys to War Plains |
| `story/HeroineData.js` | Expansion 4 data: 8 heroines + Celestia (looks, surface/secret persona, 4 story stages, dark boss), Four Gods, endgame reactions. `{hero}` = player name |
| `core/LevelCap.js` | Expansion 4.5: `MAX_LEVEL` 1000 (wraps `state.xpToNext`), level stat curve (wraps `player.recalc` last), `LORE_LEVELS` (Demon King 820, Dragon Lord 960, HP mult `LORE_HP`), 50% gate `reqFor(lv)` inside the `spawner.spawnEnemy` wrapper (worldBoss/elite only, skipped inside dungeons — the Abyss gates at its entrance), red seal at the Demon King's lair |
| `story/Academy.js` | Expansion 4.5: Royal herald + invitation, campus (one baked MeshKit group NW of Aurelia), duels, tournament, 6 intrigue events, Sub-Vault (Lv 40 + Lv 200 seals), Shadow Guild (ops / suspicion), background story → siege (rescue / invade / neglect), 4 endings. State in `fate.flags.acad` (so regression rewinds it). Wraps `fates.addFam` (2× on campus), `fates.nodes`, `fates.epilogue`, `fates.canConclude`, `menu.open` |
| `world/WorldRules.js` | Expansion 5A: city walls (InstancedMesh per part per city from baked MeshKit pieces) + colliders, gates where ROADS cross the wall (min 2), `GateGuard` entities (team militia, lazy), checkpoint (`d.rules.access/visitor/charity`), wall leap (dynamic interactable), safe zones (wrap `spawnEnemy` → null inside; push-out every 0.25 s; exempt arena/tournament/siege/legion/realm/dungeon + fate/academy bosses), `HABITATS` (wrap `spawner.pickType`), `NEW_DUNGEONS` pushed into `DUNGEONS` (+ arch, vortex shader, sprite sign on all), `dungeon.enter` 50% gate, `FogOfWar` (140² bit grid saved as base64 in `d.rules.fog`, wraps `state.save` + map draw) |
| `combat/AnimeCombat.js` | Expansion 5B: keyframe `POSES` fed through `ANIM_HOOK` in CharacterBuilder (`action` for unknown action names, `move` for `rig.style` stances), `COMBOS` per `archetypeOf(weaponType)` (replaces `player.startAttack`/`resolveAttack`), class dashes via `forceAction`, `castSkill` wrapper defers `caster.cast` to the pose release frame (`SKILL_POSE` by skill form), ribbon trail (1 mesh), afterimage ghosts (1 InstancedMesh), hit reactions in a `world.damage` wrapper |
| `audio/AdaptiveAudio.js` | Expansion 6: replaces `audio.music` with `AdaptiveBGM` (one `Music` per mood, crossfaded; escalates in 0.25 s, calms after 5 s), wraps `game.musicMood` (adds `tragic`, `academy`, walled-city `kingdom`), custom SFX library `sfx(name)` built on the engine's `tone`/`noise`/`_out`, hooks on the player combo, `world.damage`, AnimeCombat (`hitStop`/`release`/`windup`/`dashFx`), `bossIntro`, Fates (`discover`/`regress`/`corrupt`/tree tab), `onPlayerDeath` (chrono), gates (`checkpoint`/`setPortcullis`); a persistent portal hum; the 🔊 HUD popover. Unlock listeners on pointerdown/touchend/keydown |
| `progression/Unlocks.js` | Expansion 7: `SKILL_REQ` (deterministic: rank by rarity → vlv on a u^0.8 curve; ~35% get trials via `conditionFor`), `EVO_REQ`, `FEATURES`. `Unlocks` wraps `player.learn` (blocks unmet skills), `learnRandomSkill` (→ insight XP), `classes.stage` (min of level stage and `d.u7.evo[cls]`), `classes.fuse`, `fates.banquet`, `squad.combo`; counters in `d.u7.c` (hits per archetype, kills by type/habitat/night/elite/element/level band, dungeon kills, hit-stops, parries, casts, gold). `evaluate()` runs every 2 s (~0.35 ms). Locks only apply when `isZero(state)` (new Story worlds); existing worlds are grandfathered on first load (`d.u7.keep`, evo by level) |
| `progression/QuestTome.js` | Expansion 7: 2,300+ quests generated at load (`Q(tab, title, desc, prog, {lv, unlock})`, ids Q0001…), checked in chunks of 320 every 0.5 s, `d.u7.done`, rewards, pins (max 3), HUD tracker (`.trk-col` wraps the old `.quest-tracker`), `TomeUI` (6 quest tabs + Classes + Skills, 20–24 cards per page, list-only re-render keeps search focus). Remaps J (`ui.openJournal`), H (tracker), Shift+H (mount; Input `mount: []`), 📖/📌 HUD buttons, old grimoire button → 🎛 |
| `story/Origins.js` | Patch 7.5: registers `ORIGINS.celestia` in its constructor (import cycle with Expansion), wraps `exp.applyOrigin` (exact spawn: throne room via `builder.throne`, Celestia shrine, origin coords) and replaces `exp.originIntro` with paged cutscenes (`scene(pages)`), temporary NPCs/props, origin rewards; `exp.d.introDone` (pre-patch saves are marked done). Royal origin gets `cityLife.d.pass.royal` |
| `combat/Sheathe.js` | Patch 7.5: re-parents `rig.joints.weapon/weaponL` to torso (back) or hips; `exp.d.sheathed`; wraps `startAttack`/`castSkill` to auto-draw; R key + ⚔ HUD button; nulls `rig.style` while sheathed. Input `ult` moved to KeyX (descend is Ctrl only) |
| `progression/StoryChapters.js` | Patch 7.5: 16 core + 6×12 route chapters (`CHnn`, `CHnn-route`) registered in `tome.byId` (pinnable), `route()` (committed in `fate.flags.storyRoute` at its chapter 17), chapter state in `fate.flags.ch` (rewinds), routes seen in `fate.meta.routes`; replaces the Tome Main tab with a chapter view (🏁 milestones toggle), `tome.nextQuest` feeds the tracker, route nodes in the Tree of Fates |
| `character/DeepCreator.js` | Expansion 8: `profile.look` (gender, proportions, face/eye shape, eyeL/eyeR/eyeGlow, front/back hair + `hl`, `acc{}` colours, outfit + outA/outB/cloth, aura). Wraps `player.rebuild` to set `BUILD_HOOK.extra` (merged into the appearance) and `BUILD_HOOK.post(rig, a)` (adds parts before `bake`, sets joint scales). Wraps `creator.render`/`randomize`; showcase zoom = `rig.showcaseZoom` |
| `progression/EvolutionData.js` + `Evolution6.js` | Expansion 8: 6 tiers (`TIER_LV`, `TIER_MUL`, `TIER_NAMES`, `SIG`, `PASSIVE_TEXT`, `evoReqs`). `Unlocks.EVO_REQ` now has 6 entries; `evaluate()` walks tiers 1–5 and calls `onEvolve`; ClassSystem's own stage stays 0–2. Evolution6 wraps `recalc` (multipliers and passives), `world.damage` (Mythic nova), `exp.onPlayerDeath` (Transcendence) and `classes.title`. Tier 4–6 Tome quests are appended last so earlier quest IDs stay stable |
| `ui/HudToolbar.js` | Expansion 8: moves every `.hud-buttons` child into `.hud-items` (max-width animation) behind a ☰ toggle; the pause button becomes ⏸. Constructed last in Expansion |
| `engine/ModelLook.js` | Expansion 8.1: `settings.look` ('procedural' or 'models'; switched on the title/pause seg, then reload). Models mode lazy-imports `vendor/jsm/loaders/GLTFLoader.js`, `vendor/vrm/three-vrm.module.js` and `vendor/jsm/utils/SkeletonUtils.js` and loads `assets/models/*`. `attach(rig, vrm)` hides the procedural meshes (not weapons or aura), parents the VRM to `rig.body`, maps procedural joint quaternions onto VRM normalized bones (arms: `q·Qd` for the upper arm, `Qd⁻¹·q·Qd` below), re-parents the weapon through a pivot, and sets `rig.attach` {torso, hips, handR} (used by Sheathe and the trail). Overrides `Enemy.prototype._buildModel` for non-boss wolf→fox and golem→robot (AnimationMixer adapter; sizes measured from the skinned pose). Party heroines get VRMs on PC only |
| `engine/StaticMerge.js` | Expansion 8.1: `mergeStatic(scene)` merges MeshKit groups with ≥6 pieces into one mesh per material (currently throneHall, guildhq, colosseum: 64 meshes saved). Do NOT add animated children to such groups, or mark them `userData.noMerge` |
| `story/Fates.js` | Expansion 4 system + `FateUI` (N / 💞): meters, familiarity matrix, banquets, yandere boss betrayals, Demon King / Dragon Lord / Four Gods / Celestia routes, epilogue, Chrono Regression anchors, Anime Episode Log |

### Hook points (minimal edits in core files)
- `Player.onDeath` → `game.expansion.onPlayerDeath()` (artifact revive, then Chrono Regression).
- `main.js` loop → `visuals.update` and `expansion.update`.
- `CharacterBuilder` → `BUILD_HOOK` (race/class looks), `UNIT.tri` (gable prisms), `MeshKit.texturize` (buildings use the struct material plus ink outlines).
- `Companions.Party` constructor re-registers recruited heroes from `party.d.heroes`.
- `InventoryUI.prices` adds `residents.discount()`.
- `HUD.drawMinimap` uses `planet.mapInfo` plus `residents.targets()`. The other systems chain onto `targets`.
- Expansion 4 (`Fates`) wraps: `dialog.npc` (Netheris ruler → Demon King confrontation), `realms.dragonLordDialog`, `player.recalc` (absorbed cores), `menu.open` (adds the 💞 button), `residents.targets` (📍 Track). Heroine recruits use `party.d.heroes` with keys `hr_<name>`. Corrupted heroines/gods are `ENEMY_TYPES['hb_*' / 'god_*']` spawned as `worldBoss` with `e.fateTag`.
- Fate state: `state.expansion.fate` = core (`h`, `fam`, `pledged`, `route`, `flags`, `clock`) + `meta` (discovered, endings, episodes, anchors, loop). Regression restores the core from an anchor's JSON and keeps `meta`.
- Name: `defaultProfile().name` is now "Summoned Hero"; `Fates.heroName()` treats an empty name or "Hero" as unset.

## Conventions
- Write new features as **new modular files** hooked through Expansion. Don't rebuild the world.
- New buildings go through `MeshKit` parts → `bake` → `texturize` (or instanced, as in Cities).
- Windows extend `ui/Window.js` (tabs + `renderBody`) and get pushed into `game.ui.windows`.
- Persistent state lives under `state.expansion` (`exp.d.*`) or `state.progress`. **Keep it JSON-safe:** no entity references (use a runtime `Map` instead).
- Keep Mobile Lite cheap: instancing, lazy spawning, nothing new that adds draw calls per frame.

## What the user asked for and was told is still open
- The 6-continent world is smaller than asked: the whole planet is about 5.6 km, not 6 km per continent.
- Buildings can't be entered; you talk to people at the door.
- The Dragon Lord (Lv 960) can be fought from Lv 480 and the Demon King (Lv 820) from Lv 410 (50% gate). Reaching those levels takes the deep Abyss layers: it is meant to be very long. Allying through Astrea / Lilith has no level gate.
- Heroine boss fights use the humanoid boss rig (scaled-up dark recolour), not bespoke models. The Four Gods fight is staged near the player, not in the Pantheon.
- Regional kingdoms have about 20–25 new city buildings each (the target was ~40).
- Class skills reuse the skill library's VFX. Unique ones: archer arrows and magic circles.
- Legion battles happen where the player stands (or on the War Plains when started in a town).
- The user mentioned a "standalone white doorframe near Thorne Cottage", but it was never found.

## Request history (for context)
1. Mobile HUD → 2. zero-to-hero start + visuals → Expansion 1 (world setup, styles, tiers, races, realms) → world rebuild (continents, ships, towns, residents, quests) → gables, throne hall, Dual Edition → living cities (wards, rivalry, lanterns, map) → Expansion 2 (classes, governance, legion, factions) → Expansion 3 (artifacts, clashes, shields, squad) → Expansion 4 (heroines, personas, familiarity matrix, yandere bosses, Demon King/Dragon Lord/Four Gods/Celestia routes, Tree of Fates, Chrono Regression, Anime Episode Log). → Expansion 4.5 (Lv 1000 cap, 50% boss gate, Royal Academy arc + 4 endings). → Expansion 5 (walls & checkpoints, safe zones, habitats, fog of war, 22 dungeons, weapon combos, trails, stances, skill poses, hit reactions; the Lv 1000 / 50% gate part was already in 4.5). → Expansion 6 (procedural SFX + adaptive crossfading BGM, 🔊 popover). → Expansion 7 (skill/evolution/feature locks, 2,300+ quest Tome, HUD tracker, class & skill encyclopedia). → Patch 7.5 (5 origins + intros, 28 chapters, draw/sheathe, English-only). → Expansion 8 (deep creator, 6-tier evolutions, collapsible toolbar, chapter quest arcs; origins / sheathe / English were already done in 7.5). → rename to Chrono Sovereign: Shattered Fates → Expansion 8.1 (soft procedural shapes `UNIT_SOFT`, 3D-model look, static merge) → Save fix (per-mode slots, save metadata, safe load/import, legacy slots) → Task 2 (strict import validation, atomic writes) → Task 4 (evolution fixes: `Expansion.guardVitals()` is the OUTERMOST `player.recalc` wrapper, so any new recalc wrapper must be installed before it; Tier 6 `dragonDone()` = Dragon Lord slain (hero/usurp) or Dragon-ally + route.gods set (all four gods slain); combo text names the class weapon (`x.w`); Archer arrows pass `arrow:true` → `hit:bow`; Tome `evoTier()` uses `evo6.tier()` for the own class). **The user's next command is next.**

- Headless testing: frame time is capped, so game time runs slower than real time. Wait several real seconds for 1-second ticks (Fates / Academy updates).
- Testing note: StatusEffects DoTs deal a % of max HP, so a training dummy with huge HP shows huge burn/poison ticks. That is expected.
- Core edits in Expansion 5: `ANIM_HOOK` export + 2 call sites in `CharacterBuilder.animateRig`; `Player` line ~421 lets attacks cancel any `dash*` action.
- Audio: `Music` gained `academy` and `tragic` moods, `constructor(engine, mood)`, `start(gain)` and `stop()`, and skips building notes while muted. The old HUD `data-a="mute"` button is hidden by CSS (the new 🔊 popover replaces it). Headless tests need `--autoplay-policy=no-user-gesture-required`.
- The whole game is English-only since Patch 7.5. Keep new UI strings English. The owner still reads replies in Arabic.
- Mobile Lite `propCull` tightened to [40, 70, 110] m in Expansion 8: the plaza peaked at 251 before, 241 after.
- StoryChapters (Expansion 8): each chapter has `steps` (ids `CHnn.k`; the original objective is the 'GOAL' step); chapter `prog` = steps done. Headless test scripts must click through the origin intro dialog before waiting for `mode === 'play'`.
- Characters & monsters use `MeshKit.UNIT_SOFT` (CharacterBuilder `SOFT`: dense sphere, rounded box, bevelled cylinder, `limb`, `torso`). Buildings and weapon blades still use `UNIT`.
- Mobile Lite `npcMax` is 2 since 8.1.
