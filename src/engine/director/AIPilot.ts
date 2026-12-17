import { clamp, CORRIDOR_HALF_WIDTH } from '../core/MathScratch';
import type { EnemyFleet } from '../entities/EnemyFleet';
import type { NullPointerBoss } from '../entities/NullPointerBoss';
import type { PowerUpCanisters } from '../entities/PowerUpCanisters';
import type { ProjectileField } from '../entities/ProjectileField';

const AI_MAX_SPEED = 24.5;

/**
 * Zero-allocation potential-field autonomous pilot for Attract Mode:
 * - Repels from incoming coral/magenta enemy projectiles & laser curtains
 * - Seeks nearby floating Power-Up canisters
 * - Aligns horizontally with enemy squadrons to demonstrate weapon upgrades
 */
export class AIPilot {
  private cruiseClock = 0;

  public reset(): void {
    this.cruiseClock = 0;
  }

  public step(params: {
    dt: number;
    currentX: number;
    pilotZ: number;
    fleet: EnemyFleet;
    projectiles: ProjectileField;
    canisters: PowerUpCanisters;
    boss: NullPointerBoss;
  }): { x: number; velXNorm: number } {
    const { dt, currentX, pilotZ, fleet, projectiles, canisters, boss } = params;
    this.cruiseClock += dt;

    // Gentle baseline weave so the wingman always banks dynamically even between waves
    let desiredX = Math.sin(this.cruiseClock * 1.15) * 4.8;

    // 1. Align with nearest priority enemy or exposed boss core
    const nearestEnemyX = fleet.findNearestEnemyX(currentX);
    if (nearestEnemyX !== null) {
      desiredX = nearestEnemyX;
    } else if (boss.isActive()) {
      desiredX = boss.x;
    }

    // 2. Strong attraction to collectible Power-Up canisters in forward lane
    const pickups = canisters.pool.active;
    let bestCanisterDist = Infinity;
    for (let i = 0; i < pickups.length; i += 1) {
      const c = pickups[i]!;
      if (c.z > pilotZ - 20 && c.z < pilotZ + 1.5) {
        const d = Math.hypot(c.x - currentX, (pilotZ - c.z) * 0.4);
        if (d < bestCanisterDist) {
          bestCanisterDist = d;
          desiredX = c.x;
        }
      }
    }

    // 3. Urgent threat repulsion from incoming enemy shots & boss laser curtains
    let dodgePushX = 0;
    const shots = projectiles.enemyShots.active;
    for (let i = 0; i < shots.length; i += 1) {
      const s = shots[i]!;
      const dz = pilotZ - s.z;
      if (dz > -1.2 && dz < 14.5) {
        const timeToReach = s.vz > 1 ? dz / s.vz : 0.5;
        const predictedX = s.x + s.vx * Math.max(0, timeToReach);
        const dx = currentX - predictedX;
        if (Math.abs(dx) < 3.4) {
          const dir = dx === 0 ? (currentX >= 0 ? -1 : 1) : Math.sign(dx);
          const urgency = (1 - Math.abs(dx) / 3.4) * (1 - Math.max(0, dz) / 14.5);
          dodgePushX += dir * urgency * 15.0;
        }
      }
    }

    if (boss.isLaserTelegraphing() || boss.isLaserLethal()) {
      const curtains = [boss.leftCurtainX, boss.rightCurtainX];
      for (let i = 0; i < curtains.length; i += 1) {
        const cx = curtains[i]!;
        const dx = currentX - cx;
        if (Math.abs(dx) < 3.2) {
          const dir = dx === 0 ? (cx > 0 ? -1 : 1) : Math.sign(dx);
          dodgePushX += dir * 14.0;
        }
      }
    }

    const finalTargetX = clamp(
      desiredX + dodgePushX,
      -CORRIDOR_HALF_WIDTH + 1.4,
      CORRIDOR_HALF_WIDTH - 1.4,
    );

    const maxDelta = AI_MAX_SPEED * dt;
    const stepX = clamp(finalTargetX - currentX, -maxDelta, maxDelta);
    const nextX = clamp(currentX + stepX, -CORRIDOR_HALF_WIDTH + 1.1, CORRIDOR_HALF_WIDTH - 1.1);
    const velXNorm = dt > 0 ? clamp(stepX / dt / AI_MAX_SPEED, -1, 1) : 0;

    return { x: nextX, velXNorm };
  }
}
