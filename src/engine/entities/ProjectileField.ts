import * as THREE from 'three';
import { CORRIDOR_HALF_WIDTH, DESPAWN_Z, SPAWN_Z } from '../core/MathScratch';
import { ObjectPool } from '../pools/ObjectPool';
import type { PrimaryShotMode } from '../weapons/WeaponSystem';

export interface PlayerBolt {
  group: THREE.Group;
  lanceMesh: THREE.Mesh;
  fanSpearMesh: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
}

export interface PlayerRocket {
  group: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  aoeRadius: number;
  age: number;
  trailCooldown: number;
}

interface RocketSmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  lifetime: number;
}

export interface EnemyProjectile {
  group: THREE.Group;
  shellMat: THREE.MeshBasicMaterial;
  rimMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  phase: number;
}

export const REFACTOR_BEAM_HALF_WIDTH = 0.85;
export const REFACTOR_TICK_DAMAGE = 28;
export const PAYLOAD_DIRECT_DAMAGE = 92;
export const PAYLOAD_AOE_RADIUS = 4.3;

const LASER_PULSE_RING_COUNT = 5;

export class ProjectileField {
  public readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  public readonly playerBolts: ObjectPool<PlayerBolt>;
  public readonly playerRockets: ObjectPool<PlayerRocket>;
  public readonly enemyShots: ObjectPool<EnemyProjectile>;
  private readonly rocketSmokePool: ObjectPool<RocketSmokePuff>;

  private readonly laserGroup = new THREE.Group();
  private readonly laserCoreMat: THREE.MeshBasicMaterial;
  private readonly laserSheathMat: THREE.MeshBasicMaterial;
  private readonly laserGlowMat: THREE.MeshBasicMaterial;
  private readonly laserMuzzleOrb: THREE.Mesh;
  private readonly laserPulseRings: THREE.Mesh[] = [];
  private laserClock = 0;

