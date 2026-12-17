# JETSLASH // Cloud9 x JetBrains: Sky's The Limit 2026

**Jetslash** is a booth-ready, zero-backend, locked-60fps **3D / 2.5D arcade jet shooter** engineered for **Category 3: Event Mini Game** of the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**. Pilots can choose among three combat sectors, each with its own sky, jet and enemy silhouettes, and boss personality.

Built specifically to stand apart from generic 60-second 2D cursor-clicking clones and SaaS-style dark web dashboards, **Jetslash** combines a high-speed multi-sector atmosphere, official **Cloud9 × JetBrains** SVG brand lockups, and vivid hazard accents (`#FF318C` Coral, `#EC1C65` Magenta, `#8B5CF6` Hyper Violet, `#FF8800` Warning Amber) for instant **2-second spectator comprehension**, zero tutorial friction for walk-up players, and a high-skill score-attack ceiling for repeat booth queues.

---

## Signature Highlights

- **Razor-Sharp Title-Slash Entry & Seamless Play Swoop (`/`):** Renders frame-0 sky and live 3D action immediately on load with zero blank flash. On Attract entry, the 3D **Sky-Piercer** interceptor streaks left-to-right across a crisp, high-contrast 2D SVG **Jetslash** arcade wordmark (shearing the upper and lower strokes apart along a glowing cyan-to-coral laser seam), halts cleanly past the terminal stroke of `"h"` in a bold top-planform pose, and barrel-rolls along a cubic Bezier curve straight into the active flight corridor on launch.
- **True Live Attract Mode Dogfight:** While the title jet perches past `"h"`, an autonomous potential-field AI wingman actively weaves, banks, collects weapon pickups, and engages incoming swept-wing enemy squadrons visible along their full flight corridor from the top of the screen.
- **Three Selectable Combat Sectors:** A compact right-side selector offers animated, lightweight Canvas previews (no extra WebGL contexts). Idle Attract Mode cycles `STRATOSPHERE`, `ORBITAL`, and `NEBULA` every `13.5s`; choosing a sector immediately switches the live demo and holds that choice for `30s` before idle cycling resumes.
- **Distinct Sector Silhouettes & Combat:** `STRATOSPHERE` keeps the classic delta-wing jet, balanced enemies, and `0x00 NULL-POINTER`; `ORBITAL` swaps to a forward-swept twin-boom interceptor, angular dart enemies with faster lateral movement, and the `ORBITAL WARDEN`; `NEBULA` fields a wider armored striker, heavy enemy hulls with wider volleys, and the `NEBULA DREADNOUGHT`. Boss attack weights and sub-`40%` HP enrage tempo are tuned per sector, while all three retain the existing pylon/reactor-core fight structure.
- **Simultaneous 4-Way Booth Controls + Auto-Fire:**
  - **Mouse Pointer X Tracking:** Speed-capped at `38 units/sec` for snappy 1:1 dodging without unfair 1-frame laser teleporting.
  - **Keyboard Strafe:** `A` / `D` and `ArrowLeft` / `ArrowRight` with instant counter-strafe priority (`Space` / `Enter` to launch).
  - **Web Gamepad API:** Plug-and-play USB arcade fightsticks and controllers (D-Pad & analog stick + `A` / `Start` launch).
  - **Relative Touch Drag:** Horizontal drag anywhere on screen so kiosk players never occlude the jet with their hand.
- **Six Distinct 3D Pickups & Stackable Weapons:** Every drop features a bespoke floating 3D icon and unmistakable active firing visual, paced dynamically per wave without monotonous repeats:
  1. **RAPID 2X (`OVERCLOCK`, `9.0s`):** Gold `>>` twin-chevron pickup; doubles primary cannon cadence with faster golden-hot bolts (`#FDE047`), stacking multiplicatively with `Twin Shot` & `Triple Shot`.
  2. **TWIN SHOT (`DOUBLE_SHOT`, `9.5s`):** Parallel `||` cyan barrel pickup; wide wing-mounted twin plasma streams.
  3. **TRIPLE SHOT (`MULTI_THREAD`, `9.5s`):** Emerald-aqua fanned spear pickup; wide `-22° / 0° / +22°` 3-way arrowhead fan spread (`#2DD4BF`), superseding `Twin Shot` without ever downgrading on duplicate pickups.
  4. **ROCKETS (`PAYLOAD`, `9.5s`):** Finned white-and-orange missile pickup; autonomous wing-mounted warheads with pooled exhaust smoke trails detonating in `4.3`-unit AoE amber shockwaves.
  5. **LASER BEAM (`REFACTOR`, `8.0s`):** Violet focusing crystal + orbital rings pickup; continuous `12Hz` piercing white-magenta-violet nose lance with racing pulse rings slicing through entire columns and boss subsystems.
  6. **SHIELD (`FIREWALL`, `Up to 2 Charges`):** Translucent cyan shield sphere + cross pickup; dual concentric halos + geodesic energy aura around the jet absorbing enemy shots, laser curtains, and jet-to-jet clashes with a `6.2`-unit bullet-clearing shockwave while **preserving your active Combo Multiplier**.
