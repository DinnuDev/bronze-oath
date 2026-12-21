# BRONZE OATH

An original 3D hack-and-slash action game for the browser, set in a mythic ancient Greek world. You play Kallias, the last shield of the shore-watch. With Elpis, a talking spark from the eternal flame, you cross six lands to find out why the six giants of the old world are waking. They stand ten to fifty metres tall, and no two are fought the same way.

The game is inspired by the classic mobile action adventures of the Java ME era: a lone warrior, melee combos, block and dodge, upgrades and a boss at the end of each chapter. It is its own game with its own name, characters, story, levels, art and music. It uses nothing from any existing game. Characters, armour, weapons and architecture are modelled in Blender (scripts in `tools/blender`), over CC0 base assets listed under *Asset sources*.

All six chapters are complete and open from the start.

---

## Contents

```
index.html                 HTML shell (boot screen, canvas, UI root)
vite.config.js             Vite build + plugin that writes the precache list into the service worker
public/
  manifest.webmanifest     PWA manifest (fullscreen, landscape, icons)
  sw.js                    Service worker (precache everything, cache-first, offline)
  icons/                   App icons (generated, original)
src/
  main.js                  Boot, fonts, service worker registration
  config/
    gameConfig.js          All gameplay tuning: player, attacks, weapons, enemies, upgrades, levels, key bindings
    graphicsConfig.js      Low / Medium / High presets + auto detection
  core/
    Game.js                Game loop, states, hit-stop / slow motion, level flow, boss & completion events
    Renderer.js            WebGL renderer, bloom + colour-grade post FX, adaptive resolution, IBL environment
    AssetManager.js        Loads GLBs, baked atlases, tiling PBR surfaces and motion data; shared materials
    InputManager.js        Keyboard (remappable), mouse + pointer lock, gamepad, touch bridge
    AudioManager.js        Procedural SFX + adaptive 3-layer score (explore / combat / boss), reverb
    SaveManager.js         IndexedDB saves (localStorage fallback), versioned data + migrations, settings
    PerformanceManager.js  Frame-time monitor driving dynamic resolution
  characters/
    Rig.js                 Skinned rig, quaternion blending, stride-matched locomotion, overlays, time-warped clips, flinch spring
    Anims.js               Per-character animation sets (66 motion-library clips)
    LegacyAnims.js, EulerClips.js  Hand-keyed creature moves (stomp, kneel, hover)
    Cape.js                Verlet cloth cape
    Models.js              Assembles skinned characters, weapons and shields
  player/Player.js         State-machine controller: locomotion, combos, heavy, block/parry, bash, dodge, jump, special, finisher
  enemies/
    Enemy.js               Ground AI: idle/patrol/alert/approach/engage/windup/strike/recover/retreat/block/hurt/stagger/dead
    Harpy.js               Flying AI: circle, telegraphed dive, grounded recovery
    BossController.js      Argeon: 3 phases, sweep / smash + shockwave / stomp / boulder throw / charge / summon
    EnemyManager.js        Pools, attack-token budget, separation, sleep culling
  titans/                  The giants: TitanBody (materials, reach), Titan (framework), fights (the six battles), WyrmBody
  story/Companion.js       Elpis, who talks and points at things that can be used
  combat/CombatSystem.js   Swept-arc weapon hits, AoE, enemy strikes, block/parry resolution
  world/
    WorldManager.js        Analytic collision: walk areas, blockers, platforms, gates, camera occlusion
    LevelManager.js        Lazy level loading, encounters & waves, gates, checkpoints, pickups, hazards, boss trigger
    Environment.js         Sky, ocean and lava shaders, terrain, columns, temple, ships, shrine, pottery…
    levels/chapters.js     The six chapters as data: rooms, fights, story lines, openings, set dressing
    levels/chapter.js      Builds a chapter from that data
    traps.js, puzzles.js   One kind of trap and puzzle per chapter (two or three traps in IV and V)
    Vista.js               Horizon landmarks, birds, drifting motes, distant processions
  camera/CameraController.js  Follow / boss framing / cinematic / orbit, collision, shake, portrait-aware FOV
  effects/
    ParticleManager.js     Pooled GPU particles (sparks, dust, embers, fire, smoke…)
    VisualEffects.js       Weapon trails, shockwave rings, telegraph decals, fire pillars
  weapons/WeaponManager.js Armory rules (buy / upgrade / equip, attributes, abilities)
  ui/
    UI.js                  Title, level select, armory, settings (graphics/audio/controls/remapping), credits, pause, death, victory, lore
    GameHUD.js             Health/wrath bars, coins, laurels, boss bar, objectives, toasts, damage numbers, markers
    TouchControls.js       Multi-touch stick, action cluster, drag-to-look
  styles/main.css, hud.css
tools/blender/             Blender (bpy) pipeline that authors every model, texture atlas and animation file
public/models/             Its output, packed for the web (GLB + WebP + int16 animation data)
dev/                       Test tools (scripted Playwright play-tests)
```

