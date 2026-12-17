import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  BOSS_DEFEATED_BASE_BONUS,
  BOSS_HULL_HIT_POINTS,
  BOSS_PYLON_DESTROY_BONUS,
  BOSS_REACTOR_CORE_HIT_POINTS,
  BOSS_SPEED_KILL_PER_SEC,
  ScoreSystem,
} from '../engine/director/ScoreSystem';
import { WaveDirector } from '../engine/director/WaveDirector';
import { EnemyFleet } from '../engine/entities/EnemyFleet';
import {
  BOSS_ENRAGE_HP_THRESHOLD,
  BOSS_ENRAGE_TEMPO_MULT,
  BOSS_ENTRY_DURATION,
  BOSS_LASER_SWEEP_DURATION,
  BOSS_PYLON_OFFSET_X,
  BOSS_TELEGRAPH_DURATION,
  type BossAttackKind,
  NullPointerBoss,
} from '../engine/entities/NullPointerBoss';
import { PowerUpCanisters } from '../engine/entities/PowerUpCanisters';
import { ProjectileField } from '../engine/entities/ProjectileField';
import { SkyPiercerJet } from '../engine/entities/SkyPiercerJet';
import { FIXED_DT } from '../engine/core/MathScratch';
import { SECTORS } from '../engine/core/SectorConfig';

describe('ScoreSystem Combo Curve, Boss Core Multipliers & Rank Cutoffs', () => {
  it('climbs combo smoothly from x1.0 up to x8.0 and resets to x1.0 on unshielded damage while retaining maxCombo', () => {
    const score = new ScoreSystem();
    expect(score.combo).toBe(1.0);

    // Consecutive kills & squadron wipes climb multiplier through x2.0, x4.0, up to x8.0 cap
    for (let i = 0; i < 24; i += 1) {
      score.awardEnemyKill('GLITCH_INTERCEPTOR');
    }
    score.awardSquadronWipe();
    expect(score.combo).toBe(8.0);
    expect(score.maxCombo).toBe(8.0);

    // Unshielded hit resets active combo to x1.0, preserving maxCombo = 8.0
    score.resetComboOnUnshieldedHit();
    expect(score.combo).toBe(1.0);
    expect(score.maxCombo).toBe(8.0);
  });

  it('awards 2.5x points & 2x HP damage on Exposed Violet Reactor Core plus speed-kill Boss Defeated bonus', () => {
    const scene = new THREE.Scene();
    const boss = new NullPointerBoss(scene);
    const projectiles = new ProjectileField(scene);
    const score = new ScoreSystem();

    boss.spawnForRun(75);
    const initialHp = boss.hp;

    // Advance past Entry Descent (1.5s) -> Telegraph (0.75s) -> Laser Sweep (2.05s) into CORE_EXPOSED!
    const totalToCoreSec = BOSS_ENTRY_DURATION + BOSS_TELEGRAPH_DURATION + BOSS_LASER_SWEEP_DURATION + 0.1;
    const steps = Math.ceil(totalToCoreSec / FIXED_DT);
    for (let i = 0; i < steps; i += 1) {
      boss.step(FIXED_DT, 0, projectiles);
    }
    expect(boss.isCoreExposed()).toBe(true);

    // Hit exposed reactor core at boss center: 2x HP damage!
    const hpBeforeCore = boss.hp;
    const coreRes = boss.applyDamageAt(boss.x, boss.z + 1.25, 0.3, 100);
    expect(coreRes.hit).toBe(true);
    expect(coreRes.coreExposedHit).toBe(true);
    expect(hpBeforeCore - boss.hp).toBeCloseTo(200, 4);

    // Verify exact 2.5x base point ratio between Reactor Core (100) and Armored Hull (40)
    const freshScoreA = new ScoreSystem();
    const freshScoreB = new ScoreSystem();
    const hullPts = freshScoreA.awardBossHit(false);
    const corePts = freshScoreB.awardBossHit(true);
    expect(hullPts).toBe(BOSS_HULL_HIT_POINTS);
    expect(corePts).toBe(BOSS_REACTOR_CORE_HIT_POINTS);
    expect(corePts / hullPts).toBe(2.5);

    // Shatter Left Wing Pylon (+3,000 bonus)
    const pylonRes = boss.applyDamageAt(boss.x - BOSS_PYLON_OFFSET_X, boss.z + 0.65, 0.5, 600);
    expect(pylonRes.pylonDestroyed).toBe('LEFT');
    expect(score.awardBossPylonDestroyed()).toBe(BOSS_PYLON_DESTROY_BONUS);
    expect(boss.hp).toBeLessThan(initialHp - 500);

    // Boss Defeated bonus with 8.0s remaining = 25,000 + 500 * 8 = 29,000
    const climaxPts = score.awardBossDefeated(8.0);
    expect(climaxPts).toBe(BOSS_DEFEATED_BASE_BONUS + 8 * BOSS_SPEED_KILL_PER_SEC);

    boss.dispose();
    projectiles.dispose();
  });

  it('randomizes boss opening attack order, varies sweep direction, and boosts tempo below 40% HP', () => {
    const scene = new THREE.Scene();
    const boss = new NullPointerBoss(scene);
    const projectiles = new ProjectileField(scene);

    const seenOpeners = new Set<BossAttackKind>();
    const seenSweepDirs = new Set<number>();

    for (let run = 0; run < 24; run += 1) {
      boss.spawnForRun(75);
      seenOpeners.add(boss.getOpeningAttack());

      // Step through entry + full first cycle so every run hits at least one BEAM_SWEEP
      const steps = Math.ceil(16.0 / FIXED_DT);
      for (let s = 0; s < steps; s += 1) {
        const ev = boss.step(FIXED_DT, 0, projectiles);
        if (ev.enteredLaserTelegraph) {
          seenSweepDirs.add(boss.getSweepDirection());
        }
        projectiles.stepProjectiles(FIXED_DT, null);
      }
      projectiles.enemyShots.releaseAll();
    }

    expect(seenOpeners.size).toBeGreaterThanOrEqual(2);
    expect(seenSweepDirs.has(-1)).toBe(true);
    expect(seenSweepDirs.has(1)).toBe(true);

    // Verify sub-40% HP enrage threshold & faster cadence
    boss.spawnForRun(75);
    expect(boss.isEnraged()).toBe(false);
    expect(boss.getTempoMultiplier()).toBe(1);

    boss.hp = Math.floor(boss.maxHp * (BOSS_ENRAGE_HP_THRESHOLD + 0.05));
    expect(boss.isEnraged()).toBe(false);

    boss.hp = Math.floor(boss.maxHp * (BOSS_ENRAGE_HP_THRESHOLD - 0.05));
    expect(boss.isEnraged()).toBe(true);
    expect(boss.getTempoMultiplier()).toBe(BOSS_ENRAGE_TEMPO_MULT);

    // Confirm enraged boss fires more shots over full combat cycles than normal HP
    const measureShotsFired = (hpRatio: number): number => {
      let spawned = 0;
      for (let r = 0; r < 3; r += 1) {
        boss.spawnForRun(75);
        boss.hp = Math.floor(boss.maxHp * hpRatio);
        projectiles.enemyShots.releaseAll();
        const simSteps = Math.ceil(18.0 / FIXED_DT);
        for (let i = 0; i < simSteps; i += 1) {
          const before = projectiles.enemyShots.activeCount;
          boss.step(FIXED_DT, 2.5, projectiles);
          const after = projectiles.enemyShots.activeCount;
          if (after > before) spawned += after - before;
          projectiles.enemyShots.releaseAll();
        }
      }
      return spawned;
    };

    expect(measureShotsFired(0.25)).toBeGreaterThan(measureShotsFired(0.85));

    boss.dispose();
    projectiles.dispose();
  });
});