- **Clear Hit & Jet-to-Jet Clash Model (Zero Early Kick-Outs):** Two-layer crimson enemy threat orbs, sweeping Coral Laser Curtains, and direct **jet-to-jet hull clashes** (shattering the enemy ship on impact) never kick a booth visitor out early—unshielded hits trigger crisp hit-stop, camera trauma, a crimson HUD edge flash, `1.2s` of invulnerability frames, a one-tier weapon step-down, and a Combo reset to `x1.0`.
- **Streamlined Booth Debrief + Hosted `/card` Moment Recreation:** Fast 2-second debrief displaying Final Score, Rank (`S+`–`C`), **Boss Defeated** or exact **Boss HP %**, `3–6` char Callsign entry, Top 5 standings with **Gold / Silver / Bronze (`#1–#3`) podium styling**, a live captured/recreated `16:9` sortie moment preview, one-click `1200×675` **Collector Pilot Card (PNG)** download, and a dynamic `window.location.origin/card?...` QR code that recreates the player's highlight freeze-frame on mobile with **zero backend required**.

---

## Multi-Screen Booth & Mobile Routes

| Route | Purpose |
| :--- | :--- |
| `/` | **Main Arcade Cabinet:** Frame-0 three-sector Attract Dogfight + 2D/3D synced `Jetslash` Title-Slash -> Seamless Launch Swoop -> `75s`/`60s` Corner Combat HUD -> Streamlined Booth Debrief & Collector Card. |
| `/leaderboard` | **Second-Monitor Hall of Fame:** High-contrast Top 10 standings with a sector badge for each run, Gold (`#1`), Silver (`#2`), and Bronze (`#3`) podium accents, synced live across browser windows via `BroadcastChannel('jetslash-arcade')` + `localStorage`. |
| `/card` | **Mobile / Hosted Pilot Collector Card:** Zero-backend shareable route (`window.location.origin/card?...`) decoding URL run stats, sector, and a compact base36 `snap` coordinate token to recreate a stylized 2D canvas freeze-frame with the matching sector palette and one-tap PNG save. |
| `/staff` | **Minimal Booth Operator Controls:** Clean, clutter-free controls for `75s` vs `60s` run duration, `25s` debrief auto-return toggle, live Mute & Master Volume (`0–100%`), guarded 2-step leaderboard clear, neutral rival reset (`ACE`, `VIPER`, `NOVA`, ...), and one-click **RFC-4180 CSV Export**. |

---

## 3-Act Dynamic Sortie Timeline & Scoring Guide

Runs default to **75 seconds** (or **60 seconds** when toggled in `/staff`, scaling all wave and weapon cues proportionally while dynamically varying drop selection and corridor lanes every run). All sectors share the three-act run timing; the sector config supplies each act's atmosphere, combat palette, geometry, enemy behavior, and boss identity:

1. **Act 1 — Wave 1 (`0–25s` / `0–20s`):** Sector-specific opening sky and enemy formations, paired with dynamic early `Twin Shot`, `Rapid 2X`, `Triple Shot`, and `Shield` drops.
2. **Act 2 — Wave 2 (`25–50s` / `20–40s`):** A smooth transition into the sector's second-act atmosphere as enemies escalate squadron-wipe opportunities alongside dynamic `Triple Shot`, `Rockets`, and `Laser Beam` drops.
3. **Act 3 — Boss Climax (`50–75s` / `40–60s`):** The selected sector's boss fields **two destructible Wing Turret Pylons**, a randomized and sector-weighted mix of **Beam Sweep**, **Spread Barrage**, and **Targeted Lock**, varied left/right laser-curtain sweeps (`0.75s` warning lanes before ignition), timed reactor-core vulnerability windows, and a **sub-40% HP Enrage** tempo boost. Bosses are `0x00 NULL-POINTER` (Stratosphere), `ORBITAL WARDEN`, and `NEBULA DREADNOUGHT`.

