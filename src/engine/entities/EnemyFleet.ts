import * as THREE from 'three';
import type { PowerUpType } from '../../state/ArcadeStore';
import { clamp, CORRIDOR_HALF_WIDTH, DESPAWN_Z } from '../core/MathScratch';
import {
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  type SectorConfig,
} from '../core/SectorConfig';
import type { EnemyArchetype } from '../director/ScoreSystem';
import { ObjectPool } from '../pools/ObjectPool';
import type { ProjectileField } from './ProjectileField';

export interface EnemyUnit {
  group: THREE.Group;
  hullMat: THREE.MeshStandardMaterial;
  droneMesh: THREE.Group;
  interceptorMesh: THREE.Group;
  carrierMesh: THREE.Group;
  orbitalVariantMesh: THREE.Group;
  nebulaVariantMesh: THREE.Group;
  archetype: EnemyArchetype;
  squadronSlot: number; // -1 if standalone
  dropPowerUp: PowerUpType | null;
  x: number;
  z: number;
  anchorX: number;
  vz: number;
  swayAmp: number;
  swayFreq: number;
  phaseOffset: number;
  age: number;
  hp: number;
  maxHp: number;
  hitRadius: number;
  fireCooldown: number;
  hitFlashTimer: number;
}

interface SquadronSlot {
  id: number;
  totalCount: number;
  killedCount: number;
  escapedCount: number;
}

const SQUADRON_RING_CAPACITY = 24;

function mirrorGeometryX(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const mirrored = source.clone();
  mirrored.scale(-1, 1, 1);
  const idx = mirrored.getIndex();
  if (idx) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1]!;
      arr[i + 1] = arr[i + 2]!;
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  } else {
    const pos = mirrored.getAttribute('position');
    if (pos) {
      for (let i = 0; i < pos.count; i += 3) {
        const x1 = pos.getX(i + 1);
        const y1 = pos.getY(i + 1);
        const z1 = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, x1, y1, z1);
      }
      pos.needsUpdate = true;
    }
  }
  mirrored.computeVertexNormals();
  return mirrored;
}

export class EnemyFleet {
  public readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  public readonly pool: ObjectPool<EnemyUnit>;
  private readonly squadrons: SquadronSlot[] = Array.from({ length: SQUADRON_RING_CAPACITY }, () => ({
    id: 0,
    totalCount: 0,
    killedCount: 0,
    escapedCount: 0,
  }));
  private nextSquadronCursor = 0;
  private nextSquadronId = 1;

  private readonly allUnits: EnemyUnit[] = [];
  private sector: SectorConfig = getSectorConfig(DEFAULT_SECTOR_ID);

  private readonly darkHullMat: THREE.MeshStandardMaterial;
  private readonly coralMat: THREE.MeshStandardMaterial;
  private readonly magentaMat: THREE.MeshStandardMaterial;
  private readonly violetMat: THREE.MeshStandardMaterial;
  private readonly amberMat: THREE.MeshStandardMaterial;
  private readonly flashMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    const steelHullMat = new THREE.MeshStandardMaterial({
      color: '#F1F5F9',
      emissive: '#1E293B',
      emissiveIntensity: 0.34,
      flatShading: true,
      roughness: 0.28,
      metalness: 0.35,
      fog: false,
    });
    this.darkHullMat = new THREE.MeshStandardMaterial({
      color: '#0F172A',
      emissive: '#091122',
      emissiveIntensity: 0.35,
      flatShading: true,
      roughness: 0.36,
      metalness: 0.52,
      fog: false,
    });
    this.coralMat = new THREE.MeshStandardMaterial({
      color: '#FF318C',
      emissive: '#FF318C',
      emissiveIntensity: 0.98,
      flatShading: true,
      fog: false,
    });
    this.magentaMat = new THREE.MeshStandardMaterial({
      color: '#EC1C65',
      emissive: '#EC1C65',
      emissiveIntensity: 0.98,
      flatShading: true,
      fog: false,
    });
    this.violetMat = new THREE.MeshStandardMaterial({
      color: '#8B5CF6',
      emissive: '#8B5CF6',
      emissiveIntensity: 0.95,
      flatShading: true,
      fog: false,
    });
    this.amberMat = new THREE.MeshStandardMaterial({
      color: '#FF8800',
      emissive: '#FF8800',
      emissiveIntensity: 0.98,
      flatShading: true,
      fog: false,
    });
    this.flashMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', fog: false });

