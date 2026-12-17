---
sessionId: session-261217-151859-nw0x
---

# Requirements

### Overview & Goals
**Jetslash** is a booth-ready, full-viewport 3D/2.5D angled vertical arcade jet shooter built for the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 3: Event Mini Game)**. Designed specifically to break away from generic 60-second 2D target-clicking clones, Jetslash pairs a sunlit **Cloud9** high-altitude stratosphere interceptor aesthetic with high-contrast **JetBrains** coral, magenta, violet, and amber digital-hazard accents—delivering instant 2-second visual comprehension for booth spectators, zero tutorial friction for walk-up players, and a deep score-optimization ceiling that drives repeat queue runs.

### Scope
#### In Scope
- **Signature 3D Title-Slash Entry (`Seamless Play Swoop`):** Live 3D **Sky-Piercer C9** jet slicing horizontally through dimensional **JETSLASH** title text on Attract entry, coming to a clean stop at the end of the letter `"h"`, and diving directly into the player flight lane as the camera swoops behind it on game start.
- **Live Attract Mode AI Demo Pilot:** Continuous 60fps background flight combat where an autonomous pilot banks, dodges enemy patterns, collects power-ups, and fires upgraded ordnance so passersby immediately grasp gameplay.
- **75-Second (or Staff-Configurable 60-Second) 3-Act Booth Run:**
  - `0–25s` (`0–20s` in 60s mode): **Wave 1 — Stratosphere Breach** (approachable Bug Drone formations + early weapon drop).
  - `25–50s` (`20–40s` in 60s mode): **Wave 2 — Glitch Storm** (faster Glitch Interceptors, armored Compiler Carriers, dense squadron clear bonuses, rapid power-up rotation).
  - `50–75s` (`40–60s` in 60s mode): **Boss Climax — `0x00 NULL-POINTER` Dreadnought** (segmented Boss HP bar, destructible wing pylons, telegraphed sweeping coral laser curtains, and high-value violet reactor vulnerability windows).
- **Six Distinct Real Power-Ups:** `Overclock` (Rapid Fire), `Double Shot`, `Multi-Thread` (Triple Shot), `Payload` (Explosive Rockets), `Refactor` (Continuous Piercing Laser), and `Firewall` (Diegetic 2-hit hexagonal shield dome).
- **Simultaneous 4-Way Booth Controls:** Mouse Pointer X tracking, Keyboard (`A`/`D` + `Left`/`Right`), Web Gamepad API (arcade sticks & controllers), and Relative Touch Drag—plus automatic primary fire.
- **Score-Attack Skill Ceiling & Collector Score Card:** Combo multipliers (`x1.0` to `x8.0`), enemy tier values, squadron wipe bonuses, power-up bonuses, continuous boss damage + core-window multipliers, massive Boss Defeated + speed-kill bonuses, Rank (`S+`–`C`), Boss HP % remaining readout, local Top 10 persistence, and offline downloadable **Collector Pilot Card (PNG + embedded QR)**.
- **Three Clean Routes (Zero Query Params):** `/` (Attract -> Play -> Score Card), `/leaderboard` (live-synced second-monitor Hall of Fame), and `/staff` (hidden Cloud9 Operator Console with mute/volume, 60s/75s toggle, reset, and CSV prize export).
- **100% Offline & Open-Source Hackathon Package:** Procedural low-poly 3D meshes, procedural Web Audio API SFX & adaptive synth soundtrack, self-hosted `@fontsource` arcade typography, `MIT` license, `README.md`, and `AI_SHOWCASE.md`.

#### Out of Scope
- External backend servers, user authentication, cloud databases, or third-party API keys.
- Multi-axis pitch/altitude flight controls or manual weapon-switching buttons that add booth learning friction.
- Generic SaaS UI conventions (rounded glass/white cards, scrollbars, navigation headers/footers, or system fonts such as Inter, Roboto, or Arial).

### User Stories
- **As a booth passerby**, I want to see a crisp white-and-cyan jet weaving through neon coral/magenta enemy fire beneath a slashed 3D **JETSLASH** logo so that I understand and want to play the game within 2 seconds.
- **As a first-time walk-up player**, I want to grab whichever input device is in front of me (mouse, keyboard, arcade stick, or touchscreen) and immediately dodge and shoot through a full 75-second crescendo ending in a giant boss battle without reading instructions or getting kicked out early by a single hit.
- **As a competitive high-score chaser**, I want to protect my `x8.0` combo multiplier with `Firewall` shields, stack `Overclock` + `Multi-Thread` + `Payload` / `Refactor`, and punish the boss's exposed reactor core windows so that I can actually defeat `0x00 NULL-POINTER` before time expires and claim `#1` on the Hall of Fame monitor.
- **As a Cloud9 booth operator**, I want a dedicated `/staff` console and `/leaderboard` display route so that I can switch runs to `60s` during peak lines, adjust booth audio, broadcast live rankings on an overhead screen, and export clean CSV data for prize giveaways.