describe('WaveDirector 75s vs 60s Proportional 3-Act Timeline', () => {
  it('scales Wave 1, Wave 2, Weapon Drops, and 0x00 NULL-POINTER entry accurately for both 75s and 60s modes', () => {
    const director = new WaveDirector();
    expect(director.getPhaseTimestamps(75)).toEqual({
      wave1StartSec: 0,
      wave2StartSec: 25,
      bossStartSec: 50,
      endSec: 75,
    });
    expect(director.getPhaseTimestamps(60)).toEqual({
      wave1StartSec: 0,
      wave2StartSec: 20,
      bossStartSec: 40,
      endSec: 60,
    });

    for (const duration of [75, 60] as const) {
      const scene = new THREE.Scene();
      const fleet = new EnemyFleet(scene);
      const canisters = new PowerUpCanisters(scene);
      const boss = new NullPointerBoss(scene);
      director.reset();

      let act2Time = -1;
      let bossTime = -1;
      let totalCanistersSeen = 0;

      for (let t = 0; t <= duration; t += 0.25) {
        const prevCanisters = canisters.activeCount;
        const ev = director.stepRunTimeline({
          elapsedSec: t,
          runDurationSec: duration,
          fleet,
          canisters,
          boss,
        });
        if (canisters.activeCount > prevCanisters) {
          totalCanistersSeen += canisters.activeCount - prevCanisters;
        }
        if (ev.enteredAct2) act2Time = t;
        if (ev.enteredBossAct3) bossTime = t;
      }

      expect(act2Time).toBeCloseTo(duration / 3, 0);
      expect(bossTime).toBeCloseTo((duration * 2) / 3, 0);
      expect(boss.isActive()).toBe(true);
      expect(totalCanistersSeen).toBeGreaterThanOrEqual(6);

      fleet.dispose();
      canisters.dispose();
      boss.dispose();
    }
  });

  it('dynamically varies power-up selection and lane positions across runs with zero back-to-back repeats', () => {
    const director = new WaveDirector();
    const runDropSignatures = new Set<string>();
    const runLaneSignatures = new Set<string>();

    for (let run = 0; run < 8; run += 1) {
      const scene = new THREE.Scene();
      const fleet = new EnemyFleet(scene);
      const canisters = new PowerUpCanisters(scene);
      const boss = new NullPointerBoss(scene);

      director.reset();
      for (let t = 0; t <= 75; t += 0.5) {
        director.stepRunTimeline({
          elapsedSec: t,
          runDurationSec: 75,
          fleet,
          canisters,
          boss,
        });
      }

      const drops = director.getDropHistory();
      const lanes = director.getLaneHistory();
      expect(drops.length).toBeGreaterThanOrEqual(9);
      expect(lanes.length).toBeGreaterThanOrEqual(7);

      for (let i = 1; i < drops.length; i += 1) {
        expect(drops[i]).not.toBe(drops[i - 1]);
      }

      runDropSignatures.add(drops.join(','));
      runLaneSignatures.add(lanes.join(','));

      fleet.dispose();
      canisters.dispose();
      boss.dispose();
    }

    expect(runDropSignatures.size).toBeGreaterThan(1);
    expect(runLaneSignatures.size).toBeGreaterThan(1);
  });

  it('applies Orbital faster darting bias and Nebula wider spread enemy fire via SectorConfig', () => {
    const scene = new THREE.Scene();
    const fleet = new EnemyFleet(scene);
    const projectiles = new ProjectileField(scene);
    const jet = new SkyPiercerJet();
    const canisters = new PowerUpCanisters(scene);
    const boss = new NullPointerBoss(scene);

    expect(fleet.pool.capacity).toBe(64);
    expect(jet.bodyRig.getObjectByName('jet-hull-stratosphere')?.visible).toBe(true);

    // 1. Stratosphere baseline drone speed & single shot
    fleet.setSector(SECTORS.STRATOSPHERE);
    const stratDrone = fleet.spawnEnemy({
      archetype: 'BUG_DRONE',
      x: 0,
      z: -16,
      initialFireDelay: 0.01,
    })!;
    expect(stratDrone.droneMesh.visible).toBe(true);
    expect(stratDrone.orbitalVariantMesh.visible).toBe(false);
    const stratVz = stratDrone.vz;
    fleet.step(0.02, 0, 7.2, projectiles, false);
    const stratShots = projectiles.enemyShots.activeCount;
    fleet.resetAll();
    projectiles.resetAll();

    // 2. Orbital faster darting speed & higher sway frequency
    fleet.setSector(SECTORS.ORBITAL);
    jet.setSector(SECTORS.ORBITAL);
    boss.setSector(SECTORS.ORBITAL);
    canisters.setSector('ORBITAL');
    const orbitalPickup = canisters.spawn('PAYLOAD', 0, -12)!;
    expect(jet.bodyRig.getObjectByName('jet-hull-orbital')?.visible).toBe(true);
    expect(boss.root.getObjectByName('boss-chassis-orbital')?.visible).toBe(true);
    expect(orbitalPickup.housings.ORBITAL.visible).toBe(true);
    expect(orbitalPickup.housings.NEBULA.visible).toBe(false);
    expect(orbitalPickup.icons.PAYLOAD.visible).toBe(true);
    const orbDrone = fleet.spawnEnemy({
      archetype: 'BUG_DRONE',
      x: 0,
      z: -16,
      swayAmp: 2.0,
      initialFireDelay: 0.01,
    })!;
    expect(orbDrone.orbitalVariantMesh.visible).toBe(true);
    expect(orbDrone.nebulaVariantMesh.visible).toBe(false);
    expect(orbDrone.vz).toBeGreaterThan(stratVz);
    expect(orbDrone.swayFreq).toBeGreaterThan(2.2);
    fleet.resetAll();
    projectiles.resetAll();

    // 3. Nebula heavier/wider spread pair on drones & wider fan on carriers
    fleet.setSector(SECTORS.NEBULA);
    jet.setSector(SECTORS.NEBULA);
    boss.setSector(SECTORS.NEBULA);
    canisters.setSector('NEBULA');
    expect(jet.bodyRig.getObjectByName('jet-hull-nebula')?.visible).toBe(true);
    expect(boss.root.getObjectByName('boss-chassis-nebula')?.visible).toBe(true);
    expect(orbitalPickup.housings.NEBULA.visible).toBe(true);
    expect(orbitalPickup.icons.PAYLOAD.visible).toBe(true);
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    boss.spawnForRun(75);
    expect(boss.getOpeningAttack()).toBe('SPREAD_BARRAGE');
    boss.hp = Math.floor(boss.maxHp * 0.3);
    expect(boss.getTempoMultiplier()).toBe(SECTORS.NEBULA.boss.enrageTempoMul);
    randomSpy.mockRestore();
    const nebDrone = fleet.spawnEnemy({
      archetype: 'BUG_DRONE',
      x: 0,
      z: -16,
      initialFireDelay: 0.01,
    })!;
    expect(nebDrone.vz).toBeLessThan(stratVz);
    expect(nebDrone.nebulaVariantMesh.visible).toBe(true);
    fleet.step(0.02, 0, 7.2, projectiles, false);
    expect(projectiles.enemyShots.activeCount).toBeGreaterThan(stratShots);

    fleet.dispose();
    projectiles.dispose();
    canisters.dispose();
    boss.dispose();
    jet.dispose();
  });
});
