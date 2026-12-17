import * as THREE from 'three';
import type { PowerUpType } from '../../state/ArcadeStore';
import { clamp, CORRIDOR_HALF_WIDTH, DESPAWN_Z } from '../core/MathScratch';
import { DEFAULT_SECTOR_ID, type SectorId } from '../core/SectorConfig';
import { ObjectPool } from '../pools/ObjectPool';

export interface PowerUpCanister {
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  housings: Record<SectorId, THREE.Group>;
  icons: Record<PowerUpType, THREE.Group>;
  type: PowerUpType;
  x: number;
  z: number;
  vz: number;
  spinPhase: number;
}

export const CANISTER_PICKUP_RADIUS = 1.75;
const MAGNET_RADIUS = 4.4;

export const POWERUP_META: Readonly<
  Record<PowerUpType, { label: string; colorHex: number; cssColor: string }>
> = {
  OVERCLOCK: { label: 'RAPID 2X', colorHex: 0xfde047, cssColor: '#FDE047' },
  DOUBLE_SHOT: { label: 'TWIN SHOT', colorHex: 0x00aeef, cssColor: '#00AEEF' },
  MULTI_THREAD: { label: 'TRIPLE SHOT', colorHex: 0x2dd4bf, cssColor: '#2DD4BF' },
  PAYLOAD: { label: 'ROCKETS', colorHex: 0xff8800, cssColor: '#FF8800' },
  REFACTOR: { label: 'LASER BEAM', colorHex: 0xe879f9, cssColor: '#E879F9' },
  FIREWALL: { label: 'SHIELD', colorHex: 0x38bdf8, cssColor: '#38BDF8' },
};

const ALL_POWERUP_TYPES: readonly PowerUpType[] = [
  'OVERCLOCK',
  'DOUBLE_SHOT',
  'MULTI_THREAD',
  'PAYLOAD',
  'REFACTOR',
  'FIREWALL',
];

/**
 * Distinct 3D Weapon & Shield Pickup Icons:
 * - OVERCLOCK: Gold twin forward chevrons (>>)
 * - DOUBLE_SHOT: Parallel twin plasma barrels (||)
 * - MULTI_THREAD: 3 fanned emerald-aqua spears (\ | /)
 * - PAYLOAD: Finned white-and-orange warhead missile
 * - REFACTOR: Tall violet focusing crystal + crossed orbital rings
 * - FIREWALL: Translucent glowing cyan shield dome + inner cross
 */
export class PowerUpCanisters {
  public readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private sectorId: SectorId = DEFAULT_SECTOR_ID;
  public readonly pool: ObjectPool<PowerUpCanister>;

