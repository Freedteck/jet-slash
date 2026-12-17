import { describe, expect, it } from 'vitest';
import { FIXED_DT, LAUNCH_SWOOP_DURATION } from '../engine/core/MathScratch';
import { JetslashEngine } from '../engine/core/JetslashEngine';
import { ObjectPool } from '../engine/pools/ObjectPool';

interface DummyNode {
  id: number;
  active: boolean;
}

describe('ObjectPool Fixed-Capacity & Zero-Leak Guarantees', () => {
  it('pre-allocates fixed capacity, recycles instances without new allocations, and ignores double-release', () => {
    let factoryCalls = 0;
    const pool = new ObjectPool<DummyNode>({
      capacity: 4,
      factory: (idx) => {
        factoryCalls += 1;
        return { id: idx, active: false };
      },
      onAcquire: (n) => {
        n.active = true;
      },
      onRelease: (n) => {
        n.active = false;
      },
    });

    expect(factoryCalls).toBe(4);
    expect(pool.activeCount).toBe(0);
    expect(pool.freeCount).toBe(4);

    const a = pool.acquire()!;
    const b = pool.acquire()!;
    const c = pool.acquire()!;
    const d = pool.acquire()!;
    expect(pool.acquire()).toBeNull(); // Exhausted safely returns null
    expect(pool.activeCount).toBe(4);
    expect(factoryCalls).toBe(4); // Zero extra allocations

    // Release middle element (swap-with-last) and verify idempotency
    expect(pool.release(b)).toBe(true);
    expect(pool.release(b)).toBe(false);
    expect(pool.activeCount).toBe(3);
    expect(b.active).toBe(false);

    // Re-acquiring reuses exact `b` reference
    const reused = pool.acquire()!;
    expect(reused).toBe(b);
    expect(reused.active).toBe(true);

    pool.releaseAll();
    expect(pool.activeCount).toBe(0);
    expect(pool.freeCount).toBe(4);
    expect(a.active || b.active || c.active || d.active).toBe(false);
  });

  it('reclaims oldest active item safely when reclaimOldestWhenFull is enabled', () => {
    const pool = new ObjectPool<DummyNode>({
      capacity: 2,
      reclaimOldestWhenFull: true,
      factory: (idx) => ({ id: idx, active: false }),
      onAcquire: (n) => {
        n.active = true;
      },
      onRelease: (n) => {
        n.active = false;
      },
    });

    const first = pool.acquire()!;
    const second = pool.acquire()!;
    expect(pool.activeCount).toBe(2);

    const third = pool.acquire()!;
    expect(pool.activeCount).toBe(2);
    expect(third).toBe(first);
    expect(second.active).toBe(true);
  });

  it('survives 55 consecutive multi-wave & boss booth soak resets with zero orphaned entities', () => {
    const engine = new JetslashEngine({ headless: true });

    for (let run = 0; run < 55; run += 1) {
      engine.selectSector(run % 3 === 1 ? 'ORBITAL' : run % 3 === 2 ? 'NEBULA' : 'STRATOSPHERE');
      engine.startLaunch();
      const swoopSteps = Math.ceil(LAUNCH_SWOOP_DURATION / FIXED_DT) + 1;
      for (let s = 0; s < swoopSteps; s += 1) {
        engine.tick(FIXED_DT);
      }

      // Activate multiple weapons & simulate combat across Wave 1, Wave 2, and Boss Climax
      engine.weapons.activatePowerUp('OVERCLOCK');
      engine.weapons.activatePowerUp('MULTI_THREAD');
      engine.weapons.activatePowerUp('PAYLOAD');
      engine.weapons.activatePowerUp('FIREWALL');

      // Spawn Wave 1 & Wave 2 squadrons, canisters, player bolts/rockets, explosions, and Boss salvos
      engine.waveDirector.stepRunTimeline({
        elapsedSec: 38,
        runDurationSec: 60,
        fleet: engine.enemyFleet,
        canisters: engine.canisters,
        boss: engine.boss,
      });
      engine.waveDirector.stepRunTimeline({
        elapsedSec: 45,
        runDurationSec: 60,
        fleet: engine.enemyFleet,
        canisters: engine.canisters,
        boss: engine.boss,
      });

      // Step active combat frames so bullets, rockets, enemy shots, boss curtains, and shrapnel are all live
      for (let t = 0; t < 35; t += 1) {
        engine.tick(0.08);
      }
      expect(engine.getTotalPooledActiveCount()).toBeGreaterThan(0);
      expect(engine.boss.isActive()).toBe(true);

      // Reset run and assert 100% of pools report activeCount === 0
      engine.resetRun();
      expect(engine.getTotalPooledActiveCount()).toBe(0);
      expect(engine.projectiles.activeCount).toBe(0);
      expect(engine.enemyFleet.activeCount).toBe(0);
      expect(engine.canisters.activeCount).toBe(0);
      expect(engine.explosions.activeCount).toBe(0);
      expect(engine.boss.isActive()).toBe(false);
    }

    engine.dispose();
  });
});