| Sector | World & Player Silhouette | Enemy / Boss Profile |
| :--- | :--- | :--- |
| `STRATOSPHERE` | Azure, sunset/twilight, and violet-boss sky progression; classic swept delta-wing interceptor. | Balanced interceptor/drone formations and attacks; `0x00 NULL-POINTER` uses the baseline attack weights and `1.24×` enrage tempo. |
| `ORBITAL` | Deep-space starfield, cyan planet horizon, and forward-swept twin-boom interceptor. | Faster, darting angular enemies; `ORBITAL WARDEN` favors precise beam sweeps and targeted locks, with `1.20×` enrage tempo. |
| `NEBULA` | Magenta/coral/amber cosmic atmosphere and wider armored striker. | Heavier silhouettes and wider volleys; `NEBULA DREADNOUGHT` favors spread barrages, with `1.34×` enrage tempo. |

### Scoring Breakdown
- **Combo Multiplier (`x1.0` to `x8.0`):** Climbs smoothly on consecutive kills, squadron wipes, and boss hits; protected by `Shield` (`Firewall`) charges and reset to `x1.0` on unshielded hits or jet clashes.
- **Enemy Kills:** `Bug Drone` (`100 × combo`), `Glitch Interceptor` (`250 × combo`), `Compiler Carrier` (`400 × combo`).
- **Squadron Wipe Bonus:** `+1,000 × combo` for eliminating an entire formation before any member escapes.
- **Power-Up Pickup:** `+300 × combo` (`+750 × combo` **OVERLOAD** bonus when refreshing an already active weapon).
- **Boss Combat:** Armored Hull (`+40 × combo`), **Exposed Violet Reactor Core** (`+100 × combo` — **2.5x points & 2x HP damage**), **Wing Pylon Shattered** (`+3,000` flat + `45ms` hit-stop), and **Boss Defeated Climax Bonus** (`+25,000` + `500 × seconds remaining`).

---

## Architecture Overview

```mermaid
graph TD
  Router[React Router: /, /leaderboard, /card, /staff] --> ArcadeRoute[ArcadeRoute /]
  Router --> LeaderboardRoute[LeaderboardRoute /leaderboard]
  Router --> PilotCardRoute[PilotCardRoute /card]
  Router --> StaffRoute[StaffRoute /staff]

  ArcadeRoute -->|Canvas, Wordmark Ref & Phase| Engine[JetslashEngine 60fps Fixed-Step Loop]
  Input[InputManager: Mouse, Key, Pad, Touch] --> Engine
  AIPilot[AIPilot Potential-Field Agent] --> Engine

  Engine --> Director[WaveDirector Dynamic Pools & ScoreSystem]
  Engine --> Pools[Zero-GC ObjectPools: Fleet, Bolts, Rockets, Smoke, Pickups, VFX]
  Engine --> Atmosphere[StratosphereScene 3-Act Sky & TitleSlashRig]
  Engine --> SectorConfig[SectorConfig: Sky, Jet, Enemy & Boss Presets]
  SectorConfig --> Selector[SectorSelectorRail: Canvas Previews & Idle Cycling]
  SectorConfig -->|Run Metadata| Store
  Engine -->|Direct DOM & SVG Clip Writes| HudBridge[ImperativeHudBridge]
  Engine -->|Procedural Triggers| Audio[WebAudioEngine Synth & SFX]

  HudBridge --> CombatHud[CombatHud Pre-Mounted Corner DOM]
  ArcadeRoute --> CardExport[pilotCardUrl + qrEncoder + renderPilotCardPng]
  PilotCardRoute --> CardExport
  ArcadeRoute <--> Store[ArcadeStore: localStorage + BroadcastChannel]
  LeaderboardRoute <--> Store
  StaffRoute <--> Store
```

---

## Quick Start (Zero Backend, Zero API Keys)

### Prerequisites
- **Node.js** `>= 20` (tested on `v24.18.0`) and **npm** `>= 10`

### Install & Run
```bash
npm install
npm run dev
```

- Open `http://localhost:5173/` for the **Main Arcade Cabinet**
- Open `http://localhost:5173/leaderboard` in a second window for the **Live Hall of Fame**
- Open `http://localhost:5173/card` (or scan the Debrief QR code) for the **Mobile Pilot Collector Card**
- Open `http://localhost:5173/staff` for **Booth Operator Controls**

### Run Automated Tests (`27` Tests, Including the 55-Run Pool Soak) & Production Build
```bash
npm test
npm run build
npm run preview
```

---

## License

Released under the permissive [MIT License](./LICENSE).
