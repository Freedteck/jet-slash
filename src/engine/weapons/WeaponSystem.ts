import type { PowerUpType } from '../../state/ArcadeStore';
import type { JetWeaponVisualState } from '../entities/SkyPiercerJet';

export const POWERUP_DURATIONS_SEC: Readonly<Record<Exclude<PowerUpType, 'FIREWALL'>, number>> = {
  OVERCLOCK: 9.0,
  DOUBLE_SHOT: 9.5,
  MULTI_THREAD: 9.5,
  PAYLOAD: 9.5,
  REFACTOR: 8.0,
};

export const MAX_FIREWALL_CHARGES = 2;
export const BASE_PRIMARY_FIRE_INTERVAL = 0.125;
export const PAYLOAD_FIRE_INTERVAL = 0.62;
export const REFACTOR_TICK_INTERVAL = 1 / 12;

export type PrimaryShotMode = 'SINGLE' | 'DOUBLE' | 'TRIPLE';

export interface PrimaryShotSpec {
  offsetX: number;
  offsetZ: number;
  dirX: number;
  dirZ: number;
  damage: number;
  speed: number;
  overclocked: boolean;
  mode: PrimaryShotMode;
}

export interface WeaponStepOutput {
  primaryShotsCount: number;
  primaryShots: readonly PrimaryShotSpec[];
  firePayloadPair: boolean;
  fireRefactorTick: boolean;
  refactorBeamActive: boolean;
}

const SPREAD_ANGLE_RAD = (22 * Math.PI) / 180;
const SIN_SPREAD = Math.sin(SPREAD_ANGLE_RAD);
const COS_SPREAD = Math.cos(SPREAD_ANGLE_RAD);

/**
 * Six-power-up arcade ordnance controller:
 * - OVERCLOCK: 2x primary fire rate + faster golden-hot bolts (stacks with Double / Multi-Thread)
 * - DOUBLE_SHOT: Parallel twin wing streams
 * - MULTI_THREAD: 3-way angled spread (-22 / 0 / +22 deg), supersedes Double Shot
 * - PAYLOAD: Autonomous wing-mounted AoE rockets fired alongside primary guns
 * - REFACTOR: Continuous piercing white-magenta-violet nose beam (12Hz tick damage)
 * - FIREWALL: Up to 2 diegetic shield aura charges absorbing hits while preserving combo
 */
export class WeaponSystem {
  private overclockTimer = 0;
  private doubleShotTimer = 0;
  private multiThreadTimer = 0;
  private payloadTimer = 0;
  private refactorTimer = 0;
  private shieldCharges = 0;

  private primaryCooldown = 0;
  private payloadCooldown = 0;
  private refactorTickCooldown = 0;

  // Pre-allocated output buffers to eliminate per-frame allocations
  private readonly shotSpecs: PrimaryShotSpec[] = Array.from({ length: 3 }, () => ({
    offsetX: 0,
    offsetZ: -1.4,
    dirX: 0,
    dirZ: -1,
    damage: 14,
    speed: 62,
    overclocked: false,
    mode: 'SINGLE' as PrimaryShotMode,
  }));

  private readonly stepOutput: WeaponStepOutput = {
    primaryShotsCount: 0,
    primaryShots: this.shotSpecs,
    firePayloadPair: false,
    fireRefactorTick: false,
    refactorBeamActive: false,
  };

  private readonly visualState: JetWeaponVisualState = {
    overclock01: 0,
    spreadTier: 0,
    payload01: 0,
    refactor01: 0,
    shieldCharges: 0,
  };

  private readonly hudTimersRecord: Partial<Record<Exclude<PowerUpType, 'FIREWALL'>, number>> = {};

  public reset(): void {
    this.overclockTimer = 0;
    this.doubleShotTimer = 0;
    this.multiThreadTimer = 0;
    this.payloadTimer = 0;
    this.refactorTimer = 0;
    this.shieldCharges = 0;
    this.primaryCooldown = 0;
    this.payloadCooldown = 0;
    this.refactorTickCooldown = 0;
  }

  public getShieldCharges(): number {
    return this.shieldCharges;
  }

  public getRemainingTimer(type: Exclude<PowerUpType, 'FIREWALL'>): number {
    switch (type) {
      case 'OVERCLOCK':
        return this.overclockTimer;
      case 'DOUBLE_SHOT':
        return this.doubleShotTimer;
      case 'MULTI_THREAD':
        return this.multiThreadTimer;
      case 'PAYLOAD':
        return this.payloadTimer;
      case 'REFACTOR':
        return this.refactorTimer;
    }
  }