### Functional Requirements
1. **Visual Art Direction & Dual-Brand Identity (`Sharp Low-Poly`):**
   - **Player & Environment (Cloud9):** Faceted matte-white and `#00AEEF` cyan **Sky-Piercer C9** interceptor banking over a sunlit high-altitude azure/cobalt cloud corridor (`#0B1D3A` -> `#1E64B4` -> `#BAE6FD`).
   - **Threats & Boss (JetBrains Energy Spectrum):** Obsidian/charcoal faceted hulls accented strictly with vivid **Coral (`#FF318C`)**, **Magenta (`#EC1C65`)**, **Hyper Violet (`#8B5CF6`)**, and **Warning Amber (`#FF8800`)** so threats never blend into player projectiles or sky tones.
   - **Arcade Typography (Offline Self-Hosted):** `@fontsource/orbitron` (hero titles, wave banners, rank emblems), `@fontsource/oxanium` (tabular-numeral 60fps score, timer, combo, boss HP %), `@fontsource/chakra-petch` (arcade prompts, power-up callouts, leaderboard rows), and `@fontsource/rajdhani` (compact collector card telemetry and `/staff` operator controls).
2. **Attract Mode & Seamless Play Swoop (`/`):**
   - Loads directly into the live 60fps 3D scene with zero loading-screen SaaS chrome.
   - Upper foreground displays extruded 3D **JETSLASH** lettering; on Attract entry, the hero jet slashes horizontally right through the letters (leaving a glowing cyan plasma cut) and settles into an idle hover at the terminal stroke of `"h"`, while an AI wingman pilot actively fights in the corridor below.
   - Any launch input (Click, Tap, `Space`, `Enter`, `A`/`D`/Arrows, or Gamepad Start/A) ignites twin afterburners on the `"h"`-perched jet, executing a smooth dive into the active player lane while the camera swoops into tactical chase lock (`~50°` pitch).
3. **Arcade Hit Model & Fair Dodging:**
   - All gameplay collisions resolve on a deterministic 2D horizontal plane (`X, Z`) with forgiving player core hitboxes (`~45%` of visual wingspan) so visual roll/banking never creates unfair hits.
   - **Booth-Friendly Hit Resolution:** Because runs are fixed-duration (`75s` or `60s`) score attacks, taking an unshielded hit **never terminates the run early**; instead, it triggers a hull-glitch flash + micro screen-shake, grants `1.2s` of invulnerability frames, steps down one active weapon tier, and **resets the Combo Multiplier to `x1.0`**.
4. **Power-Up Arsenal (`8–10s` active duration, visually distinct & stackable):**
   - **Overclock (Rapid Fire):** Doubles primary cannon cadence with white-hot cyan bolts and wing heat-vent trails; stacks multiplicatively with `Double Shot` or `Multi-Thread`.
   - **Double Shot:** Parallel twin wing-cannon streams widening horizontal coverage.
   - **Multi-Thread (Triple Shot):** 3-way angled spread (`-12° / 0° / +12°`) ideal for wiping drone squadrons; supersedes `Double Shot` while refreshing spread timer.
   - **Payload (Rocket):** Autonomous wing-mounted heavy missiles fired alongside primary guns; detonates in an AoE blast dealing bonus stagger damage to clusters and boss pylons.
   - **Refactor (Laser):** Continuous piercing cyan-violet nose beam dealing high-frequency tick damage through entire columns of enemies and directly into the boss core.
   - **Firewall (Shield):** Grants up to `2` hit-absorption charges rendered **diegetically** as a faceted `#38BDF8` dome around the jet; absorbing a hit triggers a radial shockwave and **preserves the active Combo Multiplier**.
5. **Scoring Architecture & Boss Balance:**
   - **Combo Multiplier:** Climbs smoothly (`x1.0` -> `x2.0` -> `x4.0` -> `x8.0`) on consecutive kills and boss hits; resets to `x1.0` on unshielded damage.
   - **Point Sources:** `Bug Drone` (`100`), `Glitch Interceptor` (`250`), `Compiler Carrier` (`400`), **Squadron Wipe Bonus** (`+1,000`), **Power-Up Pickup** (`+300`, or `+750` Overload if already active), continuous **Boss Hull Hit** (`+40/hit`), **Exposed Violet Reactor Hit** (`+100/hit` — `2.5x` score & `2x` HP damage), **Wing Pylon Destroyed** (`+3,000` each + hit-stop), and **Boss Defeated Climax Bonus** (`+25,000` + `+500 × seconds remaining`).
   - **Tuned Boss HP Curve:** Balanced so casual runs typically finish with `15%–45%` Boss HP remaining, whereas skilled players maintaining `x6–x8` combos and unloading power-ups into exposed core windows destroy `0x00 NULL-POINTER` in the final `3–10` seconds.
6. **Collector Score Card & Multi-Route Sync:**
   - Run completion transitions smoothly into a victorious flyby camera and presents an angular esports **Collector Score Card** displaying Final Score, Rank (`S+`, `S`, `A`, `B`, `C`), Max Combo, Squadron Wipes, Boss Defeated / `BOSS HP LEFT: XX%` badge, 3–6 character Callsign input, Top 10 table preview, and an offline **"SAVE PILOT CARD (PNG)"** button (with locally rendered QR code).
   - After `25s` of inactivity on the Score Card, `/` automatically resets into Attract Mode + Title-Slash so the booth cabinet is always ready for the next visitor.
   - `/leaderboard` updates instantaneously in a second browser window via `BroadcastChannel` + `localStorage` events; `/staff` provides live operator controls and one-click CSV download.