  constructor(scene: THREE.Scene) {
    // Shared ground beacon halo
    const haloGeo = new THREE.RingGeometry(1.05, 1.28, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const orbitalRingGeo = new THREE.TorusGeometry(1.08, 0.1, 6, 24);
    orbitalRingGeo.rotateX(Math.PI / 2);
    const nebulaOuterRingGeo = new THREE.TorusGeometry(1.2, 0.12, 6, 24);
    nebulaOuterRingGeo.rotateX(Math.PI / 2);
    const nebulaInnerRingGeo = new THREE.TorusGeometry(0.9, 0.055, 5, 20);
    nebulaInnerRingGeo.rotateX(Math.PI / 2);

    // 1. OVERCLOCK (Gold >> chevrons)
    const chevronArmGeo = new THREE.BoxGeometry(0.18, 0.16, 0.72);
    const goldMat = new THREE.MeshBasicMaterial({ color: '#FDE047', fog: false });

    // 2. DOUBLE_SHOT (Parallel || barrels)
    const barrelGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.25, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const twinMat = new THREE.MeshBasicMaterial({ color: '#00AEEF', fog: false });
    const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', fog: false });

    // 3. MULTI_THREAD (3 fanned spears \ | /)
    const spearGeo = new THREE.ConeGeometry(0.18, 1.22, 4);
    spearGeo.rotateX(-Math.PI / 2);
    const tripleMat = new THREE.MeshBasicMaterial({ color: '#2DD4BF', fog: false });

    // 4. PAYLOAD (Miniature finned white/orange missile)
    const missileBodyGeo = new THREE.CylinderGeometry(0.22, 0.24, 1.05, 8);
    missileBodyGeo.rotateX(Math.PI / 2);
    const missileNoseGeo = new THREE.ConeGeometry(0.24, 0.55, 8);
    missileNoseGeo.rotateX(-Math.PI / 2);
    missileNoseGeo.translate(0, 0, -0.78);
    const missileFinGeo = new THREE.BoxGeometry(0.95, 0.08, 0.36);
    missileFinGeo.translate(0, 0, 0.34);
    const missileFinVGeo = new THREE.BoxGeometry(0.08, 0.95, 0.36);
    missileFinVGeo.translate(0, 0, 0.34);
    const orangeMat = new THREE.MeshBasicMaterial({ color: '#FF8800', fog: false });

    // 5. REFACTOR (Tall violet laser prism + orbital ring)
    const laserCrystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    laserCrystalGeo.scale(0.75, 1.85, 0.75);
    const orbitRingGeo = new THREE.TorusGeometry(0.78, 0.06, 6, 18);
    const laserMat = new THREE.MeshBasicMaterial({ color: '#E879F9', fog: false });
    const violetMat = new THREE.MeshBasicMaterial({ color: '#A855F7', fog: false });

    // 6. FIREWALL (Translucent glowing shield sphere + bold inner cross)
    const shieldSphereGeo = new THREE.IcosahedronGeometry(0.78, 1);
    const shieldCrossH = new THREE.BoxGeometry(0.86, 0.2, 0.2);
    const shieldCrossV = new THREE.BoxGeometry(0.2, 0.86, 0.2);
    const shieldBubbleMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const shieldRimMat = new THREE.MeshBasicMaterial({ color: '#BAE6FD', fog: false });

    this.geometries.push(
      haloGeo,
      orbitalRingGeo,
      nebulaOuterRingGeo,
      nebulaInnerRingGeo,
      chevronArmGeo,
      barrelGeo,
      spearGeo,
      missileBodyGeo,
      missileNoseGeo,
      missileFinGeo,
      missileFinVGeo,
      laserCrystalGeo,
      orbitRingGeo,
      shieldSphereGeo,
      shieldCrossH,
      shieldCrossV,
    );
    this.materials.push(
      goldMat,
      twinMat,
      whiteMat,
      tripleMat,
      orangeMat,
      laserMat,
      violetMat,
      shieldBubbleMat,
      shieldRimMat,
    );

    const buildChevron = (zOffset: number): THREE.Group => {
      const g = new THREE.Group();
      const left = new THREE.Mesh(chevronArmGeo, goldMat);
      left.position.set(-0.22, 0, zOffset);
      left.rotation.y = -0.58;
      const right = new THREE.Mesh(chevronArmGeo, goldMat);
      right.position.set(0.22, 0, zOffset);
      right.rotation.y = 0.58;
      g.add(left, right);
      return g;
    };

    this.pool = new ObjectPool<PowerUpCanister>({
      capacity: 18,
      reclaimOldestWhenFull: true,
      factory: () => {
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#38BDF8',
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        });
        this.materials.push(ringMat);

        const group = new THREE.Group();
        const stratosphereHousing = new THREE.Group();
        const haloMesh = new THREE.Mesh(haloGeo, ringMat);
        haloMesh.position.y = -0.18;
        stratosphereHousing.add(haloMesh);

        const orbitalHousing = new THREE.Group();
        const orbitalRing = new THREE.Mesh(orbitalRingGeo, ringMat);
        orbitalRing.position.y = -0.18;
        orbitalHousing.add(orbitalRing);

        const nebulaHousing = new THREE.Group();
        const nebulaOuterRing = new THREE.Mesh(nebulaOuterRingGeo, ringMat);
        const nebulaInnerRing = new THREE.Mesh(nebulaInnerRingGeo, ringMat);
        nebulaOuterRing.position.y = -0.18;
        nebulaInnerRing.position.y = -0.17;
        nebulaInnerRing.rotation.y = Math.PI / 4;
        nebulaHousing.add(nebulaOuterRing, nebulaInnerRing);
        const housings: Record<SectorId, THREE.Group> = {
          STRATOSPHERE: stratosphereHousing,
          ORBITAL: orbitalHousing,
          NEBULA: nebulaHousing,
        };
        group.add(stratosphereHousing, orbitalHousing, nebulaHousing);

        const overclockIcon = new THREE.Group();
        overclockIcon.add(buildChevron(-0.26), buildChevron(0.28));

        const doubleIcon = new THREE.Group();
        const bL = new THREE.Mesh(barrelGeo, twinMat);
        bL.position.x = -0.34;
        const bR = new THREE.Mesh(barrelGeo, twinMat);
        bR.position.x = 0.34;
        const bridge = new THREE.Mesh(shieldCrossH, whiteMat);
        bridge.scale.set(0.75, 0.5, 0.5);
        doubleIcon.add(bL, bR, bridge);

        const tripleIcon = new THREE.Group();
        const sCenter = new THREE.Mesh(spearGeo, whiteMat);
        sCenter.position.z = -0.15;
        const sLeft = new THREE.Mesh(spearGeo, tripleMat);
        sLeft.position.set(-0.48, 0, 0.08);
        sLeft.rotation.y = 0.44;
        const sRight = new THREE.Mesh(spearGeo, tripleMat);
        sRight.position.set(0.48, 0, 0.08);
        sRight.rotation.y = -0.44;
        tripleIcon.add(sCenter, sLeft, sRight);

        const rocketIcon = new THREE.Group();
        rocketIcon.add(
          new THREE.Mesh(missileBodyGeo, whiteMat),
          new THREE.Mesh(missileNoseGeo, orangeMat),
          new THREE.Mesh(missileFinGeo, orangeMat),
          new THREE.Mesh(missileFinVGeo, orangeMat),
        );
        rocketIcon.rotation.x = 0.35;

        const laserIcon = new THREE.Group();
        const ringA = new THREE.Mesh(orbitRingGeo, violetMat);
        ringA.rotation.x = Math.PI / 3;
        const ringB = new THREE.Mesh(orbitRingGeo, whiteMat);
        ringB.rotation.y = Math.PI / 3;
        laserIcon.add(new THREE.Mesh(laserCrystalGeo, laserMat), ringA, ringB);

        const shieldIcon = new THREE.Group();
        shieldIcon.add(
          new THREE.Mesh(shieldSphereGeo, shieldBubbleMat),
          new THREE.Mesh(shieldCrossH, shieldRimMat),
          new THREE.Mesh(shieldCrossV, shieldRimMat),
        );

        const icons: Record<PowerUpType, THREE.Group> = {
          OVERCLOCK: overclockIcon,
          DOUBLE_SHOT: doubleIcon,
          MULTI_THREAD: tripleIcon,
          PAYLOAD: rocketIcon,
          REFACTOR: laserIcon,
          FIREWALL: shieldIcon,
        };

        for (const t of ALL_POWERUP_TYPES) {
          icons[t].visible = false;
          group.add(icons[t]);
        }

        group.visible = false;
        group.scale.setScalar(1.18);
        this.root.add(group);

        return {
          group,
          ringMat,
          housings,
          icons,
          type: 'OVERCLOCK',
          x: 0,
          z: 0,
          vz: 10.5,
          spinPhase: 0,
        };
      },
      onAcquire: (c) => {
        c.group.visible = true;
      },
      onRelease: (c) => {
        c.group.visible = false;
        c.group.position.set(0, -200, 0);
      },
    });