  /**
   * Applies a collected power-up canister. Returns `{ wasAlreadyActive }` so ScoreSystem
   * can award the +750 OVERLOAD pickup bonus when refreshing an active slot!
   */
  public activatePowerUp(type: PowerUpType): { wasAlreadyActive: boolean } {
    switch (type) {
      case 'OVERCLOCK': {
        const wasAlreadyActive = this.overclockTimer > 0;
        this.overclockTimer = POWERUP_DURATIONS_SEC.OVERCLOCK;
        this.primaryCooldown = Math.min(this.primaryCooldown, BASE_PRIMARY_FIRE_INTERVAL * 0.5);
        return { wasAlreadyActive };
      }
      case 'DOUBLE_SHOT': {
        if (this.multiThreadTimer > 0) {
          // Multi-Thread supersedes Double Shot; refresh Multi-Thread timer instead of downgrading!
          this.multiThreadTimer = POWERUP_DURATIONS_SEC.MULTI_THREAD;
          return { wasAlreadyActive: true };
        }
        const wasAlreadyActive = this.doubleShotTimer > 0;
        this.doubleShotTimer = POWERUP_DURATIONS_SEC.DOUBLE_SHOT;
        return { wasAlreadyActive };
      }
      case 'MULTI_THREAD': {
        const wasAlreadyActive = this.multiThreadTimer > 0;
        this.multiThreadTimer = POWERUP_DURATIONS_SEC.MULTI_THREAD;
        this.doubleShotTimer = 0;
        return { wasAlreadyActive };
      }
      case 'PAYLOAD': {
        const wasAlreadyActive = this.payloadTimer > 0;
        this.payloadTimer = POWERUP_DURATIONS_SEC.PAYLOAD;
        this.payloadCooldown = Math.min(this.payloadCooldown, 0.08);
        return { wasAlreadyActive };
      }
      case 'REFACTOR': {
        const wasAlreadyActive = this.refactorTimer > 0;
        this.refactorTimer = POWERUP_DURATIONS_SEC.REFACTOR;
        return { wasAlreadyActive };
      }
      case 'FIREWALL': {
        const wasAlreadyActive = this.shieldCharges >= MAX_FIREWALL_CHARGES;
        this.shieldCharges = Math.min(MAX_FIREWALL_CHARGES, this.shieldCharges + 1);
        return { wasAlreadyActive };
      }
    }
  }

  /**
   * Resolves an incoming hit against Firewall charges:
   * - If shielded: consumes 1 charge and returns 'SHIELD_ABSORBED' (combo & weapons preserved).
   * - If unshielded: steps down one active weapon tier and returns 'HULL_DAMAGED'.
   */
  public resolveIncomingHit(): 'SHIELD_ABSORBED' | 'HULL_DAMAGED' {
    if (this.shieldCharges > 0) {
      this.shieldCharges -= 1;
      return 'SHIELD_ABSORBED';
    }

    // Step down one active weapon tier on unshielded hull damage (fair, non-run-ending penalty)
    if (this.refactorTimer > 0) {
      this.refactorTimer = 0;
    } else if (this.multiThreadTimer > 0) {
      this.doubleShotTimer = Math.min(this.multiThreadTimer, 5.5);
      this.multiThreadTimer = 0;
    } else if (this.payloadTimer > 0) {
      this.payloadTimer = 0;
    } else if (this.overclockTimer > 0) {
      this.overclockTimer = 0;
    } else if (this.doubleShotTimer > 0) {
      this.doubleShotTimer = 0;
    }

    return 'HULL_DAMAGED';
  }