### Non-Functional Requirements
- **Locked 60fps & Multi-Hour Booth Soak Stability:** Zero React re-renders inside the combat loop; pre-allocated object pools and reusable scratch Three.js math primitives prevent GC frame-time spikes; explicit WebGL resource disposal prevents memory growth across 500+ consecutive runs.
- **100% Offline Resilience:** Zero external CDN fonts, external audio files, external 3D model fetches, or external QR APIs—everything bundles locally via Vite and works with Wi-Fi unplugged.
- **Hackathon Submission Readiness:** Clean repository structure, permissive `MIT` license, reproducible `npm install && npm run build`, clean `.gitignore`, and a clear `AI_SHOWCASE.md` documenting architecture and AI development milestones.

# Technical Design

### Current Implementation
`/home/freed/Practice/JetSlash` is currently an empty greenfield directory containing only IntelliJ project metadata (`JetSlash.iml` and `.idea/*`), running on Node `v24.18.0` and npm `11.16.0`. All build tooling, application routes, 3D WebGL engine modules, audio synthesis, and tests will be established cleanly from scratch.

### Key Decisions
1. **Imperative HUD Bridge over a Decoupled 60fps Three.js Engine:**
   - **Chosen Approach:** Mount raw `THREE.WebGLRenderer` onto a single `<canvas>` ref inside `/` and run simulation + rendering inside a pure TypeScript fixed-timestep loop (`JetslashEngine`). High-frequency combat telemetry (score, countdown timer, combo bar, active weapon timers, boss HP bar, floating score callouts) writes directly to registered DOM element refs and CSS custom properties (`--combo-fill`, `--boss-hp`, `--shield-tier`) at 60fps, while React only re-renders on coarse phase transitions (`ATTRACT`, `LAUNCHING`, `PLAYING`, `SCORE_CARD`).
   - **Rationale:** Guarantees zero React virtual-DOM reconciliation overhead during 60fps bullet-hell peaks while retaining razor-sharp HiDPI vector typography (`Oxanium` / `Orbitron`) readable from 3 meters away.
2. **Procedural `Sharp Low-Poly` Geometry + Pre-Allocated `ObjectPool` Architecture:**
   - **Chosen Approach:** Construct the **Sky-Piercer C9** jet, volumetric **JETSLASH** title blocks, enemies, ordnance, and **0x00 NULL-POINTER** boss from merged/shared `THREE.BufferGeometry` primitives with flat-shaded + emissive-accent materials, backed by fixed-capacity `ObjectPool<T>` registries and shared module-scope scratch math objects (`_v3A`, `_v3B`, `_box2`, `_mat4`).
   - **Rationale:** Eliminates asynchronous `.glb` network/disk stalls, guarantees instant cold boot, keeps total bundle size tiny, and eliminates V8 garbage-collection stutters across hundreds of booth runs.
3. **Unified 3D Scene for Attract AI, Title-Slash, and Active Play (`Seamless Play Swoop`):**
   - **Chosen Approach:** Keep a single continuous `THREE.Scene` alive across `ATTRACT -> LAUNCHING -> PLAYING -> SCORE_CARD`. During `ATTRACT`, `TitleSlashRig` animates the hero jet slicing through foreground **JETSLASH** geometry to rest on `"h"` while `AIPilot` flies a secondary/corridor pass below; on launch (`0.85s` `LAUNCHING` tween), the hero jet peels off `"h"` along a cubic Bezier curve directly into the player origin `(0, 0, Z_PLAYER)` while `CameraRig` slerps into the `50°` tactical chase angle and `WaveDirector` resets cleanly to `t = 0`.
   - **Rationale:** Delivers an unmistakable arcade-cabinet "camera swoop" feel with zero canvas teardown or black-screen flicker.
4. **2.5D Deterministic Plane Collisions + Diegetic Combat Feedback:**
   - **Chosen Approach:** Constrain gameplay entities to a flat logical plane (`x ∈ [-14, 14]`, `z ∈ [-42, 10]`) using fast AABB / circle-segment checks (`Refactor` beam uses continuous ray-width vs circle/AABB overlap), while applying visual-only pitch, roll, vertical bobbing, hit-stop (`45ms` simulation pause on boss pylon shatter while camera shake continues), and a 3D hexagonal `Firewall` dome directly parented to the player jet.
   - **Rationale:** Keeps dodging 100% crisp and fair under angled perspective while maximizing 3D visual juice.
