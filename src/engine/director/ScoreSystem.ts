import {
  computePilotRank,
  type RunDurationSec,
  type RunSummary,
} from '../../state/ArcadeStore';
import { clamp } from '../core/MathScratch';
import { DEFAULT_SECTOR_ID, type SectorId } from '../core/SectorConfig';

export type EnemyArchetype = 'BUG_DRONE' | 'GLITCH_INTERCEPTOR' | 'COMPILER_CARRIER';

export const ENEMY_BASE_POINTS: Readonly<Record<EnemyArchetype, number>> = {
  BUG_DRONE: 100,
  GLITCH_INTERCEPTOR: 250,
  COMPILER_CARRIER: 400,
};

export const SQUADRON_WIPE_BASE_BONUS = 1_000;
export const POWERUP_PICKUP_POINTS = 300;
export const POWERUP_OVERLOAD_POINTS = 750;
export const BOSS_HULL_HIT_POINTS = 40;
export const BOSS_REACTOR_CORE_HIT_POINTS = 100; // 2.5x hull hit points!
export const BOSS_PYLON_DESTROY_BONUS = 3_000;
export const BOSS_DEFEATED_BASE_BONUS = 25_000;
export const BOSS_SPEED_KILL_PER_SEC = 500;

export const MIN_COMBO = 1.0;
export const MAX_COMBO = 8.0;

/**
 * Score-attack telemetry & combo multiplier state machine:
 * - Combo climbs smoothly from x1.0 -> x2.0 -> x4.0 -> x8.0 on consecutive kills and boss hits.
 * - Resets to x1.0 on unshielded hull damage (preserved when Firewall absorbs a hit).
 */
export class ScoreSystem {
  public score = 0;
  public combo = MIN_COMBO;
  public maxCombo = MIN_COMBO;
  public kills = 0;
  public squadronWipes = 0;
  public powerUpsCollected = 0;
  public bossDefeated = false;

  private rawComboMeter = MIN_COMBO;

  public reset(): void {
    this.score = 0;
    this.combo = MIN_COMBO;
    this.maxCombo = MIN_COMBO;
    this.rawComboMeter = MIN_COMBO;
    this.kills = 0;
    this.squadronWipes = 0;
    this.powerUpsCollected = 0;
    this.bossDefeated = false;
  }

  public getComboProgress01(): number {
    return clamp((this.rawComboMeter - MIN_COMBO) / (MAX_COMBO - MIN_COMBO), 0, 1);
  }

  private bumpCombo(delta: number): void {
    this.rawComboMeter = clamp(this.rawComboMeter + delta, MIN_COMBO, MAX_COMBO);
    // Quantize display/scoring multiplier to crisp 0.1 arcade increments up to x8.0
    this.combo = Math.round(this.rawComboMeter * 10) / 10;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
  }

  public resetComboOnUnshieldedHit(): void {
    this.rawComboMeter = MIN_COMBO;
    this.combo = MIN_COMBO;
  }

  public awardEnemyKill(archetype: EnemyArchetype): number {
    this.kills += 1;
    const base = ENEMY_BASE_POINTS[archetype];
    const points = Math.round(base * this.combo);
    this.score += points;
    const step =
      archetype === 'COMPILER_CARRIER'
        ? 0.55
        : archetype === 'GLITCH_INTERCEPTOR'
          ? 0.42
          : 0.3;
    this.bumpCombo(step);
    return points;
  }

  public awardSquadronWipe(): number {
    this.squadronWipes += 1;
    const points = Math.round(SQUADRON_WIPE_BASE_BONUS * this.combo);
    this.score += points;
    this.bumpCombo(0.5);
    return points;
  }

  public awardPowerUpPickup(wasAlreadyActive: boolean): number {
    this.powerUpsCollected += 1;
    const base = wasAlreadyActive ? POWERUP_OVERLOAD_POINTS : POWERUP_PICKUP_POINTS;
    const points = Math.round(base * this.combo);
    this.score += points;
    this.bumpCombo(0.25);
    return points;
  }

  public awardBossHit(coreExposed: boolean): number {
    const base = coreExposed ? BOSS_REACTOR_CORE_HIT_POINTS : BOSS_HULL_HIT_POINTS;
    const points = Math.round(base * this.combo);
    this.score += points;
    this.bumpCombo(coreExposed ? 0.1 : 0.05);
    return points;
  }

  public awardBossPylonDestroyed(): number {
    const points = BOSS_PYLON_DESTROY_BONUS;
    this.score += points;
    this.bumpCombo(0.8);
    return points;
  }

  public awardBossDefeated(secondsRemaining: number): number {
    if (this.bossDefeated) {
      return 0;
    }
    this.bossDefeated = true;
    const cleanRemaining = Math.max(0, secondsRemaining);
    const bonus = BOSS_DEFEATED_BASE_BONUS + Math.round(BOSS_SPEED_KILL_PER_SEC * cleanRemaining);
    this.score += bonus;
    return bonus;
  }

  public buildRunSummary(params: {
    bossHp01: number;
    durationPlayedSec: number;
    configuredDurationSec: RunDurationSec;
    sector?: SectorId;
  }): RunSummary {
    const bossDefeated = this.bossDefeated || params.bossHp01 <= 0;
    const bossHpRemainingPct = bossDefeated
      ? 0
      : clamp(Math.ceil(params.bossHp01 * 100), 1, 100);

    return {
      score: this.score,
      rank: computePilotRank(this.score, bossDefeated),
      sector: params.sector ?? DEFAULT_SECTOR_ID,
      maxCombo: Math.round(this.maxCombo * 10) / 10,
      kills: this.kills,
      squadronWipes: this.squadronWipes,
      powerUpsCollected: this.powerUpsCollected,
      bossDefeated,
      bossHpRemainingPct,
      durationPlayedSec: Number(params.durationPlayedSec.toFixed(2)),
      configuredDurationSec: params.configuredDurationSec,
    };
  }
}