  public step(dt: number, firingEnabled: boolean): WeaponStepOutput {
    if (this.overclockTimer > 0) this.overclockTimer = Math.max(0, this.overclockTimer - dt);
    if (this.doubleShotTimer > 0) this.doubleShotTimer = Math.max(0, this.doubleShotTimer - dt);
    if (this.multiThreadTimer > 0) this.multiThreadTimer = Math.max(0, this.multiThreadTimer - dt);
    if (this.payloadTimer > 0) this.payloadTimer = Math.max(0, this.payloadTimer - dt);
    if (this.refactorTimer > 0) this.refactorTimer = Math.max(0, this.refactorTimer - dt);

    if (this.primaryCooldown > 0) this.primaryCooldown -= dt;
    if (this.payloadCooldown > 0) this.payloadCooldown -= dt;
    if (this.refactorTickCooldown > 0) this.refactorTickCooldown -= dt;

    this.stepOutput.primaryShotsCount = 0;
    this.stepOutput.firePayloadPair = false;
    this.stepOutput.fireRefactorTick = false;
    this.stepOutput.refactorBeamActive = firingEnabled && this.refactorTimer > 0;

    if (!firingEnabled) {
      return this.stepOutput;
    }

    const isOverclocked = this.overclockTimer > 0;
    const fireInterval = isOverclocked ? BASE_PRIMARY_FIRE_INTERVAL * 0.5 : BASE_PRIMARY_FIRE_INTERVAL;
    const boltSpeed = isOverclocked ? 74 : 62;
    const boltDamage = isOverclocked ? 15 : 14;

    if (this.primaryCooldown <= 0) {
      this.primaryCooldown += fireInterval;
      if (this.primaryCooldown < 0) {
        this.primaryCooldown = fireInterval;
      }

      if (this.multiThreadTimer > 0) {
        // Clear, wide 3-way fan spread (-22 deg, 0 deg, +22 deg)
        this.writeSpec(0, -0.72, -1.35, -SIN_SPREAD, -COS_SPREAD, boltDamage, boltSpeed, isOverclocked, 'TRIPLE');
        this.writeSpec(1, 0, -1.75, 0, -1, boltDamage, boltSpeed, isOverclocked, 'TRIPLE');
        this.writeSpec(2, 0.72, -1.35, SIN_SPREAD, -COS_SPREAD, boltDamage, boltSpeed, isOverclocked, 'TRIPLE');
        this.stepOutput.primaryShotsCount = 3;
      } else if (this.doubleShotTimer > 0) {
        // Wide wing-mounted twin parallel streams
        this.writeSpec(0, -0.86, -1.4, 0, -1, boltDamage, boltSpeed, isOverclocked, 'DOUBLE');
        this.writeSpec(1, 0.86, -1.4, 0, -1, boltDamage, boltSpeed, isOverclocked, 'DOUBLE');
        this.stepOutput.primaryShotsCount = 2;
      } else {
        // Focused centerline cannon
        this.writeSpec(0, 0, -1.65, 0, -1, boltDamage, boltSpeed, isOverclocked, 'SINGLE');
        this.stepOutput.primaryShotsCount = 1;
      }
    }

    if (this.payloadTimer > 0 && this.payloadCooldown <= 0) {
      this.payloadCooldown = PAYLOAD_FIRE_INTERVAL;
      this.stepOutput.firePayloadPair = true;
    }

    if (this.refactorTimer > 0 && this.refactorTickCooldown <= 0) {
      this.refactorTickCooldown = REFACTOR_TICK_INTERVAL;
      this.stepOutput.fireRefactorTick = true;
    }

    return this.stepOutput;
  }

  private writeSpec(
    idx: number,
    offsetX: number,
    offsetZ: number,
    dirX: number,
    dirZ: number,
    damage: number,
    speed: number,
    overclocked: boolean,
    mode: PrimaryShotMode,
  ): void {
    const spec = this.shotSpecs[idx]!;
    spec.offsetX = offsetX;
    spec.offsetZ = offsetZ;
    spec.dirX = dirX;
    spec.dirZ = dirZ;
    spec.damage = damage;
    spec.speed = speed;
    spec.overclocked = overclocked;
    spec.mode = mode;
  }

  public getJetVisualState(): JetWeaponVisualState {
    this.visualState.overclock01 = this.overclockTimer / POWERUP_DURATIONS_SEC.OVERCLOCK;
    this.visualState.spreadTier =
      this.multiThreadTimer > 0 ? 2 : this.doubleShotTimer > 0 ? 1 : 0;
    this.visualState.payload01 = this.payloadTimer / POWERUP_DURATIONS_SEC.PAYLOAD;
    this.visualState.refactor01 = this.refactorTimer / POWERUP_DURATIONS_SEC.REFACTOR;
    this.visualState.shieldCharges = this.shieldCharges;
    return this.visualState;
  }

  public getActiveHudTimers(): Partial<Record<Exclude<PowerUpType, 'FIREWALL'>, number>> {
    delete this.hudTimersRecord.OVERCLOCK;
    delete this.hudTimersRecord.DOUBLE_SHOT;
    delete this.hudTimersRecord.MULTI_THREAD;
    delete this.hudTimersRecord.PAYLOAD;
    delete this.hudTimersRecord.REFACTOR;

    if (this.overclockTimer > 0) this.hudTimersRecord.OVERCLOCK = this.overclockTimer;
    if (this.multiThreadTimer > 0) this.hudTimersRecord.MULTI_THREAD = this.multiThreadTimer;
    else if (this.doubleShotTimer > 0) this.hudTimersRecord.DOUBLE_SHOT = this.doubleShotTimer;
    if (this.payloadTimer > 0) this.hudTimersRecord.PAYLOAD = this.payloadTimer;
    if (this.refactorTimer > 0) this.hudTimersRecord.REFACTOR = this.refactorTimer;

    return this.hudTimersRecord;
  }
}