5. **100% Offline Procedural Web Audio + Cross-Tab `BroadcastChannel` State:**
   - **Chosen Approach:** Synthesize all SFX and a 3-stem intensity-layered arcade pulse (`Wave 1` -> `Wave 2` -> `Boss`) via the native Web Audio API (`OfflineAudioContext` pre-rendered buffers for transient impacts + live oscillators/filters for `Refactor` laser hum and music pulse), and synchronize scores + operator settings across `/` and `/leaderboard` + `/staff` using `localStorage` paired with `BroadcastChannel('jetslash-arcade')`.
   - **Rationale:** Zero audio file load failures when offline, instant mute/volume response from `/staff`, and zero-latency Hall of Fame updates on dual-monitor booth setups.

### Proposed Changes
- **Engine Core & Camera (`src/engine/core/`):** Fixed `1/60s` simulation step (clamping raw frame `dt <= 0.1s` so background tab switches never explode physics) with interpolated visual transforms. `CameraRig` applies subtle horizontal follow (`x * 0.18`), roll counter-bank, trauma-based exponential decay screen-shake, and smooth state-keyframe interpolation between Attract, Play, Boss Intro, and Score Card flyby angles.
- **Wave Director & AI Demo Pilot (`src/engine/director/`):** Deterministic timeline scheduler driven by normalized run progress so switching between `75s` and `60s` in `/staff` scales Wave 1 (`0–33.3%`), Wave 2 (`33.3–66.7%`), and Boss Climax (`66.7–100%`) seamlessly without starving the player of power-ups before the boss arrives. `AIPilot` evaluates a lightweight potential-field threat scan over active enemy bullets and canisters to dodge convincingly and showcase weapon pickups during `ATTRACT`.
- **Weapons, Enemies & `0x00 NULL-POINTER` Boss (`src/engine/weapons/`, `src/engine/entities/`):**
  - Weapon controller tracks independent remaining timers per power-up slot so e.g. `Overclock` + `Multi-Thread` + `Payload` + `Firewall` operate concurrently with clear visual layering and diegetic curved wing-side duration meters.
  - `NullPointerBoss` runs a deterministic state machine cycling through: (1) **Entry Descent & Siren** (`1.5s`), (2) **Twin Coral Laser Curtain Sweep** (`0.75s` translucent floor warning lanes before lethal beam ignition, leaving safe strafe gaps), (3) **Core Exposed Vulnerability Window** (`3.5s` armored shutter retraction revealing pulsing `#8B5CF6` violet core for `2x` damage + `2.5x` points), and (4) **Glitch Escort & Radial Magenta Salvo**.
- **Collector Pilot Card & Offline QR Renderer (`src/ui/card/`):** Renders a crisp `1200×675` angular Cloud9 × JetBrains commemorative PNG onto an offscreen `<canvas>` containing Rank badge, Callsign, Score, Max Combo, Boss status, and a lightweight self-contained QR matrix encoder (`src/ui/card/qrEncoder.ts`, Byte-mode Version 2–4 ECC-L) pointing to the project/hackathon URL—requiring zero external libraries or network access.

### Data Models / Contracts
```ts
export type GamePhase = 'ATTRACT' | 'LAUNCHING' | 'PLAYING' | 'SCORE_CARD';

export type RunDurationSec = 60 | 75;

export type PowerUpType =
  | 'OVERCLOCK'     // 2x primary fire rate
  | 'DOUBLE_SHOT'   // Parallel twin bolts
  | 'MULTI_THREAD'  // 3-way angled spread
  | 'PAYLOAD'       // Wing-mounted AoE rockets
  | 'REFACTOR'      // Continuous piercing laser beam
  | 'FIREWALL';     // 2-charge diegetic hexagonal shield dome

export type PilotRank = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface OperatorConfig {
  runDurationSec: RunDurationSec; // Default: 75
  muted: boolean;                 // Default: false
  masterVolume: number;           // 0.0 to 1.0, default: 0.8
  autoReturnAttract: boolean;     // Default: true (25s idle on Score Card)
}

export interface RunSummary {
  score: number;
  rank: PilotRank;
  maxCombo: number;
  kills: number;
  squadronWipes: number;
  powerUpsCollected: number;
  bossDefeated: boolean;
  bossHpRemainingPct: number;     // 0 if defeated, 1..100 otherwise
  durationPlayedSec: number;
  configuredDurationSec: RunDurationSec;
}

export interface LeaderboardEntry extends RunSummary {
  id: string;
  callsign: string;               // 3-6 uppercase arcade characters
  createdAtIso: string;
}

export interface HudImperativeSink {
  updateFrame(snapshot: {
    score: number;
    timeRemainingSec: number;
    combo: number;
    comboProgress01: number;
    shieldCharges: number;
    activeTimers: Partial<Record<Exclude<PowerUpType, 'FIREWALL'>, number>>;
    bossActive: boolean;
    bossHp01: number;
    bossCoreExposed: boolean;
  }): void;
  triggerBanner(title: string, subtitle?: string, tone?: 'c9' | 'jb' | 'boss'): void;
  spawnScorePopup(ndcX: number, ndcY: number, label: string, accent: string): void;
}
```

