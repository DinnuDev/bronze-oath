# Browser game development playbook

Dec 21, 2026 · @Venu

## How to use this playbook

Paste the prompt below at the start of a new game project, fill in the brackets, and keep the rest of this playbook as the standing rules. Everything here comes from building, testing and shipping Bronze Oath (a Three.js action game, PWA, deployed on Render from GitHub).

```markdown
Build an original browser game: [one-line pitch].

Inspiration (feel only, nothing copied): [genre / classic games it should feel like].
Original identity: new name, characters, story, levels, art and music.
Platforms: desktop + phones + tablets, landscape-first, no rotate-device screen.
First release: a polished vertical slice — [N] complete level(s), menus, save, PWA.
Stack: Vite + Three.js (ES modules), Web Audio, IndexedDB saves, service worker.
Core loop: [what the player does every 30 seconds].
Bosses: won by a readable mechanic, not by trading blows.
Deliver: playable link, source repo, README (run, build, controls, assets, tests, limits).
Deploy: GitHub repo [owner/name] → Render static site, auto-deploy from main.
Follow the attached playbook for architecture, testing and handover.
```

## Originality and IP

A new game may be inspired by a classic, but it is never a copy of it. Say so up front and build an original.

- Keep the genre, the feel and the mechanics people love. Mechanics are not owned.
- Give it a new name, hero, cast, story, level names, art, logo, music and sound.
- Do not use another game’s title, characters, sprites, models, maps, UI layout, audio or text, even “as a placeholder”.
- Myth, history and public-domain figures (Greek gods, a cyclops, a minotaur) are fine. A studio’s modern take on them is not.
- Use only assets you made, generated, or that carry a clear licence (CC0, MIT, SIL OFL). List every source and licence in the README.
- Credit screens credit the real tools and libraries, never an existing game.

## Scoping

Ship one complete, polished slice before widening the game.

- A first release that counts has: menus, one full level, several enemy types, real combat, a checkpoint, a boss, a level-complete screen, saves and install-as-an-app.
- Lay down the structure for the rest (level select, chapter list) and mark unbuilt parts “Coming soon”, never fake them.
- Decide early what assets are realistic. When high-end models are not available, say so in the README rather than claiming them.
- Keep a “Known limitations” list from day one and update it with every release.
- Grow by versioned releases (1.0 slice → more chapters → tuning passes), each on its own branch and pull request.

## Tech stack and architecture

Use Vite + Three.js with plain ES modules, no framework, and keep every system in its own file.

| Layer | Choice | Why |
| --- | --- | --- |
| Build | Vite, `base: './'` | Fast dev server, hashed assets, works from any sub-path |
| Rendering | Three.js, WebGL 2 | Mature, MIT, GLTF + post-processing built in |
| Audio | Web Audio API | Procedural SFX and music, no files to license |
| Saves | IndexedDB, localStorage fallback | Survives reloads; settings stay in localStorage |
| Offline | Service worker + manifest | Installable, plays with no network |
| Fonts | `@fontsource` packages (OFL) | Bundled, so they work offline |

Suggested modules, one responsibility each:

- `core/` — Game loop and states, Renderer, AssetManager, InputManager, AudioManager, SaveManager, PerformanceManager
- `config/` — every tuning number (player, attacks, weapons, enemies, bosses, upgrades, key bindings, graphics presets)
- `characters/` — rig, animation clips, models; `player/`, `enemies/`, `combat/`, `camera/`, `effects/`
- `world/` — collision, level manager, environment, one data file per level (lazy-loaded with `import()`)
- `ui/` — menus, HUD, touch controls; `styles/` — CSS

Rules that paid off:

- All balance numbers live in config, never inline in AI or combat code.
- A game-time scheduler (`game.after(seconds, fn)`) instead of `setTimeout`, so pauses and slow motion apply.
- A fixed-step `debugStep(seconds)` hook so tests can run the simulation without rendering.
- Code-split each level so the first load stays small.

## Assets

Every asset must be original or clearly licensed, and the pipeline should let better art replace rough art without touching gameplay code.

- **Characters.** Prefer skinned GLB models (Blender, scripted with `bpy` so they can be rebuilt). A procedural joint rig built from shaped meshes is an acceptable first pass. Keep the rig and animation layer separate so models can be swapped.
- **Animation.** Blend between clips, never snap. Locomotion should match stride to speed. Attacks carry their own timing data: windup, active frames, combo window and root-motion lunge.
- **Textures.** Procedural PBR sets (albedo + normal + roughness) work offline and need no licence. Upgrade to authored or CC0 maps for hero assets.
- **Audio.** Procedural Web Audio covers SFX and an adaptive score (explore / combat / boss layers that crossfade). Start audio only after the first user gesture.
- **Fonts.** Bundle open-licence fonts through npm rather than loading them from a CDN, so they work offline.
- **Draw calls.** Merge static meshes per bone and material, instance repeated props (columns, rocks, pots), and cache shared geometry across enemy instances.
- **Licences.** Keep an “Asset sources” table in the README: asset, source, licence.

