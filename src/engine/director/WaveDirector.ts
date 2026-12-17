import type { PowerUpType, RunDurationSec } from '../../state/ArcadeStore';
import { SPAWN_Z } from '../core/MathScratch';
import {
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  type SectorConfig,
} from '../core/SectorConfig';
import type { EnemyFleet } from '../entities/EnemyFleet';
import type { NullPointerBoss } from '../entities/NullPointerBoss';
import type { PowerUpCanisters } from '../entities/PowerUpCanisters';
import type { EnemyArchetype } from './ScoreSystem';

export type WaveAct = 1 | 2 | 3;

const ACT1_EARLY_POOL: readonly PowerUpType[] = [
  'DOUBLE_SHOT',
  'OVERCLOCK',
  'MULTI_THREAD',
];

const ACT1_CORE_POOL: readonly PowerUpType[] = [
  'OVERCLOCK',
  'FIREWALL',
  'DOUBLE_SHOT',
  'MULTI_THREAD',
  'PAYLOAD',
];

const ACT2_ESCALATION_POOL: readonly PowerUpType[] = [
  'MULTI_THREAD',
  'PAYLOAD',
  'REFACTOR',
  'OVERCLOCK',
  'FIREWALL',
];

const ACT3_CLIMAX_POOL: readonly PowerUpType[] = [
  'REFACTOR',
  'PAYLOAD',
  'OVERCLOCK',
  'MULTI_THREAD',
  'FIREWALL',
];

const ATTRACT_DEMO_POOL: readonly PowerUpType[] = [
  'DOUBLE_SHOT',
  'OVERCLOCK',
  'MULTI_THREAD',
  'PAYLOAD',
  'REFACTOR',
  'FIREWALL',
];

const CORRIDOR_LANE_CENTERS: readonly number[] = [-8.6, -4.4, 0.0, 4.4, 8.6];

interface TimelineCueContext {
  director: WaveDirector;
  fleet: EnemyFleet;
  canisters: PowerUpCanisters;
  boss: NullPointerBoss;
  runDurationSec: RunDurationSec;
}

interface TimelineCue {
  progress01: number;
  act: WaveAct;
  action: (ctx: TimelineCueContext) => void;
}

function spawnChevronSquadron(
  fleet: EnemyFleet,
  archetype: EnemyArchetype,
  centerX: number,
  count: number,
  vz: number,
  dropOnLast: PowerUpType | null = null,
  startZ = SPAWN_Z,
  spacingMul = 1.0,
): void {
  const sq = fleet.beginSquadron(count);
  const half = (count - 1) * 0.5;
  for (let i = 0; i < count; i += 1) {
    const rel = i - half;
    fleet.spawnEnemy({
      archetype,
      x: centerX + rel * 2.55 * spacingMul,
      z: startZ - Math.abs(rel) * 2.3,
      vz,
      swayAmp: archetype === 'GLITCH_INTERCEPTOR' ? 2.4 : 1.15,
      swayFreq: archetype === 'GLITCH_INTERCEPTOR' ? 3.1 : 2.0,
      phaseOffset: i * 0.55,
      squadronSlot: sq,
      dropPowerUp: i === count - 1 ? dropOnLast : null,
      initialFireDelay: 0.95 + i * 0.22,
    });
  }
}

function spawnSineColumn(
  fleet: EnemyFleet,
  archetype: EnemyArchetype,
  anchorX: number,
  count: number,
  vz: number,
  swayAmp: number,
  startZ = SPAWN_Z,
  dropOnLast: PowerUpType | null = null,
): void {
  const sq = fleet.beginSquadron(count);
  for (let i = 0; i < count; i += 1) {
    fleet.spawnEnemy({
      archetype,
      x: anchorX,
      z: startZ - i * 3.1,
      vz,
      swayAmp,
      swayFreq: 2.55,
      phaseOffset: i * 0.65,
      squadronSlot: sq,
      dropPowerUp: i === count - 1 ? dropOnLast : null,
      initialFireDelay: 1.0 + i * 0.24,
    });
  }
}

/**
 * Normalized [0..1] 3-Act Booth Timeline so both 75s (0-25 / 25-50 / 50-75)
 * and 60s (0-20 / 20-40 / 40-60) modes scale identically while dynamically
 * varying exact power-up drops and lane positions every run!
 */