### File Structure
```text
/home/freed/Practice/JetSlash/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── LICENSE
├── README.md
├── AI_SHOWCASE.md
└── src/
    ├── main.tsx
    ├── App.tsx                         # Clean BrowserRouter: /, /leaderboard, /staff
    ├── styles/
    │   └── arcade.css                  # Full-bleed 100vw x 100vh chamfered UI & Fontsource imports
    ├── routes/
    │   ├── ArcadeRoute.tsx             # / host: WebGL canvas + Imperative HUD + Score Card
    │   ├── LeaderboardRoute.tsx        # /leaderboard: Second-monitor live Hall of Fame
    │   └── StaffRoute.tsx              # /staff: Hidden Cloud9 Operator Console & CSV export
    ├── engine/
    │   ├── core/
    │   │   ├── JetslashEngine.ts       # Main Three.js orchestrator, fixed-step loop, lifecycle
    │   │   ├── CameraRig.ts            # Angled chase cam, banking, swoop transitions, shake
    │   │   ├── InputManager.ts         # Simultaneous Mouse, Keyboard, Gamepad, Touch Drag
    │   │   └── MathScratch.ts          # Pre-allocated scratch vectors/boxes for zero-GC math
    │   ├── pools/
    │   │   └── ObjectPool.ts           # Generic fixed-capacity pool with reset/release hooks
    │   ├── entities/
    │   │   ├── SkyPiercerJet.ts        # Cloud9 low-poly hero jet, afterburners, Firewall dome
    │   │   ├── EnemyFleet.ts           # BugDrone, GlitchInterceptor, CompilerCarrier pools
    │   │   ├── ProjectileField.ts      # Pooled player bolts, rockets, laser beam, enemy shots
    │   │   ├── PowerUpCanisters.ts     # Floating 3D coded pickups with magnetic near-pull
    │   │   └── NullPointerBoss.ts      # 0x00 NULL-POINTER boss, pylons, laser curtains, core
    │   ├── weapons/
    │   │   └── WeaponSystem.ts         # 6-weapon timers, stacking logic, fire cadence
    │   ├── director/
    │   │   ├── WaveDirector.ts         # 0-25s / 25-50s / 50-75s (and 60s) wave & drop timeline
    │   │   ├── ScoreSystem.ts          # Combo curve, rank thresholds, boss & wipe bonuses
    │   │   └── AIPilot.ts              # Attract Mode autonomous dodging & firing agent
    │   └── vfx/
    │       ├── StratosphereScene.ts    # Sky dome, scrolling low-poly cloud strata, speed lines
    │       ├── TitleSlashRig.ts        # 3D JETSLASH geometry + jet slash-and-park on "h"
    │       └── ExplosionPool.ts        # Pooled faceted shrapnel & shockwave rings
    ├── audio/
    │   └── WebAudioEngine.ts           # Offline procedural SFX buffers + 3-phase synth pulse
    ├── state/
    │   └── ArcadeStore.ts              # localStorage + BroadcastChannel sync + CSV builder
    ├── ui/
    │   ├── CombatHud.tsx               # Chamfered DOM HUD shell bound to HudImperativeSink
    │   ├── ImperativeHudBridge.ts      # Zero-allocation ref writer & pooled popup manager
    │   ├── AttractOverlay.tsx          # Minimal arcade "SLASH TO LAUNCH" prompt & Top-3 ticker
    │   ├── CollectorScoreCard.tsx      # End-of-run Rank, Boss HP %, Callsign input, PNG button
    │   └── card/
    │       ├── renderPilotCardPng.ts   # Offline 1200x675 Canvas collector card exporter
    │       └── qrEncoder.ts            # Self-contained offline QR matrix generator
    └── __tests__/
        ├── ArcadeStore.test.ts
        ├── ObjectPool.test.ts
        ├── ScoreAndTimeline.test.ts
        └── InputAndWeapons.test.ts
```

### Architecture Diagram
The Three.js `JetslashEngine` drives 60fps simulation, pooled 3D entities, procedural Web Audio triggers, and imperative DOM HUD refs directly without touching React reconciliation; React renders only coarse screen overlays and the sibling `/leaderboard` and `/staff` routes synchronized via `ArcadeStore`.

```mermaid
graph TD
  Router[React Router: /, /leaderboard, /staff] --> ArcadeRoute[ArcadeRoute /]
  Router --> LeaderboardRoute[LeaderboardRoute /leaderboard]
  Router --> StaffRoute[StaffRoute /staff]

  ArcadeRoute -->|Canvas Ref & Phase Callbacks| Engine[JetslashEngine 60fps Loop]
  Input[InputManager: Mouse, Key, Pad, Touch] --> Engine
  AIPilot[AIPilot Attract Agent] --> Engine

  Engine --> Director[WaveDirector & ScoreSystem]
  Engine --> Pools[ObjectPools: Jets, Enemies, Weapons, Boss, VFX]
  Engine --> TitleRig[TitleSlashRig & CameraRig]
  Engine -->|Direct DOM & CSS-Var Writes| HudBridge[ImperativeHudBridge]
  Engine -->|Procedural Triggers| Audio[WebAudioEngine]

  HudBridge --> CombatHud[CombatHud DOM Elements]
  Engine -->|Phase Change & RunSummary| Store[ArcadeStore: localStorage + BroadcastChannel]
  Store <--> LeaderboardRoute
  Store <--> StaffRoute
  Store --> Audio
```