## Core gameplay

Combat should feel responsive because every action has states, timing and feedback, not because damage numbers are high.

**Player controller**

- A state machine: locomotion, block, attack, heavy, dodge, air, land, hurt, special, finisher, interact, dead, victory.
- Buffer inputs for about 0.3 s so a press during an animation is not lost.
- Combos chain only inside a combo window. Dodge can cancel the recovery after the active frames.
- Camera-relative movement, light aim assist toward the nearest enemy in the input direction.
- Dodge with invulnerability frames; heavy attacks with brief super-armour.

**Feel**

- Hit-stop (40–120 ms), small camera shake, sparks and dust, weapon trails, impact sounds and floating damage numbers.
- Weapon hits as a swept arc in front of the attacker each active frame; each target hit at most once per swing.

**Enemy AI**

- States: idle, patrol, alert, approach, engage (circle at a ring distance), windup, strike, recover, retreat, block, hurt, stagger, dead.
- An attack-token budget: only one or two enemies commit to an attack at once.
- Every attack is telegraphed (glow, wind-up pose, a marker over the head), and heavy or unblockable attacks look different.
- Poise: enough damage staggers an enemy; a staggered, badly hurt enemy can be finished.
- Pool enemies per type and put far, unaware enemies to sleep (no AI, not drawn).

**Levels**

- Encounters with waves, gates that lock during fights, checkpoints that also clear what is behind them, hidden collectibles, breakables, one trap type and one puzzle per area, and lore the player can read.

## Boss design

A boss is a puzzle the player solves under pressure: the main damage comes from a mechanic, and trading blows only chips it.

- **One signature mechanic per boss**, taught by a hint and by the arena itself: lure fists onto steam vents, turn mirrors on a gaze, harpoon a wyrm when it rears, bait a charge into a pillar, return a thrown bolt with the shield.
- **Armour and openings.** Plain hits glance (about 45% damage). Staggers and openings take full damage or more (about 1.8x).
- **Perfect evade.** Rolling through an attack at the last moment gives slow motion, a little resource and a short opening (about 3.5 s, with a cooldown).
- **Readable attacks.** Every attack has a wind-up, a ground decal or glow, and a window after it. Unblockable attacks look different from blockable ones.
- **Phases** at about 66% and 33% health, each adding one new move, with health drops at each phase change.
- **Fair numbers.** Damage cannot skip a phase. The hero takes reduced damage in boss fights. A global pace factor slows the boss to lengthen telegraphs.
- **One tuning block** (for example `BOSS_TUNING`) for pace, damage taken, armour, opening length and cooldown, so difficulty can be changed without touching fight scripts.
- **Script fights as small coroutines** (`yield seconds`, `yield () => condition`) so each move reads like a beat sheet.
- **Test the mechanic, not just the health bar:** a scripted test that triggers the opening, the armour and the mechanic, and a simulated fight that wins through the mechanic alone.

## Controls, mobile and layout

The game must be fully playable on a phone held either way, with no rotate-device screen.

- **One input layer.** Gameplay reads actions (attack, dodge, block…), never raw keys. Keyboard (remappable), mouse with pointer lock on click, gamepad, and touch all feed the same actions.
- **Touch.** A floating analog stick on the left, a thumb-sized action cluster on the right, drag-to-look on the free right side. Track every finger by `pointerId`. Handle touch events that arrive without a position.
- **Landscape-first, portrait-safe.** Ask for landscape in the manifest and via the Screen Orientation API only when installed; never depend on it. In portrait, widen the camera’s field of view so the horizontal view stays usable.
- **Resizing.** Use `visualViewport` for size, recompute renderer and camera on every resize, never stretch the scene, and respect `env(safe-area-inset-*)`.
- **HUD.** Scale with the shorter screen side; move objectives and toasts so they never overlap health bars or buttons on small screens.
- **Menus.** Styled buttons with 44 px+ targets that respond on the first tap; visible focus for keyboard and gamepad.
- **Teach controls in place:** short hints the first time a mechanic appears, adapted to the device in use.

## Saves, PWA and offline

After the first visit the game must install and play with no network, and saves must survive updates.

- **Versioned saves.** Store a `version` field and a chain of migration functions; fill any missing fields from defaults so old saves always load.
- **Storage fallbacks.** IndexedDB first, localStorage if it is blocked, memory as a last resort (sandboxed previews block storage).
- **What to save:** currency, collectibles, owned and upgraded weapons, abilities, completed levels with best time and rank, the current checkpoint and cleared encounters, settings (separately).
- **Manifest:** name, icons (192, 512 and a maskable 512), `display: fullscreen`, `orientation: landscape`, theme colours.
- **Service worker:** precache every built file. A small Vite plugin writes the list of hashed files into `sw.js` at build time. Serve cache-first, fall back to the cached page for navigations.
- **Match cached files with `ignoreVary: true`.** Without it, module scripts (requested in CORS mode) miss the cache and the game fails offline.
- **Updates:** a new build must produce a new cache name; installed copies should fetch the update in the background and apply it on the next launch.
- Register the service worker only in production builds, and never let a refused registration stop the game.