const TIMELINE_CUES: readonly TimelineCue[] = [
  // ================= ACT 1: 0% - 33.3% (WAVE 1 — STRATOSPHERE BREACH) =================
  {
    progress01: 0.01,
    act: 1,
    action: ({ director, fleet }) =>
      spawnChevronSquadron(
        fleet,
        'BUG_DRONE',
        director.jitterOffset(0, 2.2),
        5,
        12.0,
        null,
        SPAWN_Z,
        director.getSector().enemies.formationSpacingMul,
      ),
  },
  {
    progress01: 0.065,
    act: 1,
    action: ({ director, fleet, canisters }) => {
      canisters.spawn(
        director.pickNextDrop(ACT1_EARLY_POOL),
        director.pickDynamicLaneX(),
        SPAWN_Z + 4,
      );
      spawnSineColumn(fleet, 'BUG_DRONE', director.jitterOffset(-6.2, 1.4), 4, 12.6, 3.0);
    },
  },
  {
    progress01: 0.125,
    act: 1,
    action: ({ director, fleet }) =>
      spawnSineColumn(
        fleet,
        director.getSector().enemies.dartingInterceptorBias ? 'GLITCH_INTERCEPTOR' : 'BUG_DRONE',
        director.jitterOffset(6.2, 1.4),
        4,
        12.8,
        3.0,
      ),
  },
  {
    progress01: 0.185,
    act: 1,
    action: ({ director, fleet }) =>
      spawnChevronSquadron(
        fleet,
        'BUG_DRONE',
        director.pickDynamicLaneX() * 0.55,
        5,
        13.2,
        director.pickNextDrop(ACT1_CORE_POOL),
        SPAWN_Z,
        director.getSector().enemies.formationSpacingMul,
      ),
  },
  {
    progress01: 0.245,
    act: 1,
    action: ({ director, fleet, canisters }) => {
      canisters.spawn(
        director.pickNextDrop(ACT1_CORE_POOL),
        director.pickDynamicLaneX(),
        SPAWN_Z + 5,
      );
      spawnChevronSquadron(
        fleet,
        director.getSector().enemies.dartingInterceptorBias ? 'GLITCH_INTERCEPTOR' : 'BUG_DRONE',
        director.jitterOffset(3.2, 2.4),
        director.getSector().enemies.dartingInterceptorBias ? 4 : 5,
        13.6,
        null,
        SPAWN_Z,
        director.getSector().enemies.formationSpacingMul,
      );
    },
  },
  {
    progress01: 0.295,
    act: 1,
    action: ({ director, fleet }) => {
      fleet.spawnEnemy({
        archetype: 'COMPILER_CARRIER',
        x: director.jitterOffset(0, 3.2),
        z: SPAWN_Z,
        vz: 9.2,
        dropPowerUp: director.pickNextDrop(ACT2_ESCALATION_POOL),
      });
      spawnSineColumn(fleet, 'BUG_DRONE', -7.5, 3, 13.5, 1.8);
      spawnSineColumn(fleet, 'BUG_DRONE', 7.5, 3, 13.5, 1.8);
    },
  },

  // ================= ACT 2: 33.3% - 66.7% (WAVE 2 — GLITCH STORM) =================
  {
    progress01: 1 / 3,
    act: 2,
    action: ({ fleet }) => {
      spawnChevronSquadron(fleet, 'GLITCH_INTERCEPTOR', -4.5, 4, 16.0);
      spawnChevronSquadron(fleet, 'GLITCH_INTERCEPTOR', 4.5, 4, 16.0);
    },
  },
  {
    progress01: 0.395,
    act: 2,
    action: ({ director, fleet }) => {
      const carrierX = director.pickDynamicLaneX();
      fleet.spawnEnemy({
        archetype: 'COMPILER_CARRIER',
        x: carrierX,
        z: SPAWN_Z,
        vz: 9.0,
        dropPowerUp: director.pickNextDrop(ACT2_ESCALATION_POOL),
      });
      spawnSineColumn(
        fleet,
        'GLITCH_INTERCEPTOR',
        carrierX >= 0 ? -5.2 : 5.2,
        4,
        16.4,
        3.6,
      );
    },
  },
  {
    progress01: 0.46,
    act: 2,
    action: ({ director, fleet, canisters }) => {
      canisters.spawn(
        director.pickNextDrop(ACT2_ESCALATION_POOL),
        director.pickDynamicLaneX(),
        SPAWN_Z + 4,
      );
      spawnChevronSquadron(fleet, 'BUG_DRONE', director.jitterOffset(0, 2.5), 6, 14.4);
    },
  },
  {
    progress01: 0.525,
    act: 2,
    action: ({ director, fleet, canisters }) => {
      const flankSign = director.nextRand() < 0.5 ? -1 : 1;
      fleet.spawnEnemy({
        archetype: 'COMPILER_CARRIER',
        x: flankSign * director.jitterOffset(5.2, 1.2),
        z: SPAWN_Z,
        vz: 9.2,
        dropPowerUp: director.pickNextDrop(ACT2_ESCALATION_POOL),
      });
      spawnChevronSquadron(
        fleet,
        'GLITCH_INTERCEPTOR',
        -flankSign * 3.8,
        4,
        16.8,
        director.pickNextDrop(ACT2_ESCALATION_POOL),
      );
      canisters.spawn(
        director.pickNextDrop(ACT2_ESCALATION_POOL),
        director.pickDynamicLaneX(),
        SPAWN_Z + 6,
      );
    },
  },
  {
    progress01: 0.59,
    act: 2,
    action: ({ director, fleet }) => {
      spawnSineColumn(fleet, 'GLITCH_INTERCEPTOR', -6.8, 4, 17.2, 3.2);
      spawnSineColumn(fleet, 'GLITCH_INTERCEPTOR', 6.8, 4, 17.2, 3.2);
      fleet.spawnEnemy({
        archetype: 'COMPILER_CARRIER',
        x: director.jitterOffset(0, 2.8),
        z: SPAWN_Z - 2,
        vz: 9.5,
        dropPowerUp: director.pickNextDrop(ACT3_CLIMAX_POOL),
      });
    },
  },

  // ================= ACT 3: 66.7% - 100% (BOSS CLIMAX — 0x00 NULL-POINTER) =================
  {
    progress01: 2 / 3,
    act: 3,
    action: ({ boss, runDurationSec }) => {
      boss.spawnForRun(runDurationSec);
    },
  },
  {
    progress01: 0.76,
    act: 3,
    action: ({ director, canisters }) => {
      const [leftX, rightX] = director.pickOppositeFlankLanes();
      canisters.spawn(director.pickNextDrop(ACT3_CLIMAX_POOL), leftX, SPAWN_Z + 12);
      canisters.spawn(director.pickNextDrop(ACT3_CLIMAX_POOL), rightX, SPAWN_Z + 12);
    },
  },
  {
    progress01: 0.87,
    act: 3,
    action: ({ director, canisters }) => {
      const [leftX, rightX] = director.pickOppositeFlankLanes();
      canisters.spawn(director.pickNextDrop(ACT3_CLIMAX_POOL), leftX, SPAWN_Z + 12);
      canisters.spawn(director.pickNextDrop(ACT3_CLIMAX_POOL), rightX, SPAWN_Z + 12);
    },
  },
];