### Risks
- **GPU & Heap Memory Growth Over Hundreds of Booth Runs:** Repeatedly instantiating `THREE.Mesh`, `BufferGeometry`, or `ShaderMaterial` per wave would leak GPU memory over an 8-hour event day. *Mitigation:* Pre-allocate all enemy, projectile, canister, and explosion meshes once at boot inside `ObjectPool`, toggle `.visible` and offscreen transforms on release, and verify zero active-count drift on `resetRun()`.
- **Mouse / Touch Instant-Teleport Trivializing Boss Laser Curtains:** Unclamped `1:1` cursor mapping would let mouse users warp across laser beams in a single frame without crossing them. *Mitigation:* `InputManager` tracks target X from cursor/touch delta while `SkyPiercerJet` chases target X at a high, snappy capped lateral velocity (`38 units/sec`) so movement feels instantaneous yet physically crosses hazard lanes fairly.
- **High-Refresh Displays (120Hz / 144Hz / 240Hz Booth Monitors):** Binding movement or weapon cooldowns directly to `requestAnimationFrame` count would double game speed on 144Hz monitors. *Mitigation:* Strict fixed-timestep physics accumulator (`FIXED_DT = 1 / 60`) decoupled from render refresh rate.
- **Browser Web Audio Autoplay Lock on Kiosk Boot:** Browsers suspend `AudioContext` until the first user gesture. *Mitigation:* Attract Mode starts visually at full 60fps even while `AudioContext` is suspended, and `InputManager` resumes `WebAudioEngine` automatically on the very first pointer move/click, key press, touch, or gamepad interaction.

# Testing

### Validation Approach
All validation will be performed deterministically by the AI Agent using three layers:
1. **Automated Unit & Simulation Tests (`vitest`):** Headless fast tests exercising pure TypeScript engine logic (`ObjectPool`, `WaveDirector`, `ScoreSystem`, `WeaponSystem`, `InputManager`, `ArcadeStore`, `qrEncoder`) without requiring a physical GPU.
2. **Static Type & Offline Bundle Verification (`tsc -b && vite build`):** Strict TypeScript compilation (`noUnusedLocals`, `noUnusedParameters`, `strict: true`) and production asset inspection confirming zero external font/audio/CDN URLs.
3. **Headless Browser & Multi-Route Runtime Verification:** Launching the production preview server and inspecting `/`, `/leaderboard`, and `/staff` to confirm WebGL canvas initialization, zero console/page errors, phase transitions (`ATTRACT` -> `LAUNCHING` -> `PLAYING` -> `SCORE_CARD`), cross-tab `localStorage` propagation, and CSV/PNG generation.

### Key Scenarios
- **Title-Slash & Seamless Launch (`/`):** Verify `/` boots straight into `ATTRACT` with the 3D jet executing the horizontal slash to rest on `"h"` while `AIPilot` steers and fires in the flight corridor; triggering Start transitions through `LAUNCHING` (`0.85s`) into `PLAYING` at `t = 0` with full player control.
- **75s vs 60s Timeline & Boss Climax:** Simulate a complete `75s` run and a `/staff`-configured `60s` run through `WaveDirector`; verify Wave 1, Wave 2, weapon canister spawns, and `0x00 NULL-POINTER` entry occur at exact proportional timestamps (`0/25/50s` vs `0/20/40s`) and conclude cleanly at `0.00s` (or earlier upon boss destruction).
- **Six Power-Ups & Firewall Combo Protection:** Verify each of the 6 power-up pickups activates its distinct firing behavior/duration, `Firewall` grants up to `2` hit-absorbing shield charges that preserve the active Combo Multiplier on impact, and unshielded hits reset Combo to `x1.0` with `1.2s` invulnerability frames rather than ending the run.
- **Leaderboard Sync & Operator Console (`/leaderboard` & `/staff`):** Submit a score on `/`, verify Rank (`S+`–`C`) and Boss HP % remaining populate accurately, confirm `/leaderboard` reflects Top 10 ordering, and verify `/staff` duration toggle, volume/mute persistence, guarded reset, and RFC-4180 CSV output.
- **Collector Card & Auto-Return:** Trigger Score Card completion, verify offline PNG canvas rendering + QR matrix generation succeeds without network requests, and confirm the `25s` inactivity timer returns `/` automatically to `ATTRACT`.

### Edge Cases
- **Consecutive Booth Soak Reset (`50+` Simulated Resets):** Run `engine.resetRun()` 50 times in an automated test after spawning full waves of bullets, enemies, rockets, and boss attacks, asserting `activeCount === 0` across every `ObjectPool` with zero orphaned entities or lingering timers.
- **Tab Backgrounding / Large Frame Delta Spike:** Feed a `3.5s` `requestAnimationFrame` delta into `JetslashEngine.tick()` and verify the delta clamp (`<= 0.1s`) prevents timer skips or player tunneling out of corridor bounds.
- **Simultaneous Conflicting Inputs:** Feed keyboard left strafe followed immediately by mouse movement or gamepad stick deflection into `InputManager`, confirming clean last-active-device arbitration without jitter.
- **Corrupted or Empty `localStorage`:** Seed malformed JSON into `localStorage` keys and verify `ArcadeStore` falls back gracefully to default `OperatorConfig` and seeded arcade rival high scores without throwing.