## Install & run

Requirements: Node.js 18+ (tested with Node 22) and npm.

```bash
npm install
npm run dev        # http://localhost:5173 (also on your LAN for phone testing)
```

## Production build

```bash
npm run build      # outputs dist/
npm run preview    # serve dist/ at http://localhost:4173
```

Deploy `dist/` to any static host. The service worker needs HTTPS or localhost. After the first visit the game installs as an app (from the menu's **Install game** button or the browser's install option) and runs fully offline.

## Controls

| Action | Keyboard / mouse | Touch | Gamepad |
|---|---|---|---|
| Move | W A S D | Left stick (push to edge to sprint) | Left stick |
| Camera | Mouse (click to lock), ← → | Drag on the right side | Right stick |
| Attack / combo | Left mouse, J | Sword button | X / □ |
| Heavy attack | Middle mouse, F, K | Arrow-up button | Y / △ |
| Block (hold) | Right mouse, L | Shield button | LB / L2 |
| Dodge | Space | Curved-arrow button | A / ✕ |
| Jump | V | Up-arrow button | B / ○ |
| Wrath special | Q | Star button (glows when ready) | RB / R2 |
| Interact | E | Hand button (appears when needed) | – |
| Sprint | Shift | Stick at full tilt | L3 |
| Next weapon | Tab, mouse wheel | ⇄ button | D-pad |
| Lock on | T or R | Crosshair button | R3 |
| Pause | Esc, P | Pause button | Start |

You can remap every keyboard action in **Settings → Controls**, and swap Space between dodge and jump there too.

## Combat in brief

- **Combos.** Press attack again during the combo window to chain. Each weapon has its own combo length, speed, reach and arc. Heavy attacks break guards and have super-armour.
- **Block** reduces damage from the front. Learn **Perfect Guard** to parry by blocking just before a hit, which staggers the attacker.
- **Dodge** reads your input: steer and you roll, sidestep when you push sideways next to an enemy, and hop back with no direction held. All have invulnerability frames. **Phalanx Step** allows a second dodge straight after the first.
- **Attacks close the gap.** Swings turn and step in to reach the enemy you point at (or have locked), and land on the exact frame the blade connects. Moving, blocking, dodging or attacking again cuts the follow-through short.
- **Committed enemies don't flinch.** Once a blow is nearly released, only heavy hits and combo finishers stop it. Finishers knock light enemies off their feet.
- **Stagger and finish.** Breaking an enemy's poise staggers it. A staggered enemy that is badly hurt shows a gold ✦, and attacking it then executes it.
- **Wrath** fills as you deal and take damage. Spend it on a leaping area slam.
- **Enemies telegraph** with a glowing weapon and a "!" marker, which turns red for heavy or unblockable attacks. Only one or two enemies commit to an attack at a time.

## The six chapters (spoilers)

| | Puzzle | Traps | Giant, and how to bring it down |
|---|---|---|---|
| I Shores | Push two statues onto bronze plates | Lava vents | Oreios, a mountain. Lure his fists onto the steam vents (or break them after they land), then strike the brow |
| II Temple | Pass moonlight along five mirrors | Swinging blades | Sige, the goddess. Hide from her gaze behind columns and turn three mirrors on her |
| III Valley | Ring three war gongs with javelins | Rolling boulders | Drakaina, a wyrm. Fire a harpoon when she rears up |
| IV Underworld | Light bowls in the order a lost soul walks | Crumbling floor, grasping hands | Nekros, the ferryman. Jump the oar, put out his three lanterns with javelins |
| V Maze | Levers that each move more than one wall | Spike rows, fire mouths | Asterion, the bull. Bait his charge into a pillar |
| VI Sky | Line up three star rings that drag each other | Wind gusts, lightning | Astrape, the herald. Return three thunderbolts with a raised shield |