    this.materials.push(
      steelHullMat,
      this.darkHullMat,
      this.coralMat,
      this.magentaMat,
      this.violetMat,
      this.amberMat,
      this.flashMat,
    );

    // 1. Scout Fighter (BUG_DRONE) — crisp swept-wing arcade fighter facing +Z
    const scoutFuselageGeo = new THREE.ConeGeometry(0.34, 2.1, 4);
    scoutFuselageGeo.rotateX(Math.PI / 2);
    scoutFuselageGeo.rotateZ(Math.PI / 4);
    scoutFuselageGeo.translate(0, 0.06, 0.15);

    const scoutCanopyGeo = new THREE.ConeGeometry(0.2, 0.95, 4);
    scoutCanopyGeo.rotateX(Math.PI / 2);
    scoutCanopyGeo.scale(0.9, 0.65, 1);
    scoutCanopyGeo.translate(0, 0.2, 0.25);

    const scoutWingShape = new THREE.Shape();
    scoutWingShape.moveTo(0.24, 0.55);
    scoutWingShape.lineTo(1.38, -0.35);
    scoutWingShape.lineTo(1.38, -0.78);
    scoutWingShape.lineTo(0.26, -0.58);
    scoutWingShape.closePath();

    const scoutWingR = new THREE.ExtrudeGeometry(scoutWingShape, { depth: 0.09, bevelEnabled: false });
    scoutWingR.rotateX(Math.PI / 2);
    scoutWingR.translate(0, 0.04, 0);
    const scoutWingL = mirrorGeometryX(scoutWingR);

    const scoutTrimGeo = new THREE.BoxGeometry(0.14, 0.14, 0.92);
    const scoutThrusterGeo = new THREE.ConeGeometry(0.18, 0.55, 6);
    scoutThrusterGeo.rotateX(-Math.PI / 2);
    scoutThrusterGeo.translate(0, 0.05, -1.05);

    // 2. Strike Interceptor (GLITCH_INTERCEPTOR) — aggressive forward-swept twin-boom fighter facing +Z
    const strikeNoseGeo = new THREE.ConeGeometry(0.4, 2.65, 4);
    strikeNoseGeo.rotateX(Math.PI / 2);
    strikeNoseGeo.rotateZ(Math.PI / 4);
    strikeNoseGeo.translate(0, 0.08, 0.22);

    const strikeWingShape = new THREE.Shape();
    strikeWingShape.moveTo(0.28, 0.25);
    strikeWingShape.lineTo(1.68, 0.72);
    strikeWingShape.lineTo(1.52, -0.55);
    strikeWingShape.lineTo(0.3, -0.68);
    strikeWingShape.closePath();

    const strikeWingR = new THREE.ExtrudeGeometry(strikeWingShape, { depth: 0.1, bevelEnabled: false });
    strikeWingR.rotateX(Math.PI / 2);
    strikeWingR.translate(0, 0.05, 0);
    const strikeWingL = mirrorGeometryX(strikeWingR);

    const strikeBoomGeo = new THREE.BoxGeometry(0.16, 0.2, 1.65);

    // 3. Heavy Gunship (COMPILER_CARRIER) — armored twin-pronged cruiser facing +Z
    const carrierDeckGeo = new THREE.BoxGeometry(1.75, 0.48, 2.35);
    const carrierWingShape = new THREE.Shape();
    carrierWingShape.moveTo(0.75, 0.85);
    carrierWingShape.lineTo(2.18, -0.15);
    carrierWingShape.lineTo(2.05, -0.95);
    carrierWingShape.lineTo(0.75, -0.88);
    carrierWingShape.closePath();

