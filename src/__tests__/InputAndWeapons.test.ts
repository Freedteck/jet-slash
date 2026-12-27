import { describe, expect, it, vi } from 'vitest';
import {
  InputManager,
  KEYBOARD_STRAFE_SPEED,
  MAX_POINTER_CHASE_SPEED,
  type GamepadPadSnapshot,
} from '../engine/core/InputManager';
import {
  CORRIDOR_HALF_WIDTH,
  FIXED_DT,
  FixedStepAccumulator,
  LAUNCH_SWOOP_DURATION,
  PLAYER_Z,
} from '../engine/core/MathScratch';
import { JetslashEngine, PLAYER_IFRAME_DURATION } from '../engine/core/JetslashEngine';
import {
  ATTRACT_SECTOR_CYCLE_SEC,
  SECTORS,
  type SectorId,
} from '../engine/core/SectorConfig';
import { PERCH_POS } from '../engine/vfx/TitleSlashRig';
import { WeaponSystem } from '../engine/weapons/WeaponSystem';

describe('InputManager 4-Mode Arbitration & Clamping', () => {
  it('supports crisp keyboard strafe and instant counter-strafe without dead frames', () => {
    const input = new InputManager({ corridorHalfWidth: 13.5 });

    input.feedKey('LEFT', true);
    expect(input.getActiveDevice()).toBe('KEYBOARD');
    const step1 = input.stepPlayerX(0, FIXED_DT);
    expect(step1.x).toBeCloseTo(-KEYBOARD_STRAFE_SPEED * FIXED_DT, 5);
    expect(step1.velXNorm).toBeCloseTo(-1, 5);

    // Counter-strafe RIGHT while LEFT is still held -> immediate right movement
    input.feedKey('RIGHT', true);
    const step2 = input.stepPlayerX(step1.x, FIXED_DT);
    expect(step2.x).toBeGreaterThan(step1.x);
    expect(step2.velXNorm).toBeCloseTo(1, 5);

    // Release RIGHT while LEFT remains held -> resumes left strafe cleanly
    input.feedKey('RIGHT', false);
    const step3 = input.stepPlayerX(step2.x, FIXED_DT);
    expect(step3.x).toBeLessThan(step2.x);
    expect(step3.velXNorm).toBeCloseTo(-1, 5);
  });

  it.each([
    ['KeyA', 'ArrowLeft', 'KeyD', -1],
    ['ArrowRight', 'KeyD', 'ArrowLeft', 1],
  ] as const)('keeps %s and %s independent and ignores repeats for priority', (key, alias, opposite, dir) => {
    const input = new InputManager({ gamepadProvider: () => [] });
    vi.stubGlobal('window', new EventTarget());
    try {
      input.attach(new EventTarget() as HTMLElement);
      const step = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
        window.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
        return input.stepPlayerX(0, FIXED_DT).velXNorm;
      };

      step('keydown', key);
      step('keydown', alias);
      expect.soft(step('keyup', key)).toBeCloseTo(dir);
      expect(step('keydown', opposite)).toBeCloseTo(-dir);
      expect.soft(step('keydown', alias, true)).toBeCloseTo(-dir);
      expect(step('keyup', opposite)).toBeCloseTo(dir);
      expect(step('keyup', alias)).toBe(0);
    } finally {
      input.detach();
      vi.unstubAllGlobals();
    }
  });

  it('caps mouse pointer X tracking speed at 38 u/s so cursor jumps never teleport across laser beams', () => {
    const input = new InputManager({ corridorHalfWidth: CORRIDOR_HALF_WIDTH });

    // Instant mouse warp from center (0) to far right (+1.0 -> +13.5 world units)
    input.feedPointerNormalizedX(1.0);
    expect(input.getActiveDevice()).toBe('MOUSE');

    const singleFrame = input.stepPlayerX(0, FIXED_DT);
    expect(singleFrame.x).toBeCloseTo(MAX_POINTER_CHASE_SPEED * FIXED_DT, 5);
    expect(singleFrame.x).toBeLessThan(1.0); // Cannot warp to 13.5 in one frame!

    // Over ~0.4s (24 frames), smoothly converges right onto +13.5
    let x = singleFrame.x;
    for (let i = 0; i < 25; i += 1) {
      x = input.stepPlayerX(x, FIXED_DT).x;
    }
    expect(x).toBeCloseTo(CORRIDOR_HALF_WIDTH, 4);
  });

  it('arbitrates cleanly between keyboard, mouse, relative touch drag, and gamepad fightsticks', () => {
    let pads: (GamepadPadSnapshot | null)[] = [];
    let gestureCount = 0;

    const input = new InputManager({
      corridorHalfWidth: 13.5,
      onFirstUserGesture: () => {
        gestureCount += 1;
      },
      gamepadProvider: () => pads,
    });

    // 1. Touch drag moves relative to player anchor and clamps within corridor bounds
    input.syncPlayerAnchor(2.0);
    input.feedTouchDeltaNormalized(0.25);
    expect(input.getActiveDevice()).toBe('TOUCH');
    const afterTouch = input.stepPlayerX(2.0, FIXED_DT);
    expect(afterTouch.x).toBeGreaterThan(2.0);

    // 2. Gamepad stick inside deadzone is ignored, deflection outside deadzone takes control
    pads = [{ connected: true, axes: [0.08], buttons: [] }];
    input.pollGamepads();
    expect(input.getActiveDevice()).toBe('TOUCH');

    pads = [
      {
        connected: true,
        axes: [-0.9],
        buttons: [{ pressed: true }], // Button A pressed -> queues launch & unlocks audio gesture
      },
    ];
    const padMove = input.stepPlayerX(afterTouch.x, FIXED_DT);
    expect(input.getActiveDevice()).toBe('GAMEPAD');
    expect(padMove.x).toBeLessThan(afterTouch.x);
    expect(gestureCount).toBe(1);
    expect(input.consumeLaunchTrigger()).toBe(true);

    // 3. Pressing keyboard immediately overrides back to KEYBOARD
    pads = [{ connected: true, axes: [0], buttons: [] }];
    input.feedKey('RIGHT', true);
    const keyMove = input.stepPlayerX(padMove.x, FIXED_DT);
    expect(input.getActiveDevice()).toBe('KEYBOARD');
    expect(keyMove.x).toBeGreaterThan(padMove.x);
  });
});