### Test Changes
- Add `src/__tests__/ObjectPool.test.ts` validating fixed-capacity allocation, reuse on release, exhaustion fallback safety, and full-pool `releaseAll()` across repeated runs.
- Add `src/__tests__/ScoreAndTimeline.test.ts` validating combo multiplier growth/reset, squadron wipe bonuses, `0x00 NULL-POINTER` exposed-core `2x` damage / `2.5x` score math, Boss Defeated speed-kill bonus, Rank `S+`–`C` cutoffs, and `75s`/`60s` wave phase scaling.
- Add `src/__tests__/InputAndWeapons.test.ts` validating 4-mode input arbitration, lateral speed clamping, weapon timer stacking (`Overclock` + `Multi-Thread` + `Payload`), and `Firewall` shield charge decrements.
- Add `src/__tests__/ArcadeStore.test.ts` validating Top 10 sorting, callsign sanitization, operator config persistence, `BroadcastChannel` sync payloads, and CSV export formatting.

# Delivery Steps

### ✓ Step 1: Scaffold offline arcade shell, cross-tab store, and /leaderboard + /staff routes
The React, Vite, TypeScript, and `react-router-dom` arcade shell runs completely offline with chamfered esports styling, cross-tab `localStorage`/`BroadcastChannel` synchronization, a working `/staff` Operator Console, and a live-updating `/leaderboard` Hall of Fame display.

- Initialize the Vite + React + TypeScript project (`three`, `@types/three`, `react-router-dom`, `vitest`) alongside self-hosted offline `@fontsource` packages (`orbitron`, `oxanium`, `chakra-petch`, `rajdhani`), `MIT` `LICENSE`, and clean `.gitignore` rules.
- Create the full-bleed `100vw × 100vh` (`overflow: hidden`) arcade styling foundation in `src/styles/arcade.css` using angular `clip-path` chamfered plates, high-contrast Cloud9 (`#00AEEF`, `#F8FAFC`) + JetBrains (`#FF318C`, `#EC1C65`, `#8B5CF6`, `#FF8800`) tokens, and tabular HUD numerals—banning generic SaaS cards, scrollbars, and system web fonts.
- Implement `src/state/ArcadeStore.ts` to manage Top 10 leaderboard persistence, operator configuration (`75s` vs `60s` run duration, mute, master volume `0–100%`, attract auto-return), RFC-4180 CSV export serialization, and instant cross-window sync via `BroadcastChannel('jetslash-arcade')` + `storage` events.
- Build `/leaderboard` (`src/routes/LeaderboardRoute.tsx`) for 3-meter second-monitor readability (Rank emblems `S+`–`C`, Callsign, Score, Max Combo, Boss Defeated / Boss HP % badge) and `/staff` (`src/routes/StaffRoute.tsx`) for Cloud9 booth operators (duration toggle, audio sliders, guarded leaderboard reset, seed demo scores, CSV prize export).
- Add `vitest` unit tests covering `ArcadeStore` score ranking, Top 10 truncation, Rank threshold calculation, cross-tab event dispatch, and CSV escaping.

### ✓ Step 2: Build 60fps Three.js stratosphere engine, multi-input rig, and Title-Slash swoop
Opening `/` launches a locked-60fps sharp low-poly 3D stratosphere scene where the Sky-Piercer C9 jet slashes through volumetric **JETSLASH** lettering to park on the `"h"` and dives seamlessly into player control across mouse, keyboard, gamepad, and touch inputs.

- Implement `src/engine/core/JetslashEngine.ts` and `CameraRig.ts` with a React-decoupled `requestAnimationFrame` + fixed-timestep (`1/60s`) accumulator, programmable `hitStop` freeze frames, micro screen-shake, tactical overhead-angled flight camera (`~50°` pitch), subtle strafe camera bank (`±3.5°`), and leak-free `dispose()` cleanup.
- Build the procedural `Sharp Low-Poly` environment (`src/engine/vfx/StratosphereScene.ts`) featuring an azure-to-cobalt sky dome, fast-scrolling faceted cloud decks, speed-streak particles, and boss-phase atmospheric darkening.
- Construct the procedural **Sky-Piercer C9** player interceptor (`src/engine/entities/SkyPiercerJet.ts`) with matte-white/cyan faceted delta geometry, twin animated afterburner cones, responsive roll banking (`±32°`), crisp 2D flight-plane (`X, Z`) hitbox bounds, and diegetic wing-flank power-up energy arcs.
- Build `src/engine/core/InputManager.ts` supporting simultaneous horizontal control and launch triggers via Mouse Pointer X tracking (speed-capped to prevent instant teleporting), Keyboard (`A`/`D` and `ArrowLeft`/`ArrowRight`), Web Gamepad API (`navigator.getGamepads()` sticks/D-pad/buttons for USB arcade sticks), and Relative Touch Drag anywhere on screen.
- Create `src/engine/vfx/TitleSlashRig.ts` implementing the **Seamless Play Swoop**: on Attract entry, the 3D jet streaks left-to-right slicing through extruded **JETSLASH** geometry with a glowing cyan plasma seam, halts cleanly at the tail of `"h"`, and barrel-rolls down into the active flight corridor as the camera swoops behind it when Play starts.
- Add unit tests for `InputManager` arbitration/clamping and fixed-timestep accumulator stability under variable frame deltas.