    scene.add(this.root);
  }

  public spawn(type: PowerUpType, x: number, z: number): PowerUpCanister | null {
    const c = this.pool.acquire();
    if (!c) return null;
    const meta = POWERUP_META[type];
    c.type = type;
    c.x = clamp(x, -CORRIDOR_HALF_WIDTH + 1.2, CORRIDOR_HALF_WIDTH - 1.2);
    c.z = z;
    c.vz = 10.8;
    c.spinPhase = 0;
    c.ringMat.color.setHex(meta.colorHex);
    this.applyHousing(c);
    for (const t of ALL_POWERUP_TYPES) {
      c.icons[t].visible = t === type;
    }
    c.group.position.set(c.x, 0.38, c.z);
    return c;
  }

  public setSector(sectorId: SectorId): void {
    this.sectorId = sectorId;
    const active = this.pool.active;
    for (let i = 0; i < active.length; i += 1) {
      this.applyHousing(active[i]!);
    }
  }

  private applyHousing(canister: PowerUpCanister): void {
    for (const id of ['STRATOSPHERE', 'ORBITAL', 'NEBULA'] as const) {
      canister.housings[id].visible = id === this.sectorId;
    }
  }

  public step(
    dt: number,
    pilotX: number,
    pilotZ: number,
    onCollect: (canister: PowerUpCanister) => void,
  ): void {
    const active = this.pool.active;
    const pickupSq = CANISTER_PICKUP_RADIUS * CANISTER_PICKUP_RADIUS;
    const magnetSq = MAGNET_RADIUS * MAGNET_RADIUS;

    for (let i = active.length - 1; i >= 0; i -= 1) {
      const c = active[i]!;
      c.spinPhase += dt;
      c.z += c.vz * dt;

      const dx = pilotX - c.x;
      const dz = pilotZ - c.z;
      const distSq = dx * dx + dz * dz;

      if (distSq <= pickupSq) {
        onCollect(c);
        this.pool.release(c);
        continue;
      }

      if (distSq < magnetSq && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const pull = (1 - dist / MAGNET_RADIUS) * 22 * dt;
        c.x += (dx / dist) * pull;
        c.z += (dz / dist) * pull * 0.65;
      }

      if (c.z > DESPAWN_Z) {
        this.pool.release(c);
        continue;
      }

      c.group.position.set(c.x, 0.38 + Math.sin(c.spinPhase * 5) * 0.14, c.z);
      c.icons[c.type].rotation.y = c.spinPhase * 2.4;
      const pulse = 1.14 + Math.sin(c.spinPhase * 7) * 0.08;
      c.group.scale.setScalar(pulse);
    }
  }

  public resetAll(): void {
    this.pool.releaseAll();
  }

  public get activeCount(): number {
    return this.pool.activeCount;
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