export interface WaveStepEvents {
  enteredAct2: boolean;
  enteredBossAct3: boolean;
}

export class WaveDirector {
  private cueCursor = 0;
  private currentAct: WaveAct = 1;
  private sector: SectorConfig = getSectorConfig(DEFAULT_SECTOR_ID);

  private attractSpawnTimer = 0.4;
  private attractWaveCounter = 0;

  private runCounter = 0;
  private rngState = 0x6d2b79f5;
  private lastDropType: PowerUpType | null = null;
  private secondLastDropType: PowerUpType | null = null;
  private lastLaneIdx = -1;
  private readonly dropHistory: PowerUpType[] = [];
  private readonly laneHistory: number[] = [];

  private readonly stepEvents: WaveStepEvents = {
    enteredAct2: false,
    enteredBossAct3: false,
  };

  public setSector(sector: SectorConfig): void {
    this.sector = sector;
  }

  public getSector(): SectorConfig {
    return this.sector;
  }

  public reset(explicitSeed?: number): void {
    this.cueCursor = 0;
    this.currentAct = 1;
    this.attractSpawnTimer = 0.35;
    this.attractWaveCounter = 0;
    this.lastDropType = null;
    this.secondLastDropType = null;
    this.lastLaneIdx = -1;
    this.dropHistory.length = 0;
    this.laneHistory.length = 0;

    this.runCounter += 1;
    const entropy =
      explicitSeed !== undefined
        ? explicitSeed >>> 0
        : ((Math.imul(this.runCounter, 0x9e3779b9) ^ (Date.now() & 0xffffffff)) >>> 0);
    this.rngState = entropy === 0 ? 0x6d2b79f5 : entropy;
  }

