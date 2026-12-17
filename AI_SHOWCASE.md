# AI Showcase — Engineering **Jetslash** with Junie

This document details the collaborative design workflow, architectural engineering decisions, and iterative polish milestones used to build **Jetslash** for the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 3: Event Mini Game)**.

---

## 1. Design-First AI Partnership & Iterative Visual Direction

Rather than settling for generic boilerplate, development combined systems-first architecture with tight visual iteration tailored to a live esports event booth:

1. **Three-Sector Visual Identity:** Instead of a 2D cursor-clicking aim trainer or chunky dark-dashboard clutter, **Jetslash** pairs its classic multi-band **Cloud9** stratosphere (soft cloud sprites, additive slipstream streaks, white-and-navy delta-wing interceptor) with two additional combat spaces: **ORBITAL**'s deep-space starfield, cyan planet horizon, and forward-swept twin-boom jet; and **NEBULA**'s warm magenta/coral/amber atmosphere and wider armored striker. All three use bespoke sector palettes, distinct enemy and boss silhouettes, and official **Cloud9 × JetBrains** SVG lockups.
2. **Hybrid 2D/3D Title-Slash & `Seamless Play Swoop`:** A single continuous `THREE.Scene` renders immediately on frame 0 (`index.html` + `JetslashEngine.ts`). On Attract entry, the 3D **Sky-Piercer** jet streaks horizontally across a razor-sharp 2D SVG **Jetslash** wordmark (`AttractOverlay.tsx`)—driving SVG `<clipPath>` shear rects and a glowing cyan-to-coral laser seam in lockstep with the jet's 3D nose coordinate (`TitleSlashRig.ts`)—halts cleanly past `"h"` in a `'YXZ'` top-planform pose (`-64°` bank), and barrel-rolls along a cubic Bezier curve directly into `(0, 0, PLAYER_Z)` on launch while an autonomous AI wingman dogfights in the corridor below.
3. **Pure Open-Sky Arcade UI (Zero SaaS Chrome):** Heavy bordered web-app cards, developer meme callsigns, and system fonts (`Inter`, `Roboto`, `Arial`) were stripped out in favor of open-sky corner HUD readouts, Gold/Silver/Bronze (`#1–#3`) podium accents, neutral arcade callsigns (`ACE`, `VIPER`, `NOVA`, ...), and self-hosted `@fontsource` Latin subsets (`Orbitron`, `Oxanium`, `Chakra Petch`, `Rajdhani`).

---

## 2. Key Technical Engineering Decisions

### A. Zero-Re-Render 60fps `ImperativeHudBridge`
React state reconciliation inside a `60fps` bullet-hell loop causes frame-time jitter when score tickers, weapon timers, and floating hit numbers update simultaneously.
- **Solution:** `JetslashEngine` runs inside a pure TypeScript fixed-timestep loop (`FIXED_DT = 1/60`, clamping tab-switch frame spikes to `<= 0.1s`) and pushes telemetry through `ImperativeHudBridge` directly into pre-mounted DOM/SVG element refs (`textContent`, `dataset`, SVG clip widths, cyan/crimson screen-edge hit-flash vignettes, and GPU-composited `scaleX` / `translate3d` transforms), including a pre-allocated `14`-node floating world-to-NDC score popup pool. React only re-renders on coarse screen phases (`ATTRACT`, `LAUNCHING`, `PLAYING`, `SCORE_CARD`).

### B. Fixed-Capacity `ObjectPool<T>`, Scratch Math & Winding-Safe Low-Poly Meshes
An 8-hour Cloud9 booth day can span `500+` back-to-back runs. Allocating `THREE.Mesh`, `Vector3`, or array iterators per wave would trigger V8 garbage-collection stutters and WebGL memory leaks.
- **Solution:** Every player bolt (`180`), wing rocket (`32`), rocket exhaust smoke puff (`96`), two-layer enemy threat orb (`190`), swept-wing enemy fighter/carrier hull (`64`), 3D power-up pickup (`18`), shrapnel shard (`140`), and shockwave ring (`32`) pre-allocates once at startup inside a swap-back dense `ObjectPool<T>`, paired with module-scope scratch vectors/colors (`_v3A`, `_v3B`, `_colorA`, `_colorB`) and winding-safe X-mirror geometry helpers (`mirrorGeometryX` / `mirrorExtrudeX`). A dedicated **55-run automated booth soak test** (`src/__tests__/ObjectPool.test.ts`) spawns full waves and boss attacks repeatedly and asserts `activeCount === 0` across every gameplay pool on `resetRun()`.

### C. Fair 2.5D Hit & Jet-Clash Resolution + Dynamic Wave-Aligned Drop Pacing
- **Fair Dodging & Unmistakable Clashes:** Visual roll banking (`±32°`) and hover bobbing are decoupled from deterministic 2D `(X, Z)` circle/ray collisions (`0.72` core hit radius, `~42%` of visual wingspan). Enemy threat orbs, sweeping Coral Laser Curtains, and direct jet-to-jet hull clashes trigger distinct shield-block shockwaves (`6.2`-unit bullet clear, Combo preserved) or non-run-ending hull hits (`1.2s` i-frames, one-tier weapon step-down, Combo reset).
- **Anti-Teleport Multi-Input Arbitration:** `InputManager` arbitrates simultaneously across Mouse, Keyboard, Web Gamepad API fightsticks, and Relative Touch Drag while capping lateral chase velocity at `38 units/sec`.
- **Non-Monotonous Upgrade Pacing:** `WaveDirector` pairs normalized `[0..1]` 3-act timing (`75s` and `60s` modes) with act-appropriate power-up pools and anti-repeat history so runs stay balanced without predictable identical drops or lanes.

