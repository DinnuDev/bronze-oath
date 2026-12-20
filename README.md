# BRONZE OATH

An original 3D hack-and-slash action game for the browser, set in a mythic ancient Greek world. You play Kallias, the last shield of the shore-watch. You fight raiders, the walking dead, bronze sentinels and harpies up a burning coast to face **Argeon, the Stone-Eyed**, a three-phase cyclops.

The game is inspired by the classic mobile action adventures of the Java ME era: a lone warrior, melee combos, block and dodge, upgrades and a boss at the end of each chapter. It is its own game with its own name, characters, story, levels, art and music. It uses nothing from any existing game. Characters, armour, weapons and architecture are modelled in Blender (scripts in `tools/blender`), over CC0 base assets listed under *Asset sources*.

This release is a **vertical slice**: Chapter I is complete and the campaign structure for Chapters II–VI is already in place.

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
  combat/CombatSystem.js   Swept-arc weapon hits, AoE, enemy strikes, block/parry resolution
  world/
    WorldManager.js        Analytic collision: walk areas, blockers, platforms, gates, camera occlusion
    LevelManager.js        Lazy level loading, encounters & waves, gates, checkpoints, pickups, hazards, boss trigger
    Environment.js         Sky, ocean and lava shaders, terrain, columns, temple, ships, shrine, pottery…
    levels/shores.js       Chapter I: Shores of Lakon (code-split, loaded on demand)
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

## Chapter I walkthrough (spoiler-light)

The Landing → Road of Columns (a locked arena fight in waves) → Shrine of the Eternal Flame (checkpoint) → The Burning Pass (harpies, a sentinel, lava vents) → Court of the Stone-Eye (boss) → swear the oath at the altar.

There are three golden laurels to find: one in a cove behind the beach rocks, one behind a cracked wall that needs a heavy blow, and one on a basalt pedestal that you have to jump onto. Collecting all three lets you buy the Blade of Helios.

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

- **Download size** is about 26 MB of models, textures and animation, cached for offline play after the first visit.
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
- `src/cinema/`: `Director.js` plays shots, `scenes.js` holds the story (opening, prologue, eternal flame, Argeon, his fall, ending). Every scene can be skipped; story scenes play once per journey.
- `src/ui/GameHUD.js`: enemy health bars, damage numbers, hit counter, and the red arc that points to an attacker.

## Chapters, javelins, score and controls

- All six chapters are playable and open from the start (Level Select). `src/world/levels/chapters.js` describes II-VI as data: rooms on a 1 m grid, style, encounters, story lines. `chapter.js` grows terrain, walls, colonnades and cliffs from the outline of the rooms. Chapter I keeps its hand-built `shores.js`.
- `BOSSES` in `src/config/gameConfig.js` sets each guardian's body, pace and favourite moves; `buildGuardian` in `Models.js` dresses them.
- `src/combat/Javelins.js`: three javelins that refill. One hit drops a flying harpy and leaves her open to a finisher; a raised shield breaks her dive.
- Music is written in `tools/music/score.js` and rendered by `tools/music/render.py` to `public/music` (needs Chrome and ffmpeg). Calm and battle loops share bars and harmony, so they crossfade in step.
- Touch buttons: positions in `PLACE` in `src/ui/TouchControls.js`; players can move, resize, fade or mirror them in Settings, Controls.
- `dev/play_chapters.py` plays chapters start to finish with a bot (needs `vite preview` on port 4173).

## Automatic updates

- `src/core/Updater.js` checks for a new version when the game opens, when it comes back to the foreground, when the device reconnects, and every 20 minutes. It downloads in the background and restarts only while loading, or on the opening or title screen. Mid-game it waits for the main menu.
- `public/sw.js` stores a hash per file (filled in by `vite.config.js`), so an update downloads only the files that changed.
- Raise `version` in `package.json` for each release; the title screen, Settings and the "Updated to version" note show it.

## Health drops and targeting

- `HEALTH_DROPS` in `src/config/gameConfig.js` sets what each enemy leaves. Bosses drop health at each phase change, when staggered, and when they fall. Orbs wait on the ground until the hero is hurt.
- The javelin marks its target at all times. Target button (T, or right stick click): tap to lock on, tap again for the next enemy, hold to let go. On touch, slide sideways on the javelin button to choose, let go to throw.
