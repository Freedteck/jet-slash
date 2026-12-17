import * as THREE from 'three';
import type { GamePhase } from '../../state/ArcadeStore';
import { clamp, damp, easeInOutCubic, lerp, _v3A, _v3B } from './MathScratch';

const ATTRACT_POS = new THREE.Vector3(0, 24.4, 22.4);
const ATTRACT_LOOK = new THREE.Vector3(0, 0, -5.0);

const PLAY_BASE_POS = new THREE.Vector3(0, 26.2, 21.6);
const PLAY_BASE_LOOK = new THREE.Vector3(0, 0, -4.4);

const BOSS_OFFSET_POS = new THREE.Vector3(0, 2.6, 2.4);
const BOSS_OFFSET_LOOK = new THREE.Vector3(0, 0, -3.2);

const MAX_CAMERA_BANK_RAD = THREE.MathUtils.degToRad(3.5);

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly currentPos = new THREE.Vector3().copy(ATTRACT_POS);
  private readonly currentLook = new THREE.Vector3().copy(ATTRACT_LOOK);
  private currentBankRad = 0;
  private trauma = 0;
  private shakeClock = 0;
  private flybyClock = 0;
  private bossFraming01 = 0;

  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.5, 260);
    this.camera.position.copy(ATTRACT_POS);
    this.camera.lookAt(ATTRACT_LOOK);
  }

  public setAspect(width: number, height: number): void {
    if (width > 0 && height > 0) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
  }

  public addTrauma(amount: number): void {
    this.trauma = clamp(this.trauma + amount, 0, 1);
  }

  public resetToAttract(): void {
    this.currentPos.copy(ATTRACT_POS);
    this.currentLook.copy(ATTRACT_LOOK);
    this.currentBankRad = 0;
    this.trauma = 0;
    this.bossFraming01 = 0;
    this.flybyClock = 0;
    this.applyTransform(0, 0);
  }

  public update(params: {
    dt: number;
    phase: GamePhase;
    launchProgress01: number;
    playerX: number;
    playerVelXNorm: number;
    bossActive: boolean;
  }): void {
    const { dt, phase, launchProgress01, playerX, playerVelXNorm, bossActive } = params;

    this.shakeClock += dt * 43;
    this.trauma = Math.max(0, this.trauma - dt * 1.85);
    this.bossFraming01 = damp(this.bossFraming01, bossActive ? 1 : 0, 3.2, dt);

    const desiredPos = _v3A;
    const desiredLook = _v3B;

    if (phase === 'ATTRACT') {
      this.flybyClock += dt;
      desiredPos.copy(ATTRACT_POS);
      desiredLook.copy(ATTRACT_LOOK);
      this.currentPos.x = damp(this.currentPos.x, desiredPos.x, 6, dt);
      this.currentPos.y = damp(this.currentPos.y, desiredPos.y, 6, dt);
      this.currentPos.z = damp(this.currentPos.z, desiredPos.z, 6, dt);
      this.currentLook.x = damp(this.currentLook.x, desiredLook.x, 6, dt);
      this.currentLook.y = damp(this.currentLook.y, desiredLook.y, 6, dt);
      this.currentLook.z = damp(this.currentLook.z, desiredLook.z, 6, dt);
      this.currentBankRad = damp(this.currentBankRad, 0, 6, dt);
    } else if (phase === 'LAUNCHING') {
      const t = easeInOutCubic(launchProgress01);
      desiredPos.lerpVectors(ATTRACT_POS, PLAY_BASE_POS, t);
      desiredLook.lerpVectors(ATTRACT_LOOK, PLAY_BASE_LOOK, t);
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.currentBankRad = Math.sin(t * Math.PI) * THREE.MathUtils.degToRad(4.2);
    } else if (phase === 'PLAYING') {
      // ~50-degree overhead tactical chase camera with subtle lateral follow & counter-bank
      const followX = playerX * 0.18;
      const lookX = playerX * 0.11;
      desiredPos.set(
        PLAY_BASE_POS.x + followX,
        PLAY_BASE_POS.y + BOSS_OFFSET_POS.y * this.bossFraming01,
        PLAY_BASE_POS.z + BOSS_OFFSET_POS.z * this.bossFraming01,
      );
      desiredLook.set(
        PLAY_BASE_LOOK.x + lookX,
        PLAY_BASE_LOOK.y,
        PLAY_BASE_LOOK.z + BOSS_OFFSET_LOOK.z * this.bossFraming01,
      );

      this.currentPos.x = damp(this.currentPos.x, desiredPos.x, 10, dt);
      this.currentPos.y = damp(this.currentPos.y, desiredPos.y, 6, dt);
      this.currentPos.z = damp(this.currentPos.z, desiredPos.z, 6, dt);
      this.currentLook.x = damp(this.currentLook.x, desiredLook.x, 12, dt);
      this.currentLook.y = damp(this.currentLook.y, desiredLook.y, 6, dt);
      this.currentLook.z = damp(this.currentLook.z, desiredLook.z, 6, dt);

      const targetBank = clamp(-playerVelXNorm * MAX_CAMERA_BANK_RAD, -MAX_CAMERA_BANK_RAD, MAX_CAMERA_BANK_RAD);
      this.currentBankRad = damp(this.currentBankRad, targetBank, 9, dt);
    } else {
      // SCORE_CARD victorious low-angle flyby orbit
      this.flybyClock += dt;
      const orbitAngle = this.flybyClock * 0.38;
      desiredPos.set(
        lerp(playerX, 0, 0.5) + Math.sin(orbitAngle) * 7.2,
        8.6 + Math.cos(orbitAngle * 1.3) * 0.8,
        17.5 + Math.cos(orbitAngle) * 2.5,
      );
      desiredLook.set(playerX * 0.4, 0.8, 5.2);

      this.currentPos.x = damp(this.currentPos.x, desiredPos.x, 3.6, dt);
      this.currentPos.y = damp(this.currentPos.y, desiredPos.y, 3.6, dt);
      this.currentPos.z = damp(this.currentPos.z, desiredPos.z, 3.6, dt);
      this.currentLook.x = damp(this.currentLook.x, desiredLook.x, 4.2, dt);
      this.currentLook.y = damp(this.currentLook.y, desiredLook.y, 4.2, dt);
      this.currentLook.z = damp(this.currentLook.z, desiredLook.z, 4.2, dt);
      this.currentBankRad = damp(this.currentBankRad, THREE.MathUtils.degToRad(-2.5), 4, dt);
    }

    const shakeMag = this.trauma * this.trauma * 0.82;
    const shakeX = shakeMag * (Math.sin(this.shakeClock * 1.7) + 0.5 * Math.cos(this.shakeClock * 2.9));
    const shakeY = shakeMag * (Math.cos(this.shakeClock * 2.1) + 0.5 * Math.sin(this.shakeClock * 3.4));

    this.applyTransform(shakeX, shakeY);
  }

  private applyTransform(shakeX: number, shakeY: number): void {
    this.camera.position.set(
      this.currentPos.x + shakeX,
      this.currentPos.y + shakeY,
      this.currentPos.z,
    );
    this.camera.up.set(Math.sin(this.currentBankRad), Math.cos(this.currentBankRad), 0);
    this.camera.lookAt(this.currentLook);
  }

  /**
   * Projects a 3D world coordinate into Normalized Device Coordinates [-1, 1] for HUD popups.
   */
  public projectWorldToNdc(worldX: number, worldY: number, worldZ: number, out: { x: number; y: number }): void {
    _v3A.set(worldX, worldY, worldZ).project(this.camera);
    out.x = clamp(_v3A.x, -0.92, 0.92);
    out.y = clamp(_v3A.y, -0.88, 0.88);
  }
}