describe('FixedStepAccumulator & Headless JetslashEngine Swoop', () => {
  it('fits the title slash to portrait viewports and restores the player jet at gameplay entry', () => {
    const engine = new JetslashEngine({ headless: true });
    engine.titleSlashRig.setViewportAspect(390 / 844);
    const portraitScale = engine.titleSlashRig.getTitleXScale();

    for (let i = 0; i < Math.ceil(0.8 / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }

    expect(engine.heroJet.root.position.x).toBeCloseTo(PERCH_POS.x * portraitScale, 2);
    expect(engine.titleSlashRig.getSlashCut01()).toBe(1);

    engine.startLaunch();
    for (let i = 0; i < Math.ceil(LAUNCH_SWOOP_DURATION / FIXED_DT) + 1; i += 1) {
      engine.tick(FIXED_DT);
    }

    expect(engine.getPhase()).toBe('PLAYING');
    expect(engine.heroJet.root.scale.x).toBeCloseTo(1, 5);
    engine.dispose();
  });

  it('clamps multi-second background tab spikes to <= 0.1s and honors hitStop freeze frames', () => {
    const acc = new FixedStepAccumulator();

    // 3.5-second tab-switch spike must clamp to 0.1s (6 fixed steps at 60Hz)
    const spike = acc.consume(3.5);
    expect(spike.clampedDt).toBeCloseTo(0.1, 6);
    expect(spike.steps).toBe(6);

    // Trigger 45ms hit-stop: two 16.67ms frames are frozen (0 simulation steps), then simulation resumes
    acc.reset();
    acc.triggerHitStop(0.045);
    expect(acc.consume(FIXED_DT).steps).toBe(0);
    expect(acc.consume(FIXED_DT).steps).toBe(0);
    // Third frame absorbs remaining ~11.6ms of hitStop and banks ~5ms into accumulator
    expect(acc.consume(FIXED_DT).steps).toBe(0);
    // Fourth frame crosses FIXED_DT and steps simulation cleanly
    expect(acc.consume(FIXED_DT).steps).toBe(1);
  });

  it('boots in ATTRACT, executes the 0.85s Seamless Play Swoop, and enters PLAYING at t = 0', () => {
    const phases: string[] = [];
    const engine = new JetslashEngine({
      headless: true,
      callbacks: {
        onPhaseChange: (p) => phases.push(p),
      },
    });

    expect(engine.getPhase()).toBe('ATTRACT');
    // True Attract Mode immediately populates AI demo fighter & incoming drones on frame 0
    expect(engine.demoJet.root.visible).toBe(true);
    expect(engine.enemyFleet.activeCount).toBeGreaterThan(0);
    expect(engine.projectiles.playerBolts.activeCount).toBeGreaterThan(0);

    // Advance 1.1s in ATTRACT so the hero jet slashes across JETSLASH and settles on "h"
    for (let i = 0; i < 66; i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.heroJet.root.position.x).toBeGreaterThan(9.0);

    // Trigger launch swoop
    engine.input.queueLaunch();
    engine.tick(FIXED_DT);
    expect(engine.getPhase()).toBe('LAUNCHING');

    // Step across the 0.85s swoop duration
    const swoopSteps = Math.ceil(LAUNCH_SWOOP_DURATION / FIXED_DT) + 1;
    for (let i = 0; i < swoopSteps; i += 1) {
      engine.tick(FIXED_DT);
    }

    expect(engine.getPhase()).toBe('PLAYING');
    expect(engine.heroJet.x).toBeCloseTo(0, 2);
    expect(engine.heroJet.z).toBeCloseTo(PLAYER_Z, 2);
    expect(phases).toEqual(['LAUNCHING', 'PLAYING']);

    engine.dispose();
  });

  it('keeps Attract-mode enemy squadrons visible early along their upper flight paths without premature offscreen sniping', () => {
    const engine = new JetslashEngine({ headless: true });
    expect(engine.getPhase()).toBe('ATTRACT');

    const ndc = { x: 0, y: 0 };
    let sawUpperPathEnemy = false;
    let sawMidPathEnemy = false;

    // Simulate 6 seconds of Attract demo flight and verify enemies remain visible across upper & mid flight paths
    for (let step = 0; step < 360; step += 1) {
      engine.tick(FIXED_DT);
      for (const enemy of engine.enemyFleet.pool.active) {
        expect(enemy.group.visible).toBe(true);
        engine.cameraRig.projectWorldToNdc(enemy.x, 0.12, enemy.z, ndc);
        expect(Math.abs(ndc.x)).toBeLessThanOrEqual(0.92);
        expect(Math.abs(ndc.y)).toBeLessThanOrEqual(0.88);
        if (enemy.z < -25) {
          sawUpperPathEnemy = true;
          // Upper-path enemies above z = -24 must stay at full HP until entering mid-corridor dogfight range
          expect(enemy.hp).toBe(enemy.maxHp);
        } else if (enemy.z > -18 && enemy.z < 2) {
          sawMidPathEnemy = true;
        }
      }
    }

    expect(sawUpperPathEnemy).toBe(true);
    expect(sawMidPathEnemy).toBe(true);

    engine.dispose();
  });

  it('transitions smoothly into a distinct Wave 2 sky palette and captures a structured highlight snapshot', () => {
    const engine = new JetslashEngine({ headless: true });
    engine.startLaunch();

    // Advance into PLAYING (past 0.85s launch swoop) + 4s of Wave 1
    for (let i = 0; i < Math.ceil(4.9 / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    const wave1FogHex = (engine.scene.fog as { color: { getHex: () => number } }).color.getHex();

    // Advance into Wave 2 (t = ~28s in 75s run, ~3s after Wave 2 starts so ~1.5s blend settles)
    for (let i = 0; i < Math.ceil(24.0 / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.waveDirector.getCurrentAct()).toBe(2);
    const wave2FogHex = (engine.scene.fog as { color: { getHex: () => number } }).color.getHex();
    expect(wave2FogHex).not.toBe(wave1FogHex);

    // Advance into Boss Act 3 (t = ~54s)
    for (let i = 0; i < Math.ceil(26.0 / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.waveDirector.getCurrentAct()).toBe(3);
    const bossFogHex = (engine.scene.fog as { color: { getHex: () => number } }).color.getHex();
    expect(bossFogHex).not.toBe(wave2FogHex);
    expect(bossFogHex).not.toBe(wave1FogHex);

    const snap = engine.getCapturedHighlightSnapshot();
    expect(snap).not.toBeNull();
    expect(snap?.act).toBeGreaterThanOrEqual(1);
    expect(snap?.sector).toBe('STRATOSPHERE');

    engine.dispose();
  });

  it('auto-cycles Attract Mode across all 3 sectors every ~13.5s and switches immediately on manual card selection', () => {
    const seenSectors: SectorId[] = [];
    let finalSummarySector: SectorId | null = null;
    const engine = new JetslashEngine({
      headless: true,
      callbacks: {
        onSectorChange: (sec) => seenSectors.push(sec),
        onPhaseChange: (phase, summary) => {
          if (phase === 'SCORE_CARD' && summary) {
            finalSummarySector = summary.sector;
          }
        },
      },
    });

    expect(SECTORS.STRATOSPHERE.shortBadge).toBe('STRAT');
    expect(SECTORS.ORBITAL.shortBadge).toBe('ORBIT');
    expect(SECTORS.NEBULA.shortBadge).toBe('NEB');
    expect(engine.getSector()).toBe('STRATOSPHERE');
    const stratFog = (engine.scene.fog as { color: { getHex: () => number } }).color.getHex();

    // Advance past 1st idle Attract cycle (~13.6s) -> switches to ORBITAL
    for (let i = 0; i < Math.ceil((ATTRACT_SECTOR_CYCLE_SEC + 0.15) / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.getSector()).toBe('ORBITAL');

    // Advance past 2nd idle Attract cycle -> switches to NEBULA
    for (let i = 0; i < Math.ceil((ATTRACT_SECTOR_CYCLE_SEC + 0.15) / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.getSector()).toBe('NEBULA');

    // Advance past 3rd idle Attract cycle -> wraps back to STRATOSPHERE
    for (let i = 0; i < Math.ceil((ATTRACT_SECTOR_CYCLE_SEC + 0.15) / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.getSector()).toBe('STRATOSPHERE');
    expect(seenSectors).toEqual(['ORBITAL', 'NEBULA', 'STRATOSPHERE']);

    // Manual card selection immediately switches live Attract Mode & locks launch sector
    engine.selectSector('ORBITAL');
    expect(engine.getSector()).toBe('ORBITAL');
    expect(engine.boss.getCodeName()).toBe('ORBITAL WARDEN');
    const orbitalFog = (engine.scene.fog as { color: { getHex: () => number } }).color.getHex();
    expect(orbitalFog).not.toBe(stratFog);

    // Selection remains locked across 15s while user prepares to launch
    for (let i = 0; i < Math.ceil(15.0 / FIXED_DT); i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.getSector()).toBe('ORBITAL');

    // Switch to NEBULA, launch a 60s run, and verify summary + highlight snapshot carry NEBULA
    engine.setConfig({ runDurationSec: 60, muted: false, masterVolume: 0.8, autoReturnAttract: true });
    engine.selectSector('NEBULA');
    expect(engine.boss.getCodeName()).toBe('NEBULA DREADNOUGHT');
    const nebulaFog = (engine.scene.fog as { color: { getHex: () => number } }).color.getHex();
    expect(nebulaFog).not.toBe(orbitalFog);
    expect(nebulaFog).not.toBe(stratFog);

    engine.startLaunch();
    const maxRunSteps = Math.ceil((LAUNCH_SWOOP_DURATION + 70) / FIXED_DT);
    for (let i = 0; i < maxRunSteps && engine.getPhase() !== 'SCORE_CARD'; i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.getPhase()).toBe('SCORE_CARD');
    expect(finalSummarySector).toBe('NEBULA');
    expect(engine.getCapturedHighlightSnapshot()?.sector).toBe('NEBULA');

    engine.dispose();
  });
});

describe('WeaponSystem 6-Power-Up Stacking & Firewall Combo Protection', () => {
  it('activates all 6 power-ups, stacks Overclock + Multi-Thread + Payload + Refactor, and never downgrades Multi-Thread on Double Shot pickup', () => {
    const weapons = new WeaponSystem();

    expect(weapons.activatePowerUp('DOUBLE_SHOT').wasAlreadyActive).toBe(false);
    const doubleOut = weapons.step(FIXED_DT, true);
    expect(doubleOut.primaryShotsCount).toBe(2);

    // Multi-Thread supersedes Double Shot with 3 angled bolts
    weapons.activatePowerUp('MULTI_THREAD');
    weapons.activatePowerUp('OVERCLOCK');
    weapons.activatePowerUp('PAYLOAD');
    weapons.activatePowerUp('REFACTOR');

    // Picking up Double Shot while Multi-Thread is active refreshes Multi-Thread and reports Overload!
    const overloadCheck = weapons.activatePowerUp('DOUBLE_SHOT');
    expect(overloadCheck.wasAlreadyActive).toBe(true);

    // Advance past overclock fire interval (0.0625s)
    const stackedOut = weapons.step(0.07, true);
    expect(stackedOut.primaryShotsCount).toBe(3);
    expect(stackedOut.primaryShots[0]?.overclocked).toBe(true);
    expect(stackedOut.primaryShots[0]?.mode).toBe('TRIPLE');
    expect(Math.abs(stackedOut.primaryShots[0]!.dirX)).toBeGreaterThan(0.35);
    expect(stackedOut.firePayloadPair).toBe(true);
    expect(stackedOut.fireRefactorTick).toBe(true);
    expect(stackedOut.refactorBeamActive).toBe(true);
  });

  it('absorbs up to 2 hits with Firewall while preserving Combo Multiplier, and resets Combo to x1.0 with 1.2s i-frames on unshielded hit', () => {
    const engine = new JetslashEngine({ headless: true });
    engine.startLaunch();
    const swoopSteps = Math.ceil(LAUNCH_SWOOP_DURATION / FIXED_DT) + 1;
    for (let i = 0; i < swoopSteps; i += 1) {
      engine.tick(FIXED_DT);
    }
    expect(engine.getPhase()).toBe('PLAYING');

    // Build a high x4.0+ combo and stack 2 Firewall shield charges
    for (let i = 0; i < 10; i += 1) {
      engine.scoreSystem.awardEnemyKill('GLITCH_INTERCEPTOR');
    }
    const comboBeforeHit = engine.scoreSystem.combo;
    expect(comboBeforeHit).toBeGreaterThan(4.0);

    engine.weapons.activatePowerUp('FIREWALL');
    engine.weapons.activatePowerUp('FIREWALL');
    expect(engine.weapons.getShieldCharges()).toBe(2);

    // 1st hit: absorbed by Firewall -> combo preserved!
    expect(engine.applyPlayerHit()).toBe('SHIELD_ABSORBED');
    expect(engine.weapons.getShieldCharges()).toBe(1);
    expect(engine.scoreSystem.combo).toBe(comboBeforeHit);

    // 2nd hit: absorbed by remaining Firewall charge -> combo still preserved!
    expect(engine.applyPlayerHit()).toBe('SHIELD_ABSORBED');
    expect(engine.weapons.getShieldCharges()).toBe(0);
    expect(engine.scoreSystem.combo).toBe(comboBeforeHit);

    // 3rd hit (unshielded clash): resets combo to x1.0, grants 1.2s i-frames, and keeps run alive in PLAYING!
    expect(engine.applyPlayerHit(0, PLAYER_Z, 'CLASH')).toBe('HULL_DAMAGED');
    expect(engine.scoreSystem.combo).toBe(1.0);
    expect(engine.heroJet.invulnerableTimer).toBeCloseTo(PLAYER_IFRAME_DURATION, 5);
    expect(engine.getPhase()).toBe('PLAYING');

    engine.dispose();
  });
});