## Performance

Aim for 60 fps on desktop and a steady 30–60 on mid-range phones, by measuring draw calls and adapting resolution rather than guessing.

- **Three presets** (Low / Medium / High) plus Auto from device hints: pixel-ratio cap, shadow-map size, bloom and grade on or off, particle budget, point-light count, terrain detail.
- **Dynamic resolution:** a frame-time monitor nudges render scale down when frames are slow and back up when there is headroom.
- **Watch draw calls** with `renderer.info`; about 150 per frame is comfortable on phones. Merge per material, instance repeats, and stop drawing sleeping or far enemies.
- **No allocation in the frame loop:** reuse vectors and typed arrays; particles in fixed ring buffers; pooled damage numbers and pickups.
- **Pre-compile shaders** (`renderer.compile`) during loading to avoid hitches in the first fight.
- **Dispose** level-owned geometry and textures on level change; keep shared cached assets.
- Keep post-processing light (bloom + one grade pass) and off on Low.

## Testing and verification

Nothing is called done until a scripted run in a real browser has played it and screenshots have been looked at.

- **Headless Chrome via Playwright** with software WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader`). Capture page errors and console errors on every run.
- **Step the clock, do not wait for it.** Software rendering is slow, so drive the game with `debugStep(seconds)` and render only the frames you screenshot.
- **Viewports:** 1280×720 desktop, 844×390 phone landscape with touch, 390×844 phone portrait with touch.
- **Pose viewer:** a dev page that renders characters in chosen clips side by side, to check models and animations before they reach the game.
- **Scripted flows:** new game, continue, each encounter and gate, checkpoint save, death and respawn, boss intro, every phase, defeat, level complete, saved results.
- **Mechanic tests:** for each boss, trigger its mechanic and assert the effect (opening length, armour ratio, stun, broken limb).
- **Offline test:** load the production build, set the browser offline, reload and start playing.
- **Regression suite in `dev/`** kept in the repo and run before every release; report draw calls and leftover scene objects after leaving a level.
- What automation cannot cover (real phones, iOS install, gamepads, feel) is listed as still to check, not ticked.

## Repository and deployment

The repo on GitHub is the source of truth, and Render deploys `main` automatically as a free static site.

1. **Connect GitHub to Claude first** (claude.ai → connectors → GitHub). With it, Claude can clone, branch and push directly. Without it, files have to be uploaded folder by folder through GitHub’s web pages, which is slow and splits work into many commits.
2. **Repo hygiene:** `.gitignore` for `node_modules/`, `dist/` and logs; a `README.md` and a `render.yaml` at the root.
3. **Always start from the latest `main`** before changing anything, because the project may have moved on since the last session.
4. **One branch and one pull request per change** (for example `boss-mechanics`), with a description that says what changed, the new numbers and how it was tested. Bump the version in `package.json` (semver) and add a README section for the release.
5. **Render static site:** build command `npm ci && npm run build` (or `npm install && npm run build`), publish directory `dist`, auto-deploy on `main`.
6. **Cache headers on Render:** `sw.js` → `Cache-Control: no-cache`; `/assets/*` → `public, max-age=31536000, immutable`. Set them in the dashboard’s Headers settings if the service was created there; `render.yaml` only applies to Blueprint deploys.
7. **Merge = deploy.** After merging, check the deploy log says “Deploy succeeded” and open the live URL. Use Render’s Rollback on the previous deploy if anything breaks.

## Handover checklist

Tick these before calling a release done.

- [ ] Original name, cast, story, art and music; no third-party game material anywhere
- [ ] Game launches with no console errors; loading bar, title and every menu work
- [ ] New game, continue, level select, pause, settings (graphics, audio, controls, remapping) and credits work
- [ ] Movement, combos, heavy, block, dodge, jump, special and finishers work on keyboard, mouse, touch and gamepad
- [ ] Enemy AI telegraphs and takes turns; boss mechanic, phases, defeat and level-complete screen work
- [ ] Death and respawn at the checkpoint; progress, settings and purchases survive a reload
- [ ] Production build passes; service worker precaches everything; offline reload and offline play work
- [ ] Desktop, phone landscape and phone portrait checked; no rotate-device message; no HUD overlap
- [ ] Draw calls and frame rate checked on Low and High
- [ ] README covers run, build, deploy, controls, asset sources and licences, test checklist and known limitations
- [ ] Version bumped, pull request merged, Render deploy succeeded, live URL opened
- [ ] Still to check on real hardware listed honestly (mid-range phone, iOS install, gamepads)