    const carrierWingR = new THREE.ExtrudeGeometry(carrierWingShape, { depth: 0.18, bevelEnabled: false });
    carrierWingR.rotateX(Math.PI / 2);
    carrierWingR.translate(0, 0.1, 0);
    const carrierWingL = mirrorGeometryX(carrierWingR);

    const carrierProngGeo = new THREE.ConeGeometry(0.28, 1.35, 4);
    carrierProngGeo.rotateX(Math.PI / 2);
    const carrierCoreGeo = new THREE.OctahedronGeometry(0.46, 0);
    const carrierStripeGeo = new THREE.BoxGeometry(3.85, 0.12, 0.36);

    this.geometries.push(
      scoutFuselageGeo,
      scoutCanopyGeo,
      scoutWingR,
      scoutWingL,
      scoutTrimGeo,
      scoutThrusterGeo,
      strikeNoseGeo,
      strikeWingR,
      strikeWingL,
      strikeBoomGeo,
      carrierDeckGeo,
      carrierWingR,
      carrierWingL,
      carrierProngGeo,
      carrierCoreGeo,
      carrierStripeGeo,
    );

    const orbitalBodyGeo = new THREE.OctahedronGeometry(0.78, 0);
    orbitalBodyGeo.scale(0.62, 0.42, 1.55);
    const orbitalWingShape = new THREE.Shape();
    orbitalWingShape.moveTo(0.12, -0.75);
    orbitalWingShape.lineTo(1.38, -0.12);
    orbitalWingShape.lineTo(1.12, 0.78);
    orbitalWingShape.lineTo(0.18, 0.52);
    orbitalWingShape.closePath();
    const orbitalWingGeo = new THREE.ExtrudeGeometry(orbitalWingShape, { depth: 0.1, bevelEnabled: false });
    orbitalWingGeo.rotateX(Math.PI / 2);
    const orbitalWingMirror = mirrorGeometryX(orbitalWingGeo);
    const orbitalNacelleGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.12, 6);
    orbitalNacelleGeo.rotateX(Math.PI / 2);
    const nebulaBodyGeo = new THREE.BoxGeometry(1.45, 0.5, 1.65);
    const nebulaWingShape = new THREE.Shape();
    nebulaWingShape.moveTo(0.18, -0.6);
    nebulaWingShape.lineTo(2.0, -0.3);
    nebulaWingShape.lineTo(1.85, 0.72);
    nebulaWingShape.lineTo(0.2, 0.65);
    nebulaWingShape.closePath();
    const nebulaWingGeo = new THREE.ExtrudeGeometry(nebulaWingShape, { depth: 0.18, bevelEnabled: false });
    nebulaWingGeo.rotateX(Math.PI / 2);
    const nebulaWingMirror = mirrorGeometryX(nebulaWingGeo);
    const nebulaCannonGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.05, 6);
    nebulaCannonGeo.rotateX(Math.PI / 2);
    this.geometries.push(
      orbitalBodyGeo,
      orbitalWingGeo,
      orbitalWingMirror,
      orbitalNacelleGeo,
      nebulaBodyGeo,
      nebulaWingGeo,
      nebulaWingMirror,
      nebulaCannonGeo,
    );

    this.pool = new ObjectPool<EnemyUnit>({
      capacity: 64,
      reclaimOldestWhenFull: false,
      factory: () => {
        const group = new THREE.Group();
        const unitHullMat = steelHullMat.clone();
        this.materials.push(unitHullMat);

        const droneMesh = new THREE.Group();
        const tipL = new THREE.Mesh(scoutTrimGeo, this.coralMat);
        tipL.position.set(-1.38, 0.06, -0.5);
        const tipR = new THREE.Mesh(scoutTrimGeo, this.coralMat);
        tipR.position.set(1.38, 0.06, -0.5);
        droneMesh.add(
          new THREE.Mesh(scoutFuselageGeo, unitHullMat),
          new THREE.Mesh(scoutCanopyGeo, this.coralMat),
          new THREE.Mesh(scoutWingR, unitHullMat),
          new THREE.Mesh(scoutWingL, unitHullMat),
          tipL,
          tipR,
          new THREE.Mesh(scoutThrusterGeo, this.amberMat),
        );

        const interceptorMesh = new THREE.Group();
        const boomL = new THREE.Mesh(strikeBoomGeo, this.magentaMat);
        boomL.position.set(-1.32, 0.08, 0.22);
        const boomR = new THREE.Mesh(strikeBoomGeo, this.magentaMat);
        boomR.position.set(1.32, 0.08, 0.22);
        const visor = new THREE.Mesh(scoutCanopyGeo, this.magentaMat);
        visor.position.set(0, 0.08, 0.28);
        interceptorMesh.add(
          new THREE.Mesh(strikeNoseGeo, unitHullMat),
          new THREE.Mesh(strikeWingR, this.darkHullMat),
          new THREE.Mesh(strikeWingL, this.darkHullMat),
          boomL,
          boomR,
          visor,
        );

        const carrierMesh = new THREE.Group();
        const deck = new THREE.Mesh(carrierDeckGeo, this.darkHullMat);
        deck.position.set(0, 0.14, 0);
        const prongL = new THREE.Mesh(carrierProngGeo, unitHullMat);
        prongL.position.set(-0.68, 0.12, 1.45);
        const prongR = new THREE.Mesh(carrierProngGeo, unitHullMat);
        prongR.position.set(0.68, 0.12, 1.45);
        const stripe = new THREE.Mesh(carrierStripeGeo, this.violetMat);
        stripe.position.set(0, 0.18, -0.25);
        const cCore = new THREE.Mesh(carrierCoreGeo, this.amberMat);
        cCore.position.set(0, 0.48, 0.15);
        carrierMesh.add(
          deck,
          new THREE.Mesh(carrierWingR, unitHullMat),
          new THREE.Mesh(carrierWingL, unitHullMat),
          prongL,
          prongR,
          stripe,
          cCore,
        );

        const orbitalVariantMesh = new THREE.Group();
        const orbitalBody = new THREE.Mesh(orbitalBodyGeo, unitHullMat);
        const orbitalWingR = new THREE.Mesh(orbitalWingGeo, unitHullMat);
        const orbitalWingL = new THREE.Mesh(orbitalWingMirror, unitHullMat);
        const orbitalBoomL = new THREE.Mesh(orbitalNacelleGeo, this.coralMat);
        const orbitalBoomR = new THREE.Mesh(orbitalNacelleGeo, this.coralMat);
        orbitalBoomL.position.set(-0.88, 0.04, -0.12);
        orbitalBoomR.position.set(0.88, 0.04, -0.12);
        orbitalVariantMesh.add(orbitalBody, orbitalWingR, orbitalWingL, orbitalBoomL, orbitalBoomR);

        const nebulaVariantMesh = new THREE.Group();
        const nebulaBody = new THREE.Mesh(nebulaBodyGeo, this.darkHullMat);
        const nebulaWingR = new THREE.Mesh(nebulaWingGeo, unitHullMat);
        const nebulaWingL = new THREE.Mesh(nebulaWingMirror, unitHullMat);
        const nebulaCannonL = new THREE.Mesh(nebulaCannonGeo, this.amberMat);
        const nebulaCannonR = new THREE.Mesh(nebulaCannonGeo, this.amberMat);
        nebulaCannonL.position.set(-1.35, 0.12, -0.15);
        nebulaCannonR.position.set(1.35, 0.12, -0.15);
        nebulaVariantMesh.add(nebulaBody, nebulaWingR, nebulaWingL, nebulaCannonL, nebulaCannonR);

        group.add(
          droneMesh,
          interceptorMesh,
          carrierMesh,
          orbitalVariantMesh,
          nebulaVariantMesh,
        );
        group.visible = false;
        this.root.add(group);

        const unit: EnemyUnit = {
          group,
          hullMat: unitHullMat,
          droneMesh,
          interceptorMesh,
          carrierMesh,
          orbitalVariantMesh,
          nebulaVariantMesh,
          archetype: 'BUG_DRONE',
          squadronSlot: -1,
          dropPowerUp: null,
          x: 0,
          z: -40,
          anchorX: 0,
          vz: 12,
          swayAmp: 0,
          swayFreq: 2,
          phaseOffset: 0,
          age: 0,
          hp: 22,
          maxHp: 22,
          hitRadius: 0.95,
          fireCooldown: 1.5,
          hitFlashTimer: 0,
        };
        this.allUnits.push(unit);
        return unit;
      },
      onAcquire: (e) => {
        e.group.visible = true;
        e.age = 0;
        e.hitFlashTimer = 0;
        e.hullMat.color.set(this.sector.enemies.hullHex);
        e.hullMat.emissive.setHex(this.sector.enemies.hullEmissiveHex);
        e.hullMat.emissiveIntensity = 0.28;
        this.setUnitGeometry(e);
      },
      onRelease: (e) => {
        e.group.visible = false;
        e.group.position.set(0, -200, 0);
      },
    });

    scene.add(this.root);
  }

  public setSector(sector: SectorConfig): void {
    this.sector = sector;
    const p = sector.enemies;
    this.darkHullMat.color.set(p.darkHullHex);
    this.coralMat.color.set(p.primaryAccentHex);
    this.coralMat.emissive.set(p.primaryAccentHex);
    this.magentaMat.color.set(p.secondaryAccentHex);
    this.magentaMat.emissive.set(p.secondaryAccentHex);
    this.violetMat.color.set(p.carrierAccentHex);
    this.violetMat.emissive.set(p.carrierAccentHex);
    this.amberMat.color.set(p.thrusterHex);
    this.amberMat.emissive.set(p.thrusterHex);

    for (let i = 0; i < this.allUnits.length; i += 1) {
      const u = this.allUnits[i]!;
      this.setUnitGeometry(u);
      u.hullMat.color.set(p.hullHex);
      if (u.hitFlashTimer <= 0) {
        u.hullMat.emissive.setHex(p.hullEmissiveHex);
      }
    }
  }

  private setUnitGeometry(unit: EnemyUnit): void {
    const isDrone = unit.archetype === 'BUG_DRONE';
    const isInterceptor = unit.archetype === 'GLITCH_INTERCEPTOR';
    unit.droneMesh.visible = isDrone;
    unit.interceptorMesh.visible = isInterceptor;
    unit.carrierMesh.visible = !isDrone && !isInterceptor;
    unit.orbitalVariantMesh.visible = this.sector.id === 'ORBITAL';
    unit.nebulaVariantMesh.visible = this.sector.id === 'NEBULA';
    const scale = isDrone ? 0.78 : isInterceptor ? 1 : 1.38;
    unit.orbitalVariantMesh.scale.setScalar(scale);
    unit.nebulaVariantMesh.scale.setScalar(scale);
  }

  public beginSquadron(memberCount: number): number {
    if (memberCount < 3) return -1;
    const idx = this.nextSquadronCursor;
    this.nextSquadronCursor = (this.nextSquadronCursor + 1) % SQUADRON_RING_CAPACITY;
    const slot = this.squadrons[idx]!;
    slot.id = this.nextSquadronId++;
    slot.totalCount = memberCount;
    slot.killedCount = 0;
    slot.escapedCount = 0;
    return idx;
  }

  public spawnEnemy(params: {
    archetype: EnemyArchetype;
    x: number;
    z: number;
    vz?: number;
    swayAmp?: number;
    swayFreq?: number;
    phaseOffset?: number;
    squadronSlot?: number;
    dropPowerUp?: PowerUpType | null;
    initialFireDelay?: number;
  }): EnemyUnit | null {
    const e = this.pool.acquire();
    if (!e) return null;

    const p = this.sector.enemies;
    e.archetype = params.archetype;
    e.squadronSlot = params.squadronSlot ?? -1;
    e.dropPowerUp = params.dropPowerUp ?? null;
    e.anchorX = clamp(params.x, -CORRIDOR_HALF_WIDTH + 1.2, CORRIDOR_HALF_WIDTH - 1.2);
    e.x = e.anchorX;
    e.z = params.z;
    e.swayAmp = (params.swayAmp ?? 0) * p.swayAmpMul;
    e.swayFreq = (params.swayFreq ?? 2.2) * p.swayFreqMul;
    e.phaseOffset = params.phaseOffset ?? 0;

    if (params.archetype === 'BUG_DRONE') {
      e.maxHp = 22;
      e.hitRadius = 0.95;
      e.vz = (params.vz ?? 12.2) * p.speedMul;
      e.fireCooldown = params.initialFireDelay ?? 1.25;
    } else if (params.archetype === 'GLITCH_INTERCEPTOR') {
      e.maxHp = 48;
      e.hitRadius = 1.18;
      e.vz = (params.vz ?? 15.8) * p.speedMul;
      e.fireCooldown = params.initialFireDelay ?? 0.95;
    } else {
      e.maxHp = 115;
      e.hitRadius = 1.68;
      e.vz = (params.vz ?? 8.8) * p.speedMul;
      e.fireCooldown = params.initialFireDelay ?? 1.05;
    }

    this.setUnitGeometry(e);

    e.hp = e.maxHp;
    e.group.position.set(e.x, 0.12, e.z);
    e.group.scale.setScalar(1.28);
    return e;
  }

  /**
   * Applies damage to an active enemy. Returns `{ killed, squadronWiped }` if destroyed.
   */
  public damageEnemy(
    enemy: EnemyUnit,
    damage: number,
  ): { killed: boolean; squadronWiped: boolean } {
    enemy.hp -= damage;
    enemy.hitFlashTimer = 0.06;

    if (enemy.hp > 0) {
      return { killed: false, squadronWiped: false };
    }

    let squadronWiped = false;
    if (enemy.squadronSlot >= 0 && enemy.squadronSlot < SQUADRON_RING_CAPACITY) {
      const sq = this.squadrons[enemy.squadronSlot]!;
      sq.killedCount += 1;
      if (sq.escapedCount === 0 && sq.killedCount === sq.totalCount && sq.totalCount >= 3) {
        squadronWiped = true;
      }
    }

    this.pool.release(enemy);
    return { killed: true, squadronWiped };
  }

  public step(
    dt: number,
    pilotX: number,
    pilotZ: number,
    projectiles: ProjectileField,
    retreatAll = false,
  ): void {
    const list = this.pool.active;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const e = list[i]!;
      e.age += dt;
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      }

      if (retreatAll) {
        e.z -= 28 * dt;
        if (e.z < -52) {
          this.pool.release(e);
          continue;
        }
      } else {
        e.z += e.vz * dt;
        const prevX = e.x;
        if (e.swayAmp > 0) {
          const orbitalDash = this.sector.id === 'ORBITAL'
            ? Math.sign(Math.sin(e.age * 4.8 + e.phaseOffset)) *
              Math.max(0, (Math.abs(Math.sin(e.age * 4.8 + e.phaseOffset)) - 0.56) * 2.0)
            : 0;
          e.x = clamp(
            e.anchorX + Math.sin(e.age * e.swayFreq + e.phaseOffset) * e.swayAmp + orbitalDash,
            -CORRIDOR_HALF_WIDTH + 1.0,
            CORRIDOR_HALF_WIDTH - 1.0,
          );
        }

        if (e.z > DESPAWN_Z) {
          if (e.squadronSlot >= 0 && e.squadronSlot < SQUADRON_RING_CAPACITY) {
            this.squadrons[e.squadronSlot]!.escapedCount += 1;
          }
          this.pool.release(e);
          continue;
        }

        // Visual roll when weaving
        const vx = dt > 0 ? (e.x - prevX) / dt : 0;
        e.group.rotation.z = clamp(-vx * 0.045, -0.5, 0.5);

        // Enemy weapon fire only once visibly established in the flight corridor
        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && e.z > -29 && e.z < pilotZ - 7.5) {
          this.fireEnemyOrdnance(e, pilotX, pilotZ, projectiles);
        }
      }

      const flashing = e.hitFlashTimer > 0;
      e.hullMat.emissive.setHex(flashing ? 0xffffff : this.sector.enemies.hullEmissiveHex);
      e.hullMat.emissiveIntensity = flashing ? 2.4 : 0.34;
      const flashScale = flashing ? 1.42 : 1.28;
      e.group.scale.setScalar(flashScale);
      e.group.position.set(e.x, 0.12, e.z);
    }
  }

  private fireEnemyOrdnance(
    e: EnemyUnit,
    pilotX: number,
    pilotZ: number,
    projectiles: ProjectileField,
  ): void {
    const p = this.sector.enemies;
    if (e.archetype === 'BUG_DRONE') {
      e.fireCooldown = p.dartingInterceptorBias ? 1.72 : 1.95;
      const shotSpeed = p.dartingInterceptorBias ? 23.8 : 21.5;
      if (p.heavySpreadDronePair) {
        // Nebula heavy/wide 2-orb spread pattern
        for (const side of [-1, 1] as const) {
          projectiles.spawnEnemyShot({
            x: e.x + side * 0.45,
            z: e.z + 0.9,
            vx: clamp((pilotX - e.x) * 0.22 + side * 3.1, -6.5, 6.5),
            vz: 19.8,
            colorHex: p.droneShotHex,
            radius: 0.36,
          });
        }
      } else {
        projectiles.spawnEnemyShot({
          x: e.x,
          z: e.z + 0.9,
          vx: clamp((pilotX - e.x) * 0.28, -4.5, 4.5),
          vz: shotSpeed,
          colorHex: p.droneShotHex,
          radius: 0.34,
        });
      }
    } else if (e.archetype === 'GLITCH_INTERCEPTOR') {
      e.fireCooldown = p.dartingInterceptorBias ? 1.28 : 1.45;
      const dx = pilotX - e.x;
      const dz = Math.max(6, pilotZ - e.z);
      const len = Math.hypot(dx, dz);
      const speed = p.dartingInterceptorBias ? 29.0 : p.heavySpreadDronePair ? 24.5 : 26.5;
      const vx = (dx / len) * speed;
      const vz = (dz / len) * speed;
      const off = p.interceptorTwinOffset;
      projectiles.spawnEnemyShot({
        x: e.x - off,
        z: e.z + 0.8,
        vx: vx - (p.heavySpreadDronePair ? 1.8 : 0),
        vz,
        colorHex: p.interceptorShotHex,
        radius: 0.36,
      });
      projectiles.spawnEnemyShot({
        x: e.x + off,
        z: e.z + 0.8,
        vx: vx + (p.heavySpreadDronePair ? 1.8 : 0),
        vz,
        colorHex: p.interceptorShotHex,
        radius: 0.36,
      });
    } else {
      // Compiler Carrier 3-way fan salvo (wider in Nebula, tighter/faster in Orbital)
      e.fireCooldown = 1.65;
      const spread = 0.26 * p.spreadAngleMul;
      const angles = [-spread, 0, spread];
      const speed = p.dartingInterceptorBias ? 24.0 : 22.0;
      for (const ang of angles) {
        projectiles.spawnEnemyShot({
          x: e.x + Math.sin(ang) * 0.8,
          z: e.z + 1.1,
          vx: Math.sin(ang) * speed,
          vz: Math.cos(ang) * speed,
          colorHex: ang === 0 ? p.carrierCenterShotHex : p.carrierSideShotHex,
          radius: 0.42,
        });
      }
    }
  }

  public findNearestEnemyX(fromX: number): number | null {
    const list = this.pool.active;
    let bestX: number | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < list.length; i += 1) {
      const e = list[i]!;
      if (e.z > 6) continue;
      const d = Math.abs(e.x - fromX) + Math.abs(e.z) * 0.15;
      if (d < bestDist) {
        bestDist = d;
        bestX = e.x;
      }
    }
    return bestX;
  }

  public resetAll(): void {
    this.pool.releaseAll();
    for (const s of this.squadrons) {
      s.totalCount = 0;
      s.killedCount = 0;
      s.escapedCount = 0;
    }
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
