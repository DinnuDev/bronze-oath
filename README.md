# BRONZE OATH

An original 3D hack-and-slash action game for the browser, set in a mythic ancient Greek world. You play Kallias, the last shield of the shore-watch. You fight raiders, the walking dead, bronze sentinels and harpies up a burning coast to face **Argeon, the Stone-Eyed**, a three-phase cyclops.

The game is inspired by the classic mobile action adventures of the Java ME era: a lone warrior, melee combos, block and dodge, upgrades and a boss at the end of each chapter. It is its own game with its own name, characters, story, levels, art and music. It uses nothing from any existing game.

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
    AssetManager.js        Procedural PBR textures (albedo + normal + roughness), shared materials, geometry cache
    InputManager.js        Keyboard (remappable), mouse + pointer lock, gamepad, touch bridge
    AudioManager.js        Procedural SFX + adaptive 3-layer score (explore / combat / boss), reverb
    SaveManager.js         IndexedDB saves (localStorage fallback), versioned data + migrations, settings
    PerformanceManager.js  Frame-time monitor driving dynamic resolution
  characters/
    Rig.js                 Joint skeleton, keyframe + procedural clips, crossfade blending, upper-body overlay
    Anims.js               Hero and enemy animation library (35+ clips)
    Models.js              Procedural models: hero, raider, bone warrior, sentinel, harpy, cyclops, weapons, shields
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
dev/                       Test tools (pose viewer, scripted Playwright play-tests)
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
| Pause | Esc, P | Pause button | Start |

You can remap every keyboard action in **Settings → Controls**, and swap Space between dodge and jump there too.

## Combat in brief

- **Combos.** Press attack again during the combo window to chain. Each weapon has its own combo length, speed, reach and arc. Heavy attacks break guards and have super-armour.
- **Block** reduces damage from the front. Learn **Perfect Guard** to parry by blocking just before a hit, which staggers the attacker.
- **Dodge** rolls you through attacks with invulnerability frames. **Phalanx Step** allows a second dodge straight after the first.
- **Stagger and finish.** Breaking an enemy's poise staggers it. A staggered enemy that is badly hurt shows a gold ✦, and attacking it then executes it.
- **Wrath** fills as you deal and take damage. Spend it on a leaping area slam.
- **Enemies telegraph** with a glowing weapon and a "!" marker, which turns red for heavy or unblockable attacks. Only one or two enemies commit to an attack at a time.

## Chapter I walkthrough (spoiler-light)

The Landing → Road of Columns (a locked arena fight in waves) → Shrine of the Eternal Flame (checkpoint) → The Burning Pass (harpies, a sentinel, lava vents) → Court of the Stone-Eye (boss) → swear the oath at the altar.

There are three golden laurels to find: one in a cove behind the beach rocks, one behind a cracked wall that needs a heavy blow, and one on a basalt pedestal that you have to jump onto. Collecting all three lets you buy the Blade of Helios.

## Asset sources

| Asset | Source / licence |
|---|---|
| 3D models, rigs and animations | Original. Built procedurally in `characters/Models.js`, `characters/Anims.js` and `world/Environment.js` |
| Textures (marble, stone, sand, basalt, bronze, leather, cloth, skin, bone, paving) | Original. Generated at runtime in `core/AssetManager.js` (albedo, normal and roughness maps) |
| Music and sound effects | Original. Synthesised at runtime with the Web Audio API in `core/AudioManager.js` |
| App icons | Original. Generated for this project |
| Fonts | Cinzel and Cormorant Garamond from `@fontsource`, SIL Open Font License 1.1 |
| Engine | three.js (MIT) |

## Testing checklist

Verified with automated Playwright runs in headless Chrome (software WebGL) at 1280×720, 844×390 landscape touch and 390×844 portrait touch:

- [x] Launches without JavaScript errors; loading bar, title, menus
- [x] New game, continue from checkpoint, level select, replay
- [x] Movement, camera, sprint, jump, landing on platforms
- [x] Attack combos, heavy attack, blocking (chip damage), dodge roll
- [x] Enemy AI: patrol, alert, circling, attack tokens, telegraphs, guarding, retreat, flying dives
- [x] Enemy damage, stagger, finisher, death + loot; player damage, death screen and respawn at checkpoint
- [x] Locked arena waves and fire gates; checkpoint save to IndexedDB
- [x] Boss intro cinematic, phase transitions, defeat sequence, altar, level-complete screen and rank
- [x] Progress saved (coins, laurels, weapons, upgrades, completed levels)
- [x] Production build, service-worker precache (38 files), offline reload and offline play
- [x] Touch HUD in landscape and portrait; no rotate-device message anywhere
- [ ] On real devices: performance on a mid-range phone, the iOS Safari "Add to Home Screen" install, and gamepads. These couldn't be tested here and still need a pass on hardware

## Known limitations

- **Characters are procedural, not GLTF.** No licensed or original sculpted GLB models were available. The characters are instead built from many shaped primitives (lathed armour, extruded blades and crests) on a joint skeleton, and every animation clip is authored in code with crossfade blending. They are clearly not placeholder cubes, but they are stylised and fall well short of the 20k–60k-triangle sculpted look in the brief. The rig and animation layer is isolated (`characters/`), so skinned GLB models can replace it without touching gameplay code.
- **Textures are procedural (256 px tiles)** rather than 2K authored maps.
- **Only Chapter I is playable.** Chapters II–VI appear in level select as "Coming soon".
- **Draw calls** are about 450 at the busiest view on High because each character is made of several meshes. Low preset turns shadows and post-processing off to roughly halve that. Merging characters into skinned meshes would be the next optimisation.
- **Graphics preset changes** to shadow-map size and anti-aliasing fully apply after a reload.
- **Orientation.** On iOS, landscape can't be locked programmatically, so the game adapts to portrait instead of asking you to rotate.
- **Embedded preview.** When the game runs inside a sandboxed preview frame (such as a hosted artifact page), service workers and sometimes IndexedDB are blocked by that frame. The game still runs, but offline install and persistent saves need a normal deployment.