  constructor(scene: THREE.Scene) {
    // 1. Distinct Player Primary Bolts:
    // - Standard/Twin Lance (crisp white hot core + outer colored plasma sheath)
    // - Triple-Shot Fan Spear (wide arrowhead diamond spear so 3-way fan spread is unmistakable)
    const lanceOuterGeo = new THREE.BoxGeometry(0.24, 0.14, 1.45);
    const lanceCoreGeo = new THREE.BoxGeometry(0.1, 0.18, 1.25);
    const fanSpearGeo = new THREE.ConeGeometry(0.32, 1.35, 4);
    fanSpearGeo.rotateX(-Math.PI / 2);
    fanSpearGeo.scale(1.15, 0.45, 1);

    const boltCoreWhiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', fog: false });
    this.geometries.push(lanceOuterGeo, lanceCoreGeo, fanSpearGeo);
    this.materials.push(boltCoreWhiteMat);

    this.playerBolts = new ObjectPool<PlayerBolt>({
      capacity: 180,
      reclaimOldestWhenFull: true,
      factory: () => {
        const outerMat = new THREE.MeshBasicMaterial({ color: '#00AEEF', fog: false });
        this.materials.push(outerMat);

        const group = new THREE.Group();
        const lanceMesh = new THREE.Mesh(lanceOuterGeo, outerMat);
        lanceMesh.add(new THREE.Mesh(lanceCoreGeo, boltCoreWhiteMat));

        const fanSpearMesh = new THREE.Mesh(fanSpearGeo, outerMat);
        const spearCore = new THREE.Mesh(lanceCoreGeo, boltCoreWhiteMat);
        spearCore.scale.set(0.9, 1, 0.7);
        fanSpearMesh.add(spearCore);

        group.add(lanceMesh, fanSpearMesh);
        group.visible = false;
        this.root.add(group);

        return {
          group,
          lanceMesh,
          fanSpearMesh,
          outerMat,
          x: 0,
          z: 0,
          vx: 0,
          vz: -62,
          damage: 14,
          radius: 0.36,
        };
      },
      onAcquire: (b) => {
        b.group.visible = true;
      },
      onRelease: (b) => {
        b.group.visible = false;
        b.group.position.set(0, -200, 0);
      },
    });

    // 2. Player Payload Finned Missiles + Exhaust Smoke/Flame Trail
    const missileBodyGeo = new THREE.CylinderGeometry(0.2, 0.22, 1.2, 8);
    missileBodyGeo.rotateX(Math.PI / 2);
    const missileWarheadGeo = new THREE.ConeGeometry(0.22, 0.58, 8);
    missileWarheadGeo.rotateX(-Math.PI / 2);
    missileWarheadGeo.translate(0, 0, -0.86);
    const missileFinHGeo = new THREE.BoxGeometry(0.96, 0.07, 0.38);
    missileFinHGeo.translate(0, 0, 0.42);
    const missileFinVGeo = new THREE.BoxGeometry(0.07, 0.96, 0.38);
    missileFinVGeo.translate(0, 0, 0.42);
    const rocketPlumeGeo = new THREE.ConeGeometry(0.22, 0.95, 6);
    rocketPlumeGeo.rotateX(Math.PI / 2);
    rocketPlumeGeo.translate(0, 0, 1.02);

    const missileHullMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#334155',
      emissiveIntensity: 0.3,
      flatShading: true,
      fog: false,
    });
    const warheadMat = new THREE.MeshBasicMaterial({ color: '#FF6A00', fog: false });
    const plumeMat = new THREE.MeshBasicMaterial({ color: '#FDE047', fog: false });

    this.geometries.push(
      missileBodyGeo,
      missileWarheadGeo,
      missileFinHGeo,
      missileFinVGeo,
      rocketPlumeGeo,
    );
    this.materials.push(missileHullMat, warheadMat, plumeMat);

    this.playerRockets = new ObjectPool<PlayerRocket>({
      capacity: 32,
      reclaimOldestWhenFull: true,
      factory: () => {
        const group = new THREE.Group();
        group.add(
          new THREE.Mesh(missileBodyGeo, missileHullMat),
          new THREE.Mesh(missileWarheadGeo, warheadMat),
          new THREE.Mesh(missileFinHGeo, warheadMat),
          new THREE.Mesh(missileFinVGeo, warheadMat),
          new THREE.Mesh(rocketPlumeGeo, plumeMat),
        );
        group.visible = false;
        this.root.add(group);
        return {
          group,
          x: 0,
          z: 0,
          vx: 0,
          vz: -38,
          damage: PAYLOAD_DIRECT_DAMAGE,
          aoeRadius: PAYLOAD_AOE_RADIUS,
          age: 0,
          trailCooldown: 0,
        };
      },
      onAcquire: (r) => {
        r.age = 0;
        r.trailCooldown = 0;
        r.group.visible = true;
      },
      onRelease: (r) => {
        r.group.visible = false;
        r.group.position.set(0, -200, 0);
      },
    });

    // Pooled Rocket Exhaust Trail Puffs (visual-only, zero gameplay pool drift)
    const puffGeo = new THREE.SphereGeometry(0.26, 6, 5);
    this.geometries.push(puffGeo);

    this.rocketSmokePool = new ObjectPool<RocketSmokePuff>({
      capacity: 96,
      reclaimOldestWhenFull: true,
      factory: () => {
        const mat = new THREE.MeshBasicMaterial({
          color: '#FDBA74',
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          fog: false,
        });
        this.materials.push(mat);
        const mesh = new THREE.Mesh(puffGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        return {
          mesh,
          mat,
          age: 0,
          lifetime: 0.34,
        };
      },
      onAcquire: (p) => {
        p.age = 0;
        p.mesh.visible = true;
      },
      onRelease: (p) => {
        p.mesh.visible = false;
        p.mesh.position.set(0, -200, 0);
      },
    });

    // 3. High-Visibility Two-Layer Enemy Threat Orbs (white hot core + bright crimson shell + contrast ring)
    const enemyCoreGeo = new THREE.SphereGeometry(0.22, 8, 6);
    const enemyShellGeo = new THREE.SphereGeometry(0.42, 10, 8);
    const enemyRingGeo = new THREE.RingGeometry(0.44, 0.56, 16);
    enemyRingGeo.rotateX(-Math.PI / 2);
    this.geometries.push(enemyCoreGeo, enemyShellGeo, enemyRingGeo);

    this.enemyShots = new ObjectPool<EnemyProjectile>({
      capacity: 190,
      reclaimOldestWhenFull: true,
      factory: () => {
        const shellMat = new THREE.MeshBasicMaterial({
          color: '#FF1E56',
          transparent: true,
          opacity: 0.92,
          fog: false,
        });
        const rimMat = new THREE.MeshBasicMaterial({
          color: '#4C0519',
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          fog: false,
        });
        this.materials.push(shellMat, rimMat);

        const group = new THREE.Group();
        const coreMesh = new THREE.Mesh(enemyCoreGeo, boltCoreWhiteMat);
        coreMesh.position.y = 0.06;
        const shellMesh = new THREE.Mesh(enemyShellGeo, shellMat);
        const rimMesh = new THREE.Mesh(enemyRingGeo, rimMat);
        group.add(rimMesh, shellMesh, coreMesh);
        group.visible = false;
        this.root.add(group);

        return {
          group,
          shellMat,
          rimMat,
          x: 0,
          z: 0,
          vx: 0,
          vz: 22,
          radius: 0.38,
          phase: 0,
        };
      },
      onAcquire: (s) => {
        s.phase = 0;
        s.group.visible = true;
      },
      onRelease: (s) => {
        s.group.visible = false;
        s.group.position.set(0, -200, 0);
      },
    });

    // 4. Unmistakable Piercing Laser Lance (REFACTOR):
    // White-hot core + wide magenta-violet plasma sheath + muzzle convergence sphere + racing shock rings
    const beamLength = 56;
    const coreGeo = new THREE.BoxGeometry(0.46, 0.28, beamLength);
    coreGeo.translate(0, 0, -beamLength * 0.5);
    const sheathGeo = new THREE.BoxGeometry(REFACTOR_BEAM_HALF_WIDTH * 1.95, 0.16, beamLength);
    sheathGeo.translate(0, 0, -beamLength * 0.5);
    const outerGlowGeo = new THREE.PlaneGeometry(REFACTOR_BEAM_HALF_WIDTH * 3.1, beamLength);
    outerGlowGeo.rotateX(-Math.PI / 2);
    outerGlowGeo.translate(0, -0.02, -beamLength * 0.5);

    const muzzleOrbGeo = new THREE.SphereGeometry(0.72, 12, 10);
    const pulseRingGeo = new THREE.TorusGeometry(0.92, 0.09, 6, 18);
    this.geometries.push(coreGeo, sheathGeo, outerGlowGeo, muzzleOrbGeo, pulseRingGeo);

    this.laserCoreMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.98,
      fog: false,
    });
    this.laserSheathMat = new THREE.MeshBasicMaterial({
      color: '#D946EF',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.laserGlowMat = new THREE.MeshBasicMaterial({
      color: '#8B5CF6',
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: '#F5D0FE',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.materials.push(this.laserCoreMat, this.laserSheathMat, this.laserGlowMat, pulseRingMat);

    this.laserMuzzleOrb = new THREE.Mesh(muzzleOrbGeo, this.laserCoreMat);
    this.laserGroup.add(
      new THREE.Mesh(outerGlowGeo, this.laserGlowMat),
      new THREE.Mesh(sheathGeo, this.laserSheathMat),
      new THREE.Mesh(coreGeo, this.laserCoreMat),
      this.laserMuzzleOrb,
    );

    for (let i = 0; i < LASER_PULSE_RING_COUNT; i += 1) {
      const ring = new THREE.Mesh(pulseRingGeo, pulseRingMat);
      this.laserGroup.add(ring);
      this.laserPulseRings.push(ring);
    }

    this.laserGroup.visible = false;
    this.root.add(this.laserGroup);

    scene.add(this.root);
  }

  public spawnPlayerBolt(params: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    damage: number;
    overclocked: boolean;
    mode?: PrimaryShotMode;
  }): void {
    const bolt = this.playerBolts.acquire();
    if (!bolt) return;
    const mode = params.mode ?? 'SINGLE';

    bolt.x = params.x;
    bolt.z = params.z;
    bolt.vx = params.vx;
    bolt.vz = params.vz;
    bolt.damage = params.damage;

    if (mode === 'TRIPLE') {
      bolt.lanceMesh.visible = false;
      bolt.fanSpearMesh.visible = true;
      bolt.outerMat.color.setHex(params.overclocked ? 0xfde047 : 0x2dd4bf);
      bolt.radius = 0.44;
    } else {
      bolt.lanceMesh.visible = true;
      bolt.fanSpearMesh.visible = false;
      if (params.overclocked) {
        bolt.outerMat.color.setHex(0xfde047);
      } else if (mode === 'DOUBLE') {
        bolt.outerMat.color.setHex(0x38bdf8);
      } else {
        bolt.outerMat.color.setHex(0x00aeef);
      }
      bolt.radius = 0.36;
    }

    bolt.group.position.set(bolt.x, 0.1, bolt.z);
    bolt.group.rotation.y = Math.atan2(-bolt.vx, -bolt.vz);
    const zScale = params.overclocked ? 1.32 : mode === 'DOUBLE' ? 1.18 : 1;
    bolt.group.scale.set(params.overclocked ? 1.2 : 1, 1, zScale);
  }

  public spawnPayloadPair(originX: number, originZ: number): void {
    const offsets = [-1.05, 1.05];
    for (let i = 0; i < offsets.length; i += 1) {
      const rocket = this.playerRockets.acquire();
      if (!rocket) continue;
      rocket.x = originX + offsets[i]!;
      rocket.z = originZ - 0.5;
      rocket.vx = offsets[i]! * 3.2;
      rocket.vz = -22;
      rocket.damage = PAYLOAD_DIRECT_DAMAGE;
      rocket.aoeRadius = PAYLOAD_AOE_RADIUS;
      rocket.group.position.set(rocket.x, 0.02, rocket.z);
      rocket.group.rotation.set(0, 0, 0);
      rocket.group.scale.setScalar(1.15);
    }
  }

  public spawnEnemyShot(params: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    colorHex?: number;
    radius?: number;
  }): void {
    const shot = this.enemyShots.acquire();
    if (!shot) return;
    shot.x = params.x;
    shot.z = params.z;
    shot.vx = params.vx;
    shot.vz = params.vz;
    shot.radius = params.radius ?? 0.38;
    const hex = params.colorHex ?? 0xff1e56;
    shot.shellMat.color.setHex(hex);
    shot.rimMat.color.setHex(hex === 0x8b5cf6 ? 0x2e1065 : 0x4c0519);
    shot.group.position.set(shot.x, 0.16, shot.z);
    shot.group.scale.setScalar(shot.radius / 0.36);
  }

  public updateRefactorBeamVisual(
    active: boolean,
    originX: number,
    originZ: number,
    dt: number,
  ): void {
    this.laserGroup.visible = active;
    if (!active) return;
    this.laserClock += dt;
    this.laserGroup.position.set(originX, 0.12, originZ - 2.05);

    const pulse = 0.92 + Math.sin(this.laserClock * 46) * 0.2;
    this.laserSheathMat.color.setHex(
      Math.floor(this.laserClock * 20) % 2 === 0 ? 0xe879f9 : 0x38bdf8,
    );
    this.laserMuzzleOrb.scale.setScalar(0.95 + Math.sin(this.laserClock * 38) * 0.22);
    this.laserCoreMat.opacity = 0.92 + pulse * 0.08;

    // Piercing energy rings racing up the laser lance
    const beamSpan = 52;
    for (let i = 0; i < this.laserPulseRings.length; i += 1) {
      const ring = this.laserPulseRings[i]!;
      const t = ((this.laserClock * 1.85 + i / LASER_PULSE_RING_COUNT) % 1);
      ring.position.set(0, 0, -t * beamSpan);
      const s = 0.75 + (1 - t) * 0.45;
      ring.scale.set(s * pulse, s * 0.55, 1);
    }
  }

  public stepProjectiles(dt: number, nearestTargetX: number | null, maxRangeZ = SPAWN_Z - 4): void {
    const bolts = this.playerBolts.active;
    for (let i = bolts.length - 1; i >= 0; i -= 1) {
      const b = bolts[i]!;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (b.z < maxRangeZ || Math.abs(b.x) > CORRIDOR_HALF_WIDTH + 6) {
        this.playerBolts.release(b);
        continue;
      }
      b.group.position.set(b.x, 0.1, b.z);
    }

    const rockets = this.playerRockets.active;
    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const r = rockets[i]!;
      r.age += dt;
      r.vz = Math.max(-52, r.vz - 48 * dt);
      if (nearestTargetX !== null) {
        const steer = THREE.MathUtils.clamp((nearestTargetX - r.x) * 3.8, -15, 15);
        r.vx += (steer - r.vx) * Math.min(1, dt * 6.5);
      } else {
        r.vx *= Math.max(0, 1 - dt * 3);
      }
      r.x += r.vx * dt;
      r.z += r.vz * dt;
      if (r.z < maxRangeZ || Math.abs(r.x) > CORRIDOR_HALF_WIDTH + 5) {
        this.playerRockets.release(r);
        continue;
      }
      r.group.position.set(r.x, 0.04, r.z);
      r.group.rotation.y = Math.atan2(-r.vx, -r.vz);

      // Spawn visible missile smoke/exhaust trail puffs
      r.trailCooldown -= dt;
      if (r.trailCooldown <= 0) {
        r.trailCooldown = 0.028;
        const puff = this.rocketSmokePool.acquire();
        if (puff) {
          puff.lifetime = 0.32;
          puff.mat.color.setHex(0xffedd5);
          puff.mat.opacity = 0.78;
          puff.mesh.position.set(r.x, 0.02, r.z + 0.95);
          puff.mesh.scale.setScalar(0.85);
        }
      }
    }

    const puffs = this.rocketSmokePool.active;
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const p = puffs[i]!;
      p.age += dt;
      if (p.age >= p.lifetime) {
        this.rocketSmokePool.release(p);
        continue;
      }
      const t = p.age / p.lifetime;
      p.mesh.position.z += 8 * dt;
      p.mesh.scale.setScalar(0.85 + t * 1.45);
      p.mat.color.setHex(t < 0.28 ? 0xfdba74 : 0xe2e8f0);
      p.mat.opacity = (1 - t) * 0.68;
    }

    const eShots = this.enemyShots.active;
    for (let i = eShots.length - 1; i >= 0; i -= 1) {
      const s = eShots[i]!;
      s.phase += dt * 16;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      if (s.z > DESPAWN_Z || s.z < SPAWN_Z - 6 || Math.abs(s.x) > CORRIDOR_HALF_WIDTH + 5) {
        this.enemyShots.release(s);
        continue;
      }
      const pulse = (s.radius / 0.36) * (1 + Math.sin(s.phase) * 0.1);
      s.group.position.set(s.x, 0.16, s.z);
      s.group.scale.setScalar(pulse);
    }
  }

  public resetAll(): void {
    this.playerBolts.releaseAll();
    this.playerRockets.releaseAll();
    this.enemyShots.releaseAll();
    this.rocketSmokePool.releaseAll();
    this.laserGroup.visible = false;
  }

  public get activeCount(): number {
    return (
      this.playerBolts.activeCount +
      this.playerRockets.activeCount +
      this.enemyShots.activeCount
    );
  }

  public dispose(): void {
    this.resetAll();
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