  public nextRand(): number {
    // Mulberry32 fast zero-allocation PRNG
    let t = (this.rngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public jitterOffset(center: number, halfSpan: number): number {
    return center + (this.nextRand() * 2 - 1) * halfSpan;
  }

  /**
   * Selects a wave-appropriate PowerUpType while strictly forbidding back-to-back
   * identical repeats and avoiding 2-step A-B-A ping-pong patterns.
   */
  public pickNextDrop(pool: readonly PowerUpType[] = ATTRACT_DEMO_POOL): PowerUpType {
    let candidates = pool.filter((p) => p !== this.lastDropType);
    if (candidates.length === 0) {
      candidates = [...ATTRACT_DEMO_POOL].filter((p) => p !== this.lastDropType);
    }
    if (this.secondLastDropType !== null && candidates.length > 1) {
      const nonPingPong = candidates.filter((p) => p !== this.secondLastDropType);
      if (nonPingPong.length > 0) {
        candidates = nonPingPong;
      }
    }

    const picked = candidates[Math.floor(this.nextRand() * candidates.length)]!;
    this.secondLastDropType = this.lastDropType;
    this.lastDropType = picked;
    this.dropHistory.push(picked);
    return picked;
  }

  /**
   * Picks a dynamic corridor X position across 5 lane zones without repeating
   * the previous lane zone back-to-back.
   */
  public pickDynamicLaneX(): number {
    const laneCount = CORRIDOR_LANE_CENTERS.length;
    let laneIdx = Math.floor(this.nextRand() * laneCount);
    if (laneIdx === this.lastLaneIdx) {
      laneIdx = (laneIdx + 1 + Math.floor(this.nextRand() * (laneCount - 1))) % laneCount;
    }
    this.lastLaneIdx = laneIdx;
    const base = CORRIDOR_LANE_CENTERS[laneIdx]!;
    const x = Number((base + (this.nextRand() * 2 - 1) * 1.15).toFixed(2));
    this.laneHistory.push(x);
    return x;
  }

  public pickOppositeFlankLanes(): [number, number] {
    const leftBase = this.nextRand() < 0.5 ? -8.4 : -4.8;
    const rightBase = this.nextRand() < 0.5 ? 4.8 : 8.4;
    const lx = Number((leftBase + (this.nextRand() * 2 - 1) * 0.95).toFixed(2));
    const rx = Number((rightBase + (this.nextRand() * 2 - 1) * 0.95).toFixed(2));
    this.laneHistory.push(lx, rx);
    return [lx, rx];
  }

  public getDropHistory(): readonly PowerUpType[] {
    return this.dropHistory;
  }

  public getLaneHistory(): readonly number[] {
    return this.laneHistory;
  }

  public getCurrentAct(): WaveAct {
    return this.currentAct;
  }

  public getPhaseTimestamps(runDurationSec: RunDurationSec): {
    wave1StartSec: number;
    wave2StartSec: number;
    bossStartSec: number;
    endSec: number;
  } {
    return {
      wave1StartSec: 0,
      wave2StartSec: Number((runDurationSec / 3).toFixed(4)),
      bossStartSec: Number(((runDurationSec * 2) / 3).toFixed(4)),
      endSec: runDurationSec,
    };
  }

  public stepRunTimeline(params: {
    elapsedSec: number;
    runDurationSec: RunDurationSec;
    fleet: EnemyFleet;
    canisters: PowerUpCanisters;
    boss: NullPointerBoss;
  }): WaveStepEvents {
    this.stepEvents.enteredAct2 = false;
    this.stepEvents.enteredBossAct3 = false;

    const progress01 = params.elapsedSec / params.runDurationSec;

    while (
      this.cueCursor < TIMELINE_CUES.length &&
      progress01 >= TIMELINE_CUES[this.cueCursor]!.progress01 - 1e-6
    ) {
      const cue = TIMELINE_CUES[this.cueCursor]!;
      this.cueCursor += 1;

      if (cue.act === 2 && this.currentAct < 2) {
        this.currentAct = 2;
        this.stepEvents.enteredAct2 = true;
      } else if (cue.act === 3 && this.currentAct < 3) {
        this.currentAct = 3;
        this.stepEvents.enteredBossAct3 = true;
      }

      cue.action({
        director: this,
        fleet: params.fleet,
        canisters: params.canisters,
        boss: params.boss,
        runDurationSec: params.runDurationSec,
      });
    }

    return this.stepEvents;
  }

  /**
   * Immediately populates the entire flight corridor (early top entry, upper-mid flanks,
   * and mid-corridor engagement) at t = 0 in Attract Mode so passersby see real, full
   * enemy flight paths and dogfighting on frame 0.
   */
  public seedInitialAttractAction(
    fleet: EnemyFleet,
    canisters: PowerUpCanisters,
  ): void {
    // 1. Active mid-corridor skirmish right in clear view
    spawnChevronSquadron(
      fleet,
      'BUG_DRONE',
      0,
      3,
      11.8,
      this.pickNextDrop(ATTRACT_DEMO_POOL),
      -15.5,
    );

    // 2. Flanking Strike Interceptors visibly weaving down the left & right lanes
    fleet.spawnEnemy({
      archetype: 'GLITCH_INTERCEPTOR',
      x: -6.8,
      z: -26.5,
      vz: 14.2,
      swayAmp: 2.4,
      swayFreq: 2.5,
      initialFireDelay: 0.75,
    });
    fleet.spawnEnemy({
      archetype: 'GLITCH_INTERCEPTOR',
      x: 6.8,
      z: -29.0,
      vz: 14.2,
      swayAmp: 2.4,
      swayFreq: 2.5,
      phaseOffset: 1.3,
      initialFireDelay: 0.9,
    });

    // 3. Early top-of-corridor squadron visibly entering along the upper flight path
    spawnChevronSquadron(fleet, 'BUG_DRONE', -4.2, 3, 12.2, null, -38.5);

    canisters.spawn(this.pickNextDrop(ATTRACT_DEMO_POOL), this.pickDynamicLaneX(), -11.5);
    this.attractSpawnTimer = 1.85;
    this.attractWaveCounter = 1;
  }

  /**
   * Drives endless 60fps background flight combat for Attract Mode spectators,
   * spawning full visible formations early at the top of the corridor across varied lanes.
   */
  public stepAttractDemo(
    dt: number,
    fleet: EnemyFleet,
    canisters: PowerUpCanisters,
  ): void {
    this.attractSpawnTimer -= dt;
    if (this.attractSpawnTimer > 0) {
      return;
    }

    this.attractSpawnTimer = 2.2;
    const stepIdx = this.attractWaveCounter++;
    const shouldDrop = stepIdx % 2 === 0;
    const drop = shouldDrop ? this.pickNextDrop(ATTRACT_DEMO_POOL) : null;
    const laneX = this.pickDynamicLaneX();

    if (stepIdx % 3 === 0) {
      spawnChevronSquadron(
        fleet,
        this.sector.enemies.dartingInterceptorBias && stepIdx % 6 === 0
          ? 'GLITCH_INTERCEPTOR'
          : 'BUG_DRONE',
        laneX * 0.65,
        4,
        12.2,
        drop,
        SPAWN_Z,
        this.sector.enemies.formationSpacingMul,
      );
    } else if (stepIdx % 3 === 1) {
      const flankX = laneX >= 0 ? 6.4 : -6.4;
      spawnSineColumn(fleet, 'GLITCH_INTERCEPTOR', flankX, 3, 14.6, 2.8, SPAWN_Z);
      if (drop) {
        canisters.spawn(drop, this.pickDynamicLaneX(), SPAWN_Z + 4);
      }
    } else {
      const carrierX = laneX * 0.6;
      fleet.spawnEnemy({
        archetype: 'COMPILER_CARRIER',
        x: carrierX,
        z: SPAWN_Z,
        vz: 9.2,
        dropPowerUp: drop ?? this.pickNextDrop(ATTRACT_DEMO_POOL),
      });
      // Escort wingmen flanking the carrier along its full flight path
      fleet.spawnEnemy({
        archetype: 'BUG_DRONE',
        x: carrierX - 3.6,
        z: SPAWN_Z - 1.8,
        vz: 11.4,
        swayAmp: 1.2,
        swayFreq: 2.1,
      });
      fleet.spawnEnemy({
        archetype: 'BUG_DRONE',
        x: carrierX + 3.6,
        z: SPAWN_Z - 1.8,
        vz: 11.4,
        swayAmp: 1.2,
        swayFreq: 2.1,
        phaseOffset: Math.PI,
      });
    }
  }
}
