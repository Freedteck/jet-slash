import * as THREE from 'three';
import type { RunDurationSec } from '../../state/ArcadeStore';
import { clamp, damp, lerp, PLAYER_Z } from '../core/MathScratch';
import {
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  type SectorConfig,
} from '../core/SectorConfig';
import type { ProjectileField } from './ProjectileField';

export type BossState =
  | 'INACTIVE'
  | 'ENTRY_DESCENT'
  | 'LASER_TELEGRAPH'
  | 'LASER_SWEEP'
  | 'CORE_EXPOSED'
  | 'RADIAL_SALVO'
  | 'TARGETED_LOCK'
  | 'DEFEATED';

export type BossAttackKind = 'BEAM_SWEEP' | 'SPREAD_BARRAGE' | 'TARGETED_LOCK';

export const BOSS_ENTRY_DURATION = 1.5;
export const BOSS_TELEGRAPH_DURATION = 0.75; // Locked 0.75s warning lane before beam ignition
export const BOSS_LASER_SWEEP_DURATION = 2.05;
export const BOSS_CORE_WINDOW_DURATION = 3.5;
export const BOSS_SALVO_DURATION = 2.6;
export const BOSS_TARGETED_LOCK_DURATION = 2.5;
export const BOSS_ENRAGE_HP_THRESHOLD = 0.4;
export const BOSS_ENRAGE_TEMPO_MULT = 1.24;

export const BOSS_PYLON_OFFSET_X = 5.4;
export const BOSS_PYLON_RADIUS = 1.75;
export const BOSS_CORE_RADIUS = 2.05;
export const BOSS_HULL_HALF_WIDTH = 7.4;
export const BOSS_LASER_HALF_WIDTH = 1.08;