### D. 100% Offline Procedural Web Audio Synthesizer
Venue Wi-Fi at gaming conventions is notoriously unreliable, and external audio files add loading latency.
- **Solution:** `WebAudioEngine` synthesizes all `17` arcade SFX events (filtered noise sweeps, twin-burner swoops, Firewall crystalline deflections, boss klaxons, and a live dual-oscillator `Refactor` beam hum) plus an adaptive stratosphere synth pulse using native Web Audio nodes synced live to `/staff` via `BroadcastChannel('jetslash-arcade')`.

### E. Zero-Backend Hosted `/card` & Base36 Highlight-Moment Serializer
Booth visitors want a commemorative share card they can pull up on their phone immediately without user accounts, cloud storage buckets, or backend APIs.
- **Solution:** During combat, `JetslashEngine` captures priority-ranked highlight moments (squadron wipes, turret pylon shatters, boss kills) as both a local WebGL canvas frame and a compact `HighlightMomentSnapshot` (act sky palette, player X/bank/active weapon bitmask, boss mode/HP/laser curtains, nearby enemies, and projectiles/impacts). `pilotCardUrl.ts` quantizes those coordinates into a `~30–50` character URL-safe base36 `snap` parameter (`[0-9a-z.]`) combined dynamically with `window.location.origin/card?...`, encoded via a zero-dependency GF(256) Reed-Solomon ISO/IEC 18004 QR generator (`qrEncoder.ts`), and procedurally recreated on a 2D `<canvas>` (`drawRecreatedMomentScene` in `renderPilotCardPng.ts`) on both `/card` and exported `1200×675` PNGs.

### F. `SectorConfig` Presets Without New Gameplay Pools
The three combat spaces need to feel different without duplicating the fixed-step simulation or changing the result flow.
- **Solution:** `SectorConfig.ts` centralizes each sector's sky, player, enemy, and boss presets. The existing player rig swaps hull subgroups; the existing 64-unit enemy pool uses sector-specific silhouettes and motion/fire tuning; the boss swaps chassis details and weighted attack preferences; and pickup icons remain unchanged while their outer housings vary. `SectorSelectorRail.tsx` draws animated 2D Canvas previews without creating WebGL contexts, and idle Attract Mode cycles sectors every `13.5s`; manual selection switches the live demo immediately and holds for `30s`. Sector IDs persist in leaderboard entries, appear as compact badges, and travel with `/card` URLs and recreated moment palettes.

---

## 3. Milestone Trail & Bug Catches During AI Execution

1. **Stage 1 — Offline Shell, Cross-Tab Sync & Operator Routes:** Scaffolded Vite + TypeScript (`strict: true`), self-hosted Latin `@fontsource` subsets, `ArcadeStore` (`localStorage` + `BroadcastChannel` + RFC-4180 CSV serializer), `/leaderboard`, and `/staff`.
2. **Stage 2 — 60fps Stratosphere Engine & Multi-Input Controls:** Built `StratosphereScene`, `SkyPiercerJet`, `CameraRig`, `InputManager`, and `TitleSlashRig` with cubic Bezier launch swoop choreography.
3. **Stage 3 — Pooled Ordnance, Wave Director, AI Pilot & `0x00 NULL-POINTER`:** Implemented all `6` stackable power-ups, squadron wipe tracking, autonomous `AIPilot`, and the 4-state `0x00 NULL-POINTER` boss fight. *Automated test catch:* picking up `OVERCLOCK` right after firing a standard bolt originally waited out the slower `0.125s` cooldown before accelerating; clamping `primaryCooldown` on activation made `OVERCLOCK` burst instantaneously.
4. **Stage 4 — Imperative HUD, Procedural Synth & Offline QR/PNG Exporter:** Connected `CombatHud`, `WebAudioEngine`, `CollectorScoreCard`, and custom Reed-Solomon QR + `1200×675` PNG card rendering.
5. **Stage 5 — Arcade Visual Polish, Dynamic Pacing & Mobile `/card` Moment Recreation:** Replaced early low-poly rock clutter and 3D block text with volumetric cloud sprites, slipstream streaks, a Wave 2 sunset-twilight atmosphere blend, official `Cloud9 × JetBrains` SVG lockups, and the crisp 2D/3D synced `Jetslash` wordmark; fixed mirrored `ExtrudeGeometry` face-winding normals (`mirrorGeometryX`) and elevated the Attract camera + upper-corridor fire gate so enemy squadrons fly visibly from the top of the screen; widened `Multi-Thread` to `-22° / 0° / +22°` with distinct 3D pickups; randomized `0x00 NULL-POINTER` attack sequences, sweep directions, and `<40%` HP enrage tempo; styled `#1–#3` podium rows; and added the zero-backend `/card` route with base36 highlight-moment QR serialization plus SPA fallback rewrites (`vercel.json`, `public/_redirects`).
6. **Stage 6 — Three Selectable Combat Sectors:** Added typed `STRATOSPHERE`, `ORBITAL`, and `NEBULA` presets; Canvas selector previews and 13.5-second idle cycling; swappable player, enemy, and boss silhouettes with sector-specific movement and attack weights; sector-aware leaderboard and `/card` metadata; and regression coverage for cycling, persistence, combat variants, and the retained object-pool architecture. Current validation: `27` Vitest tests across `4` suites, including the 55-run pool soak test.