Chapter I in order: The Landing → Road of Columns → Shrine (statues) → The Burning Pass → the court, where Argeon the cyclops stands guard, and then what was behind the temple.

Every chapter hides three golden laurels. In Chapter I: one in a cove behind the beach rocks, one behind a cracked wall that needs a heavy blow, and one on a basalt pedestal that you have to jump onto. Collecting all three lets you buy the Blade of Helios.

## Asset sources

| Asset | Source / licence |
|---|---|
| Armour, clothing, helmets, weapons, shields, skeleton warrior, cyclops features, harpy plumage | Original, modelled and baked in Blender by `tools/blender/build_characters.py` |
| Human base body, joints and skin weights | [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh and targets, CC0 |
| Animations | Universal Animation Library 1 & 2 by [Quaternius](https://quaternius.com), CC0, retargeted by `tools/blender/retarget.py`. Stomp, kneel and hover are original |
| Temple, columns, tholos, ships, camp, props | Original, modelled in `tools/blender/build_environment.py` |
| Boulders, cliffs, olive tree trunk, surface textures | Photoscans from [Poly Haven](https://polyhaven.com), CC0, decimated and resized |
| Music and sound effects | Original. Synthesised at runtime with the Web Audio API |
| App icons | Original |
| Fonts | Cinzel and Cormorant Garamond from `@fontsource`, SIL Open Font License 1.1 |
| Engine | three.js (MIT) |

To rebuild the assets: `pip install bpy==5.2.6 scipy scikit-image opencv-python-headless pillow`, point `MH_DATA`, `UAL` and `POLYHAVEN` at the source downloads, run the three `build_*/export_anims.py` scripts, then `node tools/blender/pack.mjs`.

## Testing checklist

Verified with automated Playwright runs in headless Chrome (software WebGL) at 1280×720, 844×390 landscape touch and 390×844 portrait touch:

- [x] Launches without JavaScript errors; loading bar, title, menus
- [x] New game, continue from checkpoint, level select, replay
- [x] Movement, camera, sprint, jump, landing on platforms
- [x] Attack combos, heavy attack, blocking (chip damage), dodge roll
- [x] Enemy AI: patrol, alert, circling, attack tokens, telegraphs, guarding, retreat, flying dives
- [x] Enemy damage, stagger, finisher, death + loot; player damage, death screen and respawn at checkpoint
- [x] Full chapter run by a scripted player at 60 steps/s: beach, all four encounters, three-phase boss, altar (`dev/playthrough.json`)
- [x] Locked arena waves and fire gates; checkpoint save to IndexedDB
- [x] Boss intro cinematic, phase transitions, defeat sequence, altar, level-complete screen and rank
- [x] Progress saved (coins, laurels, weapons, upgrades, completed levels)
- [x] Production build, service-worker precache (38 files), offline reload and offline play
- [x] Always landscape: an upright phone gets a turned layout, never a rotate-device message
- [ ] On real devices: performance on a mid-range phone, the iOS Safari "Add to Home Screen" install, and gamepads. These couldn't be tested here and still need a pass on hardware

## Known limitations

- **Download size** is about 30 MB for the first visit. The other chapters' giants (9 MB) and music follow as they are needed.
- **Scene weight** (measured, including shadows): roughly 2.5 M triangles on High, 1.2 M on Medium, 0.9 M on Low. Low and Medium load lighter models. Frame rate on real phones still needs checking.
- **Graphics preset changes** to model detail, shadow-map size and anti-aliasing fully apply after a reload.
- **Orientation.** On iOS, landscape can't be locked programmatically, so the game adapts to portrait instead of asking you to rotate.
- **Embedded preview.** When the game runs inside a sandboxed preview frame (such as a hosted artifact page), service workers and sometimes IndexedDB are blocked by that frame. The game still runs, but offline install and persistent saves need a normal deployment.

## Performance notes

- `src/world/LightPool.js` keeps a constant number of real point lights (1 / 2 / 4 by preset) and moves them to the strongest nearby emitters. Add new glows as an `Emitter`, not a `THREE.PointLight`: changing the light count recompiles every material mid-fight.
- `Game.prewarm()` draws each enemy type and pickup once behind the loading screen, so nothing compiles on the first hit.
- Hits use per-character `hitLag`; the global hitstop is reserved for the biggest blows.
- Models live in `public/models` (not `assets`) so that they are revalidated rather than cached as immutable.

## Landscape, cutscenes and hit feedback

- `src/core/Screen.js`: on a handheld held upright, `#app` is turned 90 degrees; the first tap also asks for full screen and a landscape lock where the browser has it. Convert pointer positions with `toView(e)`, and size UI in `cqw`/`cqh` (container units), never `vw`/`vh`.
- `src/cinema/`: `Director.js` plays shots, `scenes.js` holds the story that chapters share; each chapter's own opening and ending sit in `chapters.js`. Every scene can be skipped; story scenes play once per journey.
- `src/ui/GameHUD.js`: enemy health bars, damage numbers, hit counter, and the red arc that points to an attacker.

## Chapters, javelins, score and controls

- All six chapters are playable and open from the start (Level Select). `src/world/levels/chapters.js` describes II-VI as data: rooms on a 1 m grid, style, encounters, story lines. `chapter.js` grows terrain, walls, colonnades and cliffs from the outline of the rooms. 
- `BOSSES` in `src/config/gameConfig.js` sets each giant's size, health and surface. Each fight in `src/titans/fights.js` is a script: `yield 1` waits a second, `yield () => test` waits for something to happen.
- Giants are sculpted by `tools/blender/titans.py` (run one at a time: `OUT=<dir> python titans.py oreios`), then packed with `pack.mjs`. `statue.mjs` makes the light statue from `hero_lo.glb`. A giant's files load with its chapter and are freed after it; the other chapters' giants download quietly during the first sitting for offline play.
- Puzzles remember being solved once a checkpoint is lit. Lines for Elpis are `voices` in the chapter data.
- `src/combat/Javelins.js`: three javelins that refill. One hit drops a flying harpy and leaves her open to a finisher; a raised shield breaks her dive.
- Music is written in `tools/music/score.js` and rendered by `tools/music/render.py` to `public/music` (needs Chrome and ffmpeg). Calm and battle loops share bars and harmony, so they crossfade in step.
- Touch buttons: positions in `PLACE` in `src/ui/TouchControls.js`; players can move, resize, fade or mirror them in Settings, Controls.
- `dev/play_chapters.py shores,temple` plays chapters start to finish with a bot, puzzles and giants included (needs `vite preview` on port 4173). `dev/test_giants.py` checks dying, returning, winning and changing chapter.

## iPhone and full-screen fixes (2.2.1)

- **No more missing textures on iPhone.** Every texture is now built at three sizes (full, 1024, 512) during `npm run build`, using `sharp`. Phones download the size they need. Before, the phone shrank textures itself on canvases, and Safari ran out of canvas memory, so textures vanished.
- **Full screen with no gaps or bars.** The game always sizes itself to the whole screen. In the iOS home-screen app it uses the full screen even when iOS reports a viewport a status bar or home indicator short. It also measures again after every rotation and fullscreen change, and the page behind it is pinned.
- **Full screen in Safari on iPhone.** Safari on iPhone has no full-screen mode for web pages, so the title screen there explains how to get it: Share → Add to Home Screen.
- **Sharper on every device.** The resolution limits went up (Lite 1.35×, Low 1.6×, Medium 2×, High 2.5× of CSS pixels), and iPhones and iPads now start on Medium.
- **No more resolution loss at 30 fps.** Devices limited to 30 fps (Low Power Mode, battery savers) no longer lose resolution. The automatic quality aims just below the best frame rate the device has shown.

Checked with an iPhone Air home-screen app in landscape and portrait, iPhone Safari, a 4 GB Android phone, an iPad and an ultrawide desktop: the game filled the screen exactly every time, and no textures were missing.

## Runs on 3–4 GB phones, smoother play, menus that fit (2.2.0)

- **New Lite preset**, chosen automatically on Android phones with 4 GB of memory or less, or 4 CPU cores or fewer:
  - render scale 0.5–0.85, no shadows and no post-processing;
  - textures capped at 512 px, fewer particles and lights;
  - lower-detail models and a shorter draw distance.
- **Texture caps on every preset.** Every loaded texture is shrunk to the preset's limit before upload: Lite 512, Low and Medium 1024, High 2048. Texture memory in Chapter I fell from about 360 MB to about 84 MB on Lite.
- **Leaner rendering.** Post-processing buffers are allocated only when bloom or colour grading is on, and Low no longer uses anti-aliasing.
- **Freed between chapters.** Each chapter's own textures and lighting map are released when you leave it.
- **No more freezing on a black screen.** If the phone loses its WebGL context (out of graphics memory), the game saves, drops to a lighter preset and restarts itself.
- **Lag guard.** With *Auto* quality, if the frame rate stays under 24 fps for about 8 s at the lowest resolution, the game steps down one preset and says so.
- **Menus and HUD fit any screen.** At heights of 460 px or less, every panel is compact and scrolls instead of overflowing:
  - title, pause and result buttons sit in two columns;
  - armory and level cards wrap their buttons onto a new line;
  - in-game hints move to the top;
  - companion speech and the boss bar no longer overlap each other or the touch buttons.

Checked at 568×320, 640×360, 915×412 and in portrait (360×640, 320×568).

## Boss fights: mechanics over trading blows (2.1.0)

Every boss is now beaten by reading and using the fight, and every boss is gentler:

- **Armour and openings.** Hitting a giant normally only *glances* (45% damage). It takes full damage, ×1.8, while it is staggered by its own mechanic, and during a short **opening**.
- **Perfect evade.** Roll through a boss attack at the last moment to get *Perfect evade!*, a moment of slow motion, wrath, and a 3.5-second opening. There is a 4-second cooldown. This works on every giant and on Argeon.
- **Oreios' steam vents.** Three glowing vents sit in his court. If you stand on one while a fist rises and roll clear, the fist lands in the steam, cracks and breaks at once. The vent then cools for 16 s.
- **Argeon returns his boulders.** Raise your shield toward a boulder as it lands and it flies back, dealing 70 damage and dropping him for 4 s. Baiting his charge into a column now stuns him for 4 s instead of 2.6.
- **Every mechanic pays more:**
  - a harpoon on Drakaina deals 100 (was 45) and reloads in 14 s (was 22);
  - each returned thunderbolt on Astrape deals 100 (was 40);
  - each lantern on Nekros deals an extra 50;
  - Sige's mirrors stay lit 40 s (was 30), and her gaze is slower;
  - Asterion stays stunned 9 / 7.5 s (was 7 / 5.5);
  - the head-down windows of the looming giants are 2 s longer.
- **Easier numbers:**
  - giants have 30% less health and Argeon has 950 (was 1500);
  - the hero takes 35% less damage in boss fights;
  - giants act 15% slower, which lengthens every warning and opening;
  - Oreios' fists have 110 health (was 130) and Nekros' oar sweeps more slowly.

All of these numbers are in `BOSS_TUNING` and `BOSSES` in `src/config/gameConfig.js`. `dev/test_boss_mechanics.py` checks the opening, the armour, the returned boulder and the vents.

## Automatic updates

- `src/core/Updater.js` checks for a new version when the game opens, when it comes back to the foreground, when the device reconnects, and every 20 minutes. It downloads in the background and restarts only while loading, or on the opening or title screen. Mid-game it waits for the main menu.
- `public/sw.js` stores a hash per file (filled in by `vite.config.js`), so an update downloads only the files that changed.
- Raise `version` in `package.json` for each release; the title screen, Settings and the "Updated to version" note show it.

## Health drops and targeting

- `HEALTH_DROPS` in `src/config/gameConfig.js` sets what each enemy leaves. Bosses drop health at each phase change, when staggered, and when they fall. Orbs wait on the ground until the hero is hurt.
- The javelin marks its target at all times. Target button (T, or right stick click): tap to lock on, tap again for the next enemy, hold to let go. On touch, slide sideways on the javelin button to choose, let go to throw.