function mirrorBossGeometryX(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const mirrored = source.clone();
  mirrored.scale(-1, 1, 1);
  const index = mirrored.getIndex();
  if (index) {
    const values = index.array;
    for (let i = 0; i < values.length; i += 3) {
      const tmp = values[i + 1]!;
      values[i + 1] = values[i + 2]!;
      values[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }
  mirrored.computeVertexNormals();
  return mirrored;
}

export interface BossDamageResult {
  hit: boolean;
  coreExposedHit: boolean;
  pylonDestroyed: 'LEFT' | 'RIGHT' | null;
  bossDefeatedNow: boolean;
  worldX: number;
  worldZ: number;
}

/**
 * Flagship Boss Dreadnought: `0x00 NULL-POINTER`
 * - Twin-pronged Sharp Low-Poly obsidian wing accented with JetBrains Coral (#FF318C) & Hyper Violet (#8B5CF6)
 * - Two destructible outer Wing Turret Pylons (+3,000 bonus + 45ms hitStop each)
 * - Telegraphed Twin Coral Laser Curtains (0.75s warning floor lanes before ignition)
 * - Timed Violet Reactor Core vulnerability windows (2x HP damage & 2.5x score)
 */
export class NullPointerBoss {
  public readonly root = new THREE.Group();
  private readonly hullGroup = new THREE.Group();
  private readonly orbitalChassisGroup = new THREE.Group();
  private readonly nebulaChassisGroup = new THREE.Group();
  private readonly leftPylonGroup = new THREE.Group();
  private readonly rightPylonGroup = new THREE.Group();
  private readonly shutterLeft: THREE.Mesh;
  private readonly shutterRight: THREE.Mesh;
  private readonly reactorCoreMesh: THREE.Mesh;

  // Twin sweeping Coral Laser Curtains (world-positioned along corridor)
  private readonly curtainContainer = new THREE.Group();
  private readonly leftTelegraphMesh: THREE.Mesh;
  private readonly rightTelegraphMesh: THREE.Mesh;
  private readonly leftBeamMesh: THREE.Mesh;
  private readonly rightBeamMesh: THREE.Mesh;
  private readonly obsidianMat: THREE.MeshStandardMaterial;
  private readonly coralEdgeMat: THREE.MeshStandardMaterial;
  private readonly magentaTrimMat: THREE.MeshStandardMaterial;
  private readonly violetCoreMat: THREE.MeshStandardMaterial;
  private readonly amberPodMat: THREE.MeshStandardMaterial;
  private readonly telegraphMat: THREE.MeshBasicMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private sector: SectorConfig = getSectorConfig(DEFAULT_SECTOR_ID);

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  public state: BossState = 'INACTIVE';
  public x = 0;
  public z = -50;
  public hp = 3600;
  public maxHp = 3600;
  public leftPylonHp = 480;
  public rightPylonHp = 480;

  private stateTimer = 0;
  private salvoShotTimer = 0;
  private animClock = 0;
  private sweepProgress01 = 0;
  private lockBurstCount = 0;
  private hasSweptThisRun = false;

  private readonly attackOrder: [BossAttackKind, BossAttackKind, BossAttackKind] = [
    'BEAM_SWEEP',
    'SPREAD_BARRAGE',
    'TARGETED_LOCK',
  ];
  private attackSlot = 0;
  private lastOpeningAttack: BossAttackKind | null = null;
  private openingStreak = 0;
  private lastCompletedAttack: BossAttackKind | null = null;

  // Active curtain world X coordinates
  public leftCurtainX = -4.8;
  public rightCurtainX = 4.8;
  private curtainStartCenter = 0;
  private curtainSweepDir: 1 | -1 = 1;

  private readonly reusableResult: BossDamageResult = {
    hit: false,
    coreExposedHit: false,
    pylonDestroyed: null,
    bossDefeatedNow: false,
    worldX: 0,
    worldZ: -24,
  };

  constructor(scene: THREE.Scene) {
    this.hullGroup.name = 'boss-hull';
    this.orbitalChassisGroup.name = 'boss-chassis-orbital';
    this.nebulaChassisGroup.name = 'boss-chassis-nebula';
    this.obsidianMat = new THREE.MeshStandardMaterial({
      color: '#111322',
      emissive: '#090A14',
      emissiveIntensity: 0.4,
      flatShading: true,
      roughness: 0.35,
      metalness: 0.65,
    });
    this.coralEdgeMat = new THREE.MeshStandardMaterial({
      color: '#FF318C',
      emissive: '#FF318C',
      emissiveIntensity: 0.95,
      flatShading: true,
    });
    this.magentaTrimMat = new THREE.MeshStandardMaterial({
      color: '#EC1C65',
      emissive: '#EC1C65',
      emissiveIntensity: 0.85,
      flatShading: true,
    });
    this.violetCoreMat = new THREE.MeshStandardMaterial({
      color: '#C4B5FD',
      emissive: '#8B5CF6',
      emissiveIntensity: 1.35,
      flatShading: true,
    });
    this.amberPodMat = new THREE.MeshStandardMaterial({
      color: '#FF8800',
      emissive: '#FF8800',
      emissiveIntensity: 0.9,
      flatShading: true,
    });

    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: '#FF318C',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: '#FF318C',
      transparent: true,
      opacity: 0.92,
    });

    this.materials.push(
      this.obsidianMat,
      this.coralEdgeMat,
      this.magentaTrimMat,
      this.violetCoreMat,
      this.amberPodMat,
      this.telegraphMat,
      this.beamMat,
    );

    // Monumental Flying-Wing Hull
    const centerChassisGeo = new THREE.BoxGeometry(5.2, 1.35, 3.8);
    const sweptSpanGeo = new THREE.BoxGeometry(15.6, 0.55, 2.2);
    const prongGeo = new THREE.ConeGeometry(0.85, 4.2, 4);
    prongGeo.rotateX(Math.PI / 2);
    const coralBladeGeo = new THREE.BoxGeometry(16.4, 0.18, 0.55);

    const coreGeo = new THREE.OctahedronGeometry(1.45, 1);
    const shutterGeo = new THREE.BoxGeometry(1.65, 1.15, 0.55);

    const pylonBodyGeo = new THREE.CylinderGeometry(1.05, 1.25, 1.1, 6);
    const pylonEmitterGeo = new THREE.ConeGeometry(0.65, 1.6, 6);
    pylonEmitterGeo.rotateX(Math.PI / 2);

    this.geometries.push(
      centerChassisGeo,
      sweptSpanGeo,
      prongGeo,
      coralBladeGeo,
      coreGeo,
      shutterGeo,
      pylonBodyGeo,
      pylonEmitterGeo,
    );

    const chassis = new THREE.Mesh(centerChassisGeo, this.obsidianMat);
    chassis.position.set(0, 0.3, -0.6);

    const mainWing = new THREE.Mesh(sweptSpanGeo, this.obsidianMat);
    mainWing.position.set(0, 0.15, -0.2);

    const leadingBlade = new THREE.Mesh(coralBladeGeo, this.coralEdgeMat);
    leadingBlade.position.set(0, 0.16, 1.02);

    const leftProng = new THREE.Mesh(prongGeo, this.magentaTrimMat);
    leftProng.position.set(-3.4, 0.1, 2.1);
    const rightProng = new THREE.Mesh(prongGeo, this.magentaTrimMat);
    rightProng.position.set(3.4, 0.1, 2.1);

    this.reactorCoreMesh = new THREE.Mesh(coreGeo, this.violetCoreMat);
    this.reactorCoreMesh.position.set(0, 0.28, 1.25);

    this.shutterLeft = new THREE.Mesh(shutterGeo, this.obsidianMat);
    this.shutterLeft.position.set(-0.85, 0.28, 2.05);
    this.shutterRight = new THREE.Mesh(shutterGeo, this.obsidianMat);
    this.shutterRight.position.set(0.85, 0.28, 2.05);

    this.hullGroup.add(
      chassis,
      mainWing,
      leadingBlade,
      leftProng,
      rightProng,
      this.reactorCoreMesh,
      this.shutterLeft,
      this.shutterRight,
    );

    // Destructible Outer Wing Turret Pylons
    const buildPylon = (target: THREE.Group) => {
      const body = new THREE.Mesh(pylonBodyGeo, this.obsidianMat);
      const emitter = new THREE.Mesh(pylonEmitterGeo, this.amberPodMat);
      emitter.position.set(0, 0, 1.25);
      target.add(body, emitter);
    };
    buildPylon(this.leftPylonGroup);
    this.leftPylonGroup.position.set(-BOSS_PYLON_OFFSET_X, 0.15, 0.65);

    buildPylon(this.rightPylonGroup);
    this.rightPylonGroup.position.set(BOSS_PYLON_OFFSET_X, 0.15, 0.65);

    this.hullGroup.add(this.leftPylonGroup, this.rightPylonGroup);
    const orbitalWingShape = new THREE.Shape();
    orbitalWingShape.moveTo(0.7, -0.25);
    orbitalWingShape.lineTo(8.7, 0.6);
    orbitalWingShape.lineTo(7.6, 1.45);
    orbitalWingShape.lineTo(1.2, 0.78);
    orbitalWingShape.closePath();
    const orbitalFinGeo = new THREE.ExtrudeGeometry(orbitalWingShape, { depth: 0.28, bevelEnabled: false });
    orbitalFinGeo.rotateX(Math.PI / 2);
    const orbitalPodGeo = new THREE.DodecahedronGeometry(0.95, 0);
    orbitalPodGeo.scale(1.2, 0.65, 1.6);
    const orbitalFinMirrorGeo = mirrorBossGeometryX(orbitalFinGeo);
    const nebulaArmorGeo = new THREE.BoxGeometry(4.5, 0.9, 3.2);
    const nebulaCannonGeo = new THREE.CylinderGeometry(0.44, 0.58, 2.4, 8);
    nebulaCannonGeo.rotateX(Math.PI / 2);
    const nebulaWingShape = new THREE.Shape();
    nebulaWingShape.moveTo(0.5, -0.4);
    nebulaWingShape.lineTo(8.6, -0.1);
    nebulaWingShape.lineTo(8.4, 1.4);
    nebulaWingShape.lineTo(0.7, 1.25);
    nebulaWingShape.closePath();
    const nebulaArmorWingGeo = new THREE.ExtrudeGeometry(nebulaWingShape, { depth: 0.42, bevelEnabled: false });
    nebulaArmorWingGeo.rotateX(Math.PI / 2);
    this.geometries.push(
      orbitalFinGeo,
      orbitalFinMirrorGeo,
      orbitalPodGeo,
      nebulaArmorGeo,
      nebulaCannonGeo,
      nebulaArmorWingGeo,
    );
    this.orbitalChassisGroup.add(
      new THREE.Mesh(orbitalFinGeo, this.coralEdgeMat),
      new THREE.Mesh(orbitalFinMirrorGeo, this.obsidianMat),
    );
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(orbitalPodGeo, this.amberPodMat);
      pod.position.set(side * 7.6, 0.3, -0.2);
      const nebulaArmor = new THREE.Mesh(nebulaArmorGeo, this.obsidianMat);
      nebulaArmor.position.set(side * 3.1, 0.34, -0.62);
      const nebulaWing = new THREE.Mesh(nebulaArmorWingGeo, this.coralEdgeMat);
      nebulaWing.position.x = side * 0.2;
      nebulaWing.scale.x = side;
      const cannon = new THREE.Mesh(nebulaCannonGeo, this.amberPodMat);
      cannon.position.set(side * 6.7, 0.25, 1.45);
      this.orbitalChassisGroup.add(pod);
      this.nebulaChassisGroup.add(nebulaArmor, nebulaWing, cannon);
    }
    this.hullGroup.add(this.orbitalChassisGroup, this.nebulaChassisGroup);
    this.orbitalChassisGroup.visible = false;
    this.nebulaChassisGroup.visible = false;
    this.root.add(this.hullGroup);
    this.root.visible = false;

    // Sweeping Coral Laser Curtains (extending from boss z=-22 to z=+14)
    const laneLength = 38;
    const telegraphGeo = new THREE.PlaneGeometry(BOSS_LASER_HALF_WIDTH * 2, laneLength);
    telegraphGeo.rotateX(-Math.PI / 2);
    const beamGeo = new THREE.BoxGeometry(BOSS_LASER_HALF_WIDTH * 1.75, 0.75, laneLength);
    this.geometries.push(telegraphGeo, beamGeo);

    this.leftTelegraphMesh = new THREE.Mesh(telegraphGeo, this.telegraphMat);
    this.rightTelegraphMesh = new THREE.Mesh(telegraphGeo, this.telegraphMat);
    this.leftBeamMesh = new THREE.Mesh(beamGeo, this.beamMat);
    this.rightBeamMesh = new THREE.Mesh(beamGeo, this.beamMat);

    this.curtainContainer.add(
      this.leftTelegraphMesh,
      this.rightTelegraphMesh,
      this.leftBeamMesh,
      this.rightBeamMesh,
    );
    this.curtainContainer.visible = false;

    scene.add(this.root);
    scene.add(this.curtainContainer);
  }

  public setSector(sector: SectorConfig): void {
    this.sector = sector;
    this.orbitalChassisGroup.visible = sector.id === 'ORBITAL';
    this.nebulaChassisGroup.visible = sector.id === 'NEBULA';
    const b = sector.boss;
    this.obsidianMat.color.set(b.hullHex);
    this.obsidianMat.emissive.set(b.hullEmissiveHex);
    this.coralEdgeMat.color.set(b.edgeHex);
    this.coralEdgeMat.emissive.set(b.edgeHex);
    this.magentaTrimMat.color.set(b.prongHex);
    this.magentaTrimMat.emissive.set(b.prongHex);
    this.violetCoreMat.color.set(b.coreHex);
    this.violetCoreMat.emissive.set(b.coreEmissiveHex);
    this.amberPodMat.color.set(b.podHex);
    this.amberPodMat.emissive.set(b.podHex);
    this.telegraphMat.color.set(b.edgeHex);
    this.beamMat.color.set(b.edgeHex);
  }

  public getCodeName(): string {
    return this.sector.boss.codeName;
  }

  public isActive(): boolean {
    return this.state !== 'INACTIVE' && this.state !== 'DEFEATED';
  }

  public isCoreExposed(): boolean {
    return this.state === 'CORE_EXPOSED';
  }

  public isLaserLethal(): boolean {
    return this.state === 'LASER_SWEEP';
  }

  public isLaserTelegraphing(): boolean {
    return this.state === 'LASER_TELEGRAPH';
  }

  public getHp01(): number {
    if (this.state === 'DEFEATED') return 0;
    return clamp(this.hp / this.maxHp, 0, 1);
  }

  public isEnraged(): boolean {
    return this.isActive() && this.hp / this.maxHp < BOSS_ENRAGE_HP_THRESHOLD;
  }

  public getTempoMultiplier(): number {
    return this.isEnraged() ? this.sector.boss.enrageTempoMul : 1;
  }

  public getOpeningAttack(): BossAttackKind {
    return this.attackOrder[0];
  }

  public getSweepDirection(): 1 | -1 {
    return this.curtainSweepDir;
  }

  private shuffleAttackOrder(isRunStart: boolean): void {
    let beamWeight = this.sector.boss.beamSweepWeight;
    let spreadWeight = this.sector.boss.spreadBarrageWeight;
    let lockWeight = this.sector.boss.targetedLockWeight;
    for (let i = 0; i < this.attackOrder.length; i += 1) {
      const roll = Math.random() * (beamWeight + spreadWeight + lockWeight);
      if (roll < beamWeight) {
        this.attackOrder[i] = 'BEAM_SWEEP';
        beamWeight = 0;
      } else if (roll < beamWeight + spreadWeight) {
        this.attackOrder[i] = 'SPREAD_BARRAGE';
        spreadWeight = 0;
      } else {
        this.attackOrder[i] = 'TARGETED_LOCK';
        lockWeight = 0;
      }
    }

    if (isRunStart) {
      if (
        this.lastOpeningAttack !== null &&
        this.attackOrder[0] === this.lastOpeningAttack &&
        this.openingStreak >= 2
      ) {
        const swap = this.attackOrder[0];
        this.attackOrder[0] = this.attackOrder[1]!;
        this.attackOrder[1] = swap;
      }
      this.openingStreak =
        this.attackOrder[0] === this.lastOpeningAttack ? this.openingStreak + 1 : 1;
      this.lastOpeningAttack = this.attackOrder[0];
      this.lastCompletedAttack = null;
    } else if (
      this.lastCompletedAttack !== null &&
      this.attackOrder[0] === this.lastCompletedAttack
    ) {
      const swap = this.attackOrder[0];
      this.attackOrder[0] = this.attackOrder[1]!;
      this.attackOrder[1] = swap;
    }

    this.attackSlot = 0;
  }

  public spawnForRun(runDurationSec: RunDurationSec): void {
    // Tuned HP curve: casual runs finish around 15%-45% HP left; high-combo core punishers slay with 3-10s left
    this.maxHp = runDurationSec === 60 ? 2_900 : 3_600;
    this.hp = this.maxHp;
    const pylonMax = runDurationSec === 60 ? 400 : 500;
    this.leftPylonHp = pylonMax;
    this.rightPylonHp = pylonMax;

    this.x = 0;
    this.z = -48;
    this.state = 'ENTRY_DESCENT';
    this.stateTimer = BOSS_ENTRY_DURATION;
    this.salvoShotTimer = 0.4;
    this.animClock = 0;
    this.sweepProgress01 = 0;
    this.lockBurstCount = 0;
    this.hasSweptThisRun = false;
    this.curtainSweepDir = Math.random() < 0.5 ? -1 : 1;
    this.shuffleAttackOrder(true);
    this.coralEdgeMat.emissiveIntensity = 0.95;

    this.leftPylonGroup.visible = true;
    this.rightPylonGroup.visible = true;
    this.root.visible = true;
    this.root.position.set(this.x, 0.35, this.z);
    this.hideCurtains();
  }

  public reset(): void {
    this.state = 'INACTIVE';
    this.hp = this.maxHp;
    this.coralEdgeMat.emissiveIntensity = 0.95;
    this.root.visible = false;
    this.root.position.set(0, -200, -50);
    this.hideCurtains();
  }

  private hideCurtains(): void {
    this.curtainContainer.visible = false;
    this.leftTelegraphMesh.visible = false;
    this.rightTelegraphMesh.visible = false;
    this.leftBeamMesh.visible = false;
    this.rightBeamMesh.visible = false;
  }

  public step(
    dt: number,
    pilotX: number,
    projectiles: ProjectileField,
  ): { enteredCoreWindow: boolean; enteredLaserTelegraph: boolean } {
    const events = { enteredCoreWindow: false, enteredLaserTelegraph: false };
    if (!this.isActive()) {
      return events;
    }

    const enraged = this.isEnraged();
    const tempoMult = this.getTempoMultiplier();
    this.animClock += dt * (enraged ? 1 + (tempoMult - 1) * 0.65 : 1);
    this.stateTimer -= dt;
    this.coralEdgeMat.emissiveIntensity = enraged
      ? 1.28 + Math.sin(this.animClock * 16) * 0.22
      : 0.95;

    if (this.state === 'ENTRY_DESCENT') {
      const progress = 1 - clamp(this.stateTimer / BOSS_ENTRY_DURATION, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.z = lerp(-48, -23.5, eased);
      this.x = 0;
      if (this.stateTimer <= 0) {
        this.beginNextAttack(pilotX, events);
      }
    } else if (this.state === 'LASER_TELEGRAPH') {
      this.x = damp(this.x, this.curtainStartCenter * 0.4, 4 * tempoMult, dt);
      this.updateCurtainMeshes(true, false);
      if (this.stateTimer <= 0) {
        this.state = 'LASER_SWEEP';
        this.sweepProgress01 = 0;
        this.stateTimer = BOSS_LASER_SWEEP_DURATION / tempoMult;
      }
    } else if (this.state === 'LASER_SWEEP') {
      this.sweepProgress01 = clamp(
        this.sweepProgress01 + (dt / BOSS_LASER_SWEEP_DURATION) * tempoMult,
        0,
        1,
      );
      // Smooth one-way directional sweep (+1 = left-to-right, -1 = right-to-left) preserving wide dodgeable gaps
      const easedSweep = 0.5 - 0.5 * Math.cos(this.sweepProgress01 * Math.PI);
      const sweepSpan = enraged ? 4.4 : 4.0;
      const offset = easedSweep * sweepSpan * this.curtainSweepDir;
      this.leftCurtainX = this.curtainStartCenter - 4.9 + offset;
      this.rightCurtainX = this.curtainStartCenter + 4.9 + offset;
      this.x = damp(this.x, this.curtainStartCenter + offset * 0.5, 5 * tempoMult, dt);
      this.updateCurtainMeshes(false, true);

      if (this.sweepProgress01 >= 1) {
        this.hideCurtains();
        this.finishCurrentAttack(pilotX, events);
      }
    } else if (this.state === 'CORE_EXPOSED') {
      this.x = Math.sin(this.animClock * 1.1) * 3.2;
      this.salvoShotTimer -= dt;
      if (this.salvoShotTimer <= 0) {
        this.salvoShotTimer = 0.68 / tempoMult;
        this.fireCoreGuardOrbs(pilotX, projectiles, enraged);
      }
      if (this.stateTimer <= 0) {
        this.beginNextAttack(pilotX, events);
      }
    } else if (this.state === 'RADIAL_SALVO') {
      this.x = Math.sin(this.animClock * 1.65 * this.sector.boss.trackSpeedMul) * 5.2;
      this.salvoShotTimer -= dt;
      if (this.salvoShotTimer <= 0) {
        this.salvoShotTimer = 0.56 / tempoMult;
        this.fireRadialPylonSalvo(projectiles, enraged);
      }
      if (this.stateTimer <= 0) {
        this.finishCurrentAttack(pilotX, events);
      }
    } else if (this.state === 'TARGETED_LOCK') {
      const trackTargetX = clamp(pilotX * 0.55 + Math.sin(this.animClock * 2.2) * 1.4, -5.0, 5.0);
      this.x = damp(this.x, trackTargetX, 4.4 * tempoMult * this.sector.boss.trackSpeedMul, dt);
      this.salvoShotTimer -= dt;
      if (this.salvoShotTimer <= 0) {
        this.salvoShotTimer = 0.6 / tempoMult;
        this.fireTargetedLockVolley(pilotX, projectiles, enraged);
      }
      if (this.stateTimer <= 0) {
        this.finishCurrentAttack(pilotX, events);
      }
    }

    // Animate armored reactor shutters & core spin
    const shutterTargetX = this.state === 'CORE_EXPOSED' ? 2.15 : 0.84;
    this.shutterLeft.position.x = damp(this.shutterLeft.position.x, -shutterTargetX, 12, dt);
    this.shutterRight.position.x = damp(this.shutterRight.position.x, shutterTargetX, 12, dt);
    this.reactorCoreMesh.rotation.y += dt * (this.state === 'CORE_EXPOSED' ? 6.5 : 1.8) * tempoMult;
    this.reactorCoreMesh.rotation.x += dt * 2.4 * tempoMult;
    const coreScale =
      this.state === 'CORE_EXPOSED' ? 1.18 + Math.sin(this.animClock * 20) * 0.12 : 0.82;
    this.reactorCoreMesh.scale.setScalar(coreScale);

    this.root.position.set(this.x, 0.35 + Math.sin(this.animClock * 2.4) * 0.14, this.z);
    this.hullGroup.rotation.z = clamp(-Math.cos(this.animClock * 1.4) * 0.06, -0.12, 0.12);

    return events;
  }

  private beginNextAttack(
    pilotX: number,
    events: { enteredCoreWindow: boolean; enteredLaserTelegraph: boolean },
  ): void {
    if (this.attackSlot >= this.attackOrder.length) {
      this.shuffleAttackOrder(false);
    }
    const kind = this.attackOrder[this.attackSlot]!;
    this.attackSlot += 1;
    this.lastCompletedAttack = kind;
    const tempoMult = this.getTempoMultiplier();

    if (kind === 'BEAM_SWEEP') {
      this.beginLaserTelegraph(pilotX);
      events.enteredLaserTelegraph = true;
    } else if (kind === 'SPREAD_BARRAGE') {
      this.state = 'RADIAL_SALVO';
      this.stateTimer = BOSS_SALVO_DURATION / tempoMult;
      this.salvoShotTimer = 0.24 / tempoMult;
    } else {
      this.state = 'TARGETED_LOCK';
      this.stateTimer = BOSS_TARGETED_LOCK_DURATION / tempoMult;
      this.salvoShotTimer = 0.22 / tempoMult;
    }
  }

  private finishCurrentAttack(
    pilotX: number,
    events: { enteredCoreWindow: boolean; enteredLaserTelegraph: boolean },
  ): void {
    if (this.attackSlot < this.attackOrder.length) {
      this.state = 'CORE_EXPOSED';
      this.stateTimer = BOSS_CORE_WINDOW_DURATION;
      this.salvoShotTimer = 0.45 / this.getTempoMultiplier();
      events.enteredCoreWindow = true;
    } else {
      this.beginNextAttack(pilotX, events);
    }
  }

  private beginLaserTelegraph(pilotX: number): void {
    this.state = 'LASER_TELEGRAPH';
    this.stateTimer = this.isEnraged() ? BOSS_TELEGRAPH_DURATION * 0.88 : BOSS_TELEGRAPH_DURATION;
    this.sweepProgress01 = 0;
    this.curtainSweepDir = !this.hasSweptThisRun
      ? Math.random() < 0.5
        ? -1
        : 1
      : Math.random() < 0.7
        ? (this.curtainSweepDir === 1
            ? -1
            : 1)
        : this.curtainSweepDir;
    this.hasSweptThisRun = true;
    this.curtainStartCenter = clamp(pilotX * 0.35 - this.curtainSweepDir * 1.75, -3.4, 3.4);
    this.leftCurtainX = this.curtainStartCenter - 4.9;
    this.rightCurtainX = this.curtainStartCenter + 4.9;
    this.updateCurtainMeshes(true, false);
  }

  private updateCurtainMeshes(telegraphOnly: boolean, beamActive: boolean): void {
    this.curtainContainer.visible = true;
    const centerZ = (this.z + 2 + (PLAYER_Z + 5)) * 0.5;

    this.leftTelegraphMesh.visible = telegraphOnly || beamActive;
    this.rightTelegraphMesh.visible = telegraphOnly || beamActive;
    this.leftTelegraphMesh.position.set(this.leftCurtainX, -0.22, centerZ);
    this.rightTelegraphMesh.position.set(this.rightCurtainX, -0.22, centerZ);
    this.telegraphMat.opacity = telegraphOnly
      ? 0.24 + Math.sin(this.animClock * 28) * 0.14
      : 0.16;

    this.leftBeamMesh.visible = beamActive;
    this.rightBeamMesh.visible = beamActive;
    if (beamActive) {
      this.leftBeamMesh.position.set(this.leftCurtainX, 0.18, centerZ);
      this.rightBeamMesh.position.set(this.rightCurtainX, 0.18, centerZ);
      const pulse = 0.88 + Math.sin(this.animClock * 45) * 0.15;
      this.leftBeamMesh.scale.set(pulse, 1, 1);
      this.rightBeamMesh.scale.set(pulse, 1, 1);
    }
  }

  private fireCoreGuardOrbs(
    pilotX: number,
    projectiles: ProjectileField,
    enraged: boolean,
  ): void {
    const b = this.sector.boss;
    const speed = enraged ? 24.2 : 22;
    const sMul = b.salvoSpreadMul;
    const spreadAngles = [-0.36 * sMul, -0.18 * sMul, 0.18 * sMul, 0.36 * sMul];
    for (const ang of spreadAngles) {
      projectiles.spawnEnemyShot({
        x: this.x + Math.sin(ang) * 2.2,
        z: this.z + 2.2,
        vx: Math.sin(ang) * speed + clamp((pilotX - this.x) * 0.12, -2.5, 2.5),
        vz: Math.cos(ang) * speed,
        colorHex: b.coreOrbHex,
        radius: 0.4,
      });
    }
  }

  private fireRadialPylonSalvo(projectiles: ProjectileField, enraged: boolean): void {
    const b = this.sector.boss;
    const speed = enraged ? 25.8 : 23.5;
    const origins: number[] = [this.x];
    if (this.leftPylonHp > 0) origins.push(this.x - BOSS_PYLON_OFFSET_X);
    if (this.rightPylonHp > 0) origins.push(this.x + BOSS_PYLON_OFFSET_X);

    const sMul = b.salvoSpreadMul;
    const phaseAng = Math.sin(this.animClock * 3.1) * 0.22;
    for (let o = 0; o < origins.length; o += 1) {
      const ox = origins[o]!;
      const fan = o === 0 ? [-0.28 * sMul, 0, 0.28 * sMul] : [-0.18 * sMul, 0.18 * sMul];
      for (const a of fan) {
        const ang = a + phaseAng;
        projectiles.spawnEnemyShot({
          x: ox,
          z: this.z + 1.8,
          vx: Math.sin(ang) * speed,
          vz: Math.cos(ang) * speed,
          colorHex: o === 0 ? b.salvoCenterHex : b.salvoWingHex,
          radius: 0.38,
        });
      }
    }
  }

  private fireTargetedLockVolley(
    pilotX: number,
    projectiles: ProjectileField,
    enraged: boolean,
  ): void {
    const b = this.sector.boss;
    this.lockBurstCount += 1;
    const speed = (enraged ? 27.2 : 25.0) * (this.sector.id === 'ORBITAL' ? 1.06 : 1);
    const originZ = this.z + 2.0;
    const dz = Math.max(12, PLAYER_Z - originZ);
    const baseAim = clamp(Math.atan2(pilotX - this.x, dz), -0.42, 0.42);
    const off = 0.11 * b.salvoSpreadMul;
    const triadOffsets = [-off, 0, off];

    for (let i = 0; i < triadOffsets.length; i += 1) {
      const ang = baseAim + triadOffsets[i]!;
      projectiles.spawnEnemyShot({
        x: this.x + (i - 1) * 0.65,
        z: originZ,
        vx: Math.sin(ang) * speed,
        vz: Math.cos(ang) * speed,
        colorHex: i === 1 ? b.lockLeadHex : b.salvoCenterHex,
        radius: i === 1 ? 0.42 : 0.37,
      });
    }

    const useLeft = this.lockBurstCount % 2 === 0;
    const pylonAlive = useLeft ? this.leftPylonHp > 0 : this.rightPylonHp > 0;
    if (pylonAlive) {
      const px = this.x + (useLeft ? -BOSS_PYLON_OFFSET_X : BOSS_PYLON_OFFSET_X);
      const pylonAim = clamp(Math.atan2(pilotX - px, dz), -0.46, 0.46);
      projectiles.spawnEnemyShot({
        x: px,
        z: this.z + 1.5,
        vx: Math.sin(pylonAim) * (speed * 0.94),
        vz: Math.cos(pylonAim) * (speed * 0.94),
        colorHex: b.salvoWingHex,
        radius: 0.38,
      });
    }
  }

  public checkPlayerHitByLaserCurtain(playerX: number, playerCoreRadius: number): boolean {
    if (!this.isLaserLethal()) {
      return false;
    }
    const safeThreshold = BOSS_LASER_HALF_WIDTH + playerCoreRadius * 0.85;
    return (
      Math.abs(playerX - this.leftCurtainX) < safeThreshold ||
      Math.abs(playerX - this.rightCurtainX) < safeThreshold
    );
  }

  /**
   * Resolves a point/circle ordnance hit against Pylons, Exposed Violet Core (2x dmg), or Armored Hull.
   */
  public applyDamageAt(
    hitX: number,
    hitZ: number,
    hitRadius: number,
    baseDamage: number,
  ): BossDamageResult {
    const res = this.reusableResult;
    res.hit = false;
    res.coreExposedHit = false;
    res.pylonDestroyed = null;
    res.bossDefeatedNow = false;
    res.worldX = hitX;
    res.worldZ = hitZ;

    if (!this.isActive()) {
      return res;
    }

    // Broad-phase Z band around the flying wing
    if (hitZ < this.z - 2.6 - hitRadius || hitZ > this.z + 2.9 + hitRadius) {
      return res;
    }

    // 1. Check Left Wing Turret Pylon
    if (this.leftPylonHp > 0) {
      const px = this.x - BOSS_PYLON_OFFSET_X;
      const pz = this.z + 0.65;
      if (Math.hypot(hitX - px, hitZ - pz) <= BOSS_PYLON_RADIUS + hitRadius) {
        res.hit = true;
        res.worldX = px;
        res.worldZ = pz;
        this.leftPylonHp -= baseDamage;
        this.hp -= baseDamage * 0.85;
        if (this.leftPylonHp <= 0) {
          this.leftPylonHp = 0;
          this.leftPylonGroup.visible = false;
          res.pylonDestroyed = 'LEFT';
          this.hp -= 280; // Structural overload bonus damage!
        }
        this.checkDefeat(res);
        return res;
      }
    }

    // 2. Check Right Wing Turret Pylon
    if (this.rightPylonHp > 0) {
      const px = this.x + BOSS_PYLON_OFFSET_X;
      const pz = this.z + 0.65;
      if (Math.hypot(hitX - px, hitZ - pz) <= BOSS_PYLON_RADIUS + hitRadius) {
        res.hit = true;
        res.worldX = px;
        res.worldZ = pz;
        this.rightPylonHp -= baseDamage;
        this.hp -= baseDamage * 0.85;
        if (this.rightPylonHp <= 0) {
          this.rightPylonHp = 0;
          this.rightPylonGroup.visible = false;
          res.pylonDestroyed = 'RIGHT';
          this.hp -= 280;
        }
        this.checkDefeat(res);
        return res;
      }
    }

    // 3. Check Exposed Violet Reactor Core (2x HP damage!)
    if (this.state === 'CORE_EXPOSED') {
      const cz = this.z + 1.25;
      if (Math.hypot(hitX - this.x, hitZ - cz) <= BOSS_CORE_RADIUS + hitRadius) {
        res.hit = true;
        res.coreExposedHit = true;
        res.worldX = this.x;
        res.worldZ = cz;
        this.hp -= baseDamage * 2.0;
        this.checkDefeat(res);
        return res;
      }
    }

    // 4. Check Main Wing Armored Hull
    if (Math.abs(hitX - this.x) <= BOSS_HULL_HALF_WIDTH + hitRadius) {
      res.hit = true;
      res.worldX = clamp(hitX, this.x - BOSS_HULL_HALF_WIDTH, this.x + BOSS_HULL_HALF_WIDTH);
      res.worldZ = this.z + 1.1;
      this.hp -= baseDamage;
      this.checkDefeat(res);
      return res;
    }

    return res;
  }

  private checkDefeat(res: BossDamageResult): void {
    if (this.hp <= 0 && this.state !== 'DEFEATED') {
      this.hp = 0;
      this.state = 'DEFEATED';
      this.root.visible = false;
      this.hideCurtains();
      res.bossDefeatedNow = true;
    }
  }

  public dispose(): void {
    this.reset();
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