### ✓ Step 3: Implement pooled weapons, enemy waves, AI pilot, and 0x00 NULL-POINTER boss
The full 75s (or staff-configured 60s) combat loop executes with zero runtime garbage collection across Wave 1, Wave 2, an autonomous Attract Mode AI pilot, all six stackable real power-ups, and the `0x00 NULL-POINTER` boss fight.

- Implement `src/engine/pools/ObjectPool.ts` and module-scoped scratch math vectors so player bolts, enemy projectiles, rockets, shrapnel explosions, power-up canisters, and enemy hulls allocate once at startup and recycle with zero per-frame heap churn.
- Build `src/engine/weapons/WeaponSystem.ts` with distinct visuals, hit detection, and timed durations for all six power-ups: **Overclock** (2x fire rate), **Double Shot** (twin wing streams), **Multi-Thread** (3-way spread), **Payload** (explosive AoE wing rockets), **Refactor** (continuous piercing nose hyper-beam), and **Firewall** (diegetic 2-charge `#38BDF8` hexagonal shield dome around the jet that absorbs hits without breaking combo).
- Implement corrupted enemy archetypes (`BugDrone`, `GlitchInterceptor`, `CompilerCarrier`) using high-contrast JetBrains Coral/Magenta/Violet emissive silhouettes, formation wave-clear tracking (`SQUADRON WIPED!`), and guaranteed weapon drop cadence.
- Build `src/engine/entities/NullPointerBoss.ts` (`0x00 NULL-POINTER` winged dreadnought) featuring two destructible outer Turret Pylons, telegraphed sweeping Coral Laser Curtains (`0.75s` lane warning lock before beam ignition), radial magenta salvos, and timed central **Violet Reactor Core** vulnerability windows (`2x DAMAGE & SCORE`).
- Implement `src/engine/director/WaveDirector.ts` (`0–25s` Wave 1, `25–50s` Wave 2, `50–75s` Boss Climax, dynamically scaled to `0–20s` / `20–40s` / `40–60s` in `60s` mode), arcade hit/combo rules (unshielded hits reset combo to `x1.0` and grant `1.2s` i-frames without prematurely ending the booth run), and `AIPilot.ts` to weave, dodge, and fire live in the background corridor during Attract Mode.
- Add `vitest` suites verifying zero pool leaks over simulated multi-run resets, 75s/60s timeline scaling, Firewall shield charge absorption, combo resets, and boss damage/kill bonus math.

### * Step 4: Wire 60fps Imperative HUD, Web Audio synth, Collector Card, and showcase docs
The `/` booth cabinet delivers live 60fps Imperative HUD telemetry, offline procedural Web Audio SFX and adaptive synth music, an end-of-run Collector Score Card with offline PNG/QR export, and hackathon-ready documentation.

- Implement `src/ui/ImperativeHudBridge.ts` and `CombatHud.tsx` so the Three.js loop updates live Score, Countdown Timer, Combo Multiplier gauge, active Power-Up timers, segmented Boss HP / Core Exposed bar, wave callout banners, and pooled floating score popups directly via DOM/CSS-variable refs at 60fps with zero React state re-renders.
- Build `src/audio/WebAudioEngine.ts` generating 100% offline procedural Web Audio API sound effects (title-slash sonic boom, distinct weapon fire for all 6 power-ups, shield deflect, hull glitch, pylon shatter, boss klaxon) and an adaptive 3-phase stratosphere synth pulse synced in real time with `/staff` Mute and Volume settings.
- Create `src/ui/CollectorScoreCard.tsx` displayed seamlessly over the live 3D victory/flyby camera at run end: shows Rank (`S+`–`C`), Final Score, Max Combo, **Boss Defeated** badge or exact **Boss HP % Remaining** (`"BOSS HP LEFT: 18% — SO CLOSE!"`), arcade Callsign entry for leaderboard placement, a 25-second idle auto-return countdown to Attract Mode, and a one-click **"SAVE PILOT CARD (PNG)"** offline Canvas + self-contained SVG/Canvas QR code generator.
- Author comprehensive `README.md` (architecture, controls, booth dual-screen setup for `/` + `/leaderboard` + `/staff`, scoring guide) and `AI_SHOWCASE.md` documenting key architectural decisions and AI collaboration milestones for the Cloud9 x JetBrains Hackathon judges.
- Run full test suites (`npx vitest run`), strict TypeScript & production bundle checks (`npm run build`), and runtime verification across `/`, `/leaderboard`, and `/staff`.