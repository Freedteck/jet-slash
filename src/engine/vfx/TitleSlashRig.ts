import * as THREE from 'three';
import type { GamePhase } from '../../state/ArcadeStore';
import type { SectorConfig } from '../core/SectorConfig';
import type { SkyPiercerJet } from '../entities/SkyPiercerJet';
import {
  clamp,
  easeInOutCubic,
  easeOutCubic,
  evalCubicBezier3D,
  lerp,
  PLAYER_Z,
  _v3A,
} from '../core/MathScratch';

export const SLASH_ENTRY_DURATION = 0.58;
export const TITLE_Y = 14.2;
export const TITLE_Z = 0.8;

// 3D world X span corresponding to the crisp 2D "Jetslash" wordmark ("J" -> "h")
export const TITLE_WORDMARK_START_X = -7.0;
export const TITLE_WORDMARK_END_X = 7.4;

// Hero jet stops cleanly right past the terminal stroke of "h" (> 9.0, zero overlap/clipping)
export const PERCH_POS = new THREE.Vector3(9.8, TITLE_Y + 0.04, TITLE_Z + 0.35);

// Swoop Bezier control points from the end of "h" into active player lane (0, 0, PLAYER_Z)
const SWOOP_P0 = PERCH_POS.clone();
const SWOOP_P1 = new THREE.Vector3(11.6, 9.2, 2.8);
const SWOOP_P2 = new THREE.Vector3(3.4, 1.8, PLAYER_Z + 1.4);
const SWOOP_P3 = new THREE.Vector3(0, 0, PLAYER_Z);

/**
 * Drives the signature hero-jet horizontal slash across "Jetslash" and crisp top-planform
 * fighter silhouette perched cleanly at the end of "h".
 */
export class TitleSlashRig {
  public readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly contrailMesh: THREE.Mesh;
  private readonly contrailMat: THREE.MeshBasicMaterial;

  private attractClock = 0;
  private slashSoundFired = false;
  private slashCut01 = 0;
  private titleXScale = 1;

  constructor(scene: THREE.Scene) {
    this.root.position.set(0, TITLE_Y, TITLE_Z);

    const beamGeo = new THREE.PlaneGeometry(1, 0.09);
    this.geometries.push(beamGeo);

    this.contrailMat = new THREE.MeshBasicMaterial({
      color: '#7DD3FC',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(this.contrailMat);

    this.contrailMesh = new THREE.Mesh(beamGeo, this.contrailMat);
    this.contrailMesh.position.set(0, -0.02, 0.25);
    this.contrailMesh.visible = false;
    this.root.add(this.contrailMesh);

    scene.add(this.root);
  }

  public setSector(sector: SectorConfig): void {
    this.contrailMat.color.set(sector.jet.contrailHex);
  }

  public setViewportAspect(aspect: number): void {
    this.titleXScale = clamp((aspect / 0.75) * 0.94, 0.56, 1);
  }

  public getTitleXScale(): number {
    return this.titleXScale;
  }

  public resetSlashSequence(): void {
    this.attractClock = 0;
    this.slashSoundFired = false;
    this.slashCut01 = 0;
    this.root.visible = true;
    this.root.position.set(0, TITLE_Y, TITLE_Z);
    this.contrailMesh.visible = false;
  }

  public getSlashCut01(): number {
    return this.slashCut01;
  }

  public consumeSlashTriggerFlag(): boolean {
    if (!this.slashSoundFired && this.attractClock > 0.01) {
      this.slashSoundFired = true;
      return true;
    }
    return false;
  }

  public update(params: {
    dt: number;
    phase: GamePhase;
    launchProgress01: number;
    heroJet: SkyPiercerJet;
  }): void {
    const { dt, phase, launchProgress01, heroJet } = params;

    if (phase === 'PLAYING' || phase === 'SCORE_CARD') {
      this.root.visible = false;
      heroJet.root.scale.setScalar(1);
      return;
    }

    this.root.visible = true;
    this.attractClock += dt;

    if (phase === 'ATTRACT') {
      const slashT = clamp(this.attractClock / SLASH_ENTRY_DURATION, 0, 1);
      const eased = easeOutCubic(slashT);

      // Start immediately visible near the left edge of "J" so load is never empty
      const jetWorldX = lerp(-11.4 * this.titleXScale, PERCH_POS.x * this.titleXScale, eased);
      const idleHoverY =
        slashT >= 1 ? Math.sin((this.attractClock - SLASH_ENTRY_DURATION) * 2.8) * 0.1 : 0;

      heroJet.root.position.set(jetWorldX, PERCH_POS.y + idleHoverY, PERCH_POS.z);
      heroJet.root.scale.set(1.08 * this.titleXScale, 1.08, 1.08);

      // Track nose tip progress [0..1] across the 2D wordmark span
      const wordmarkStartX = TITLE_WORDMARK_START_X * this.titleXScale;
      const wordmarkEndX = TITLE_WORDMARK_END_X * this.titleXScale;
      const noseX = jetWorldX + 2.1 * this.titleXScale;
      this.slashCut01 = clamp(
        (noseX - wordmarkStartX) / (wordmarkEndX - wordmarkStartX),
        0,
        1,
      );

      // Use 'YXZ' Euler order so yaw=-90° points the nose strictly right (+X) in screen space
      // while roll=-62°..-64° presents the full unmistakable top fighter planform (nose, canopy, delta wings, tailfins)
      // directly toward the camera with zero foreshortening or awkward belly angle!
      heroJet.bodyRig.rotation.order = 'YXZ';
      heroJet.bodyRig.position.set(0, 0, 0);

      if (slashT < 1) {
        heroJet.bodyRig.rotation.set(
          THREE.MathUtils.degToRad(2),
          -Math.PI / 2,
          THREE.MathUtils.degToRad(-62),
        );
        heroJet.setThrustBoost(2.4);
      } else {
        const settleT = clamp((this.attractClock - SLASH_ENTRY_DURATION) / 0.35, 0, 1);
        const settleEase = easeOutCubic(settleT);
        const climbPitch = lerp(
          THREE.MathUtils.degToRad(2),
          THREE.MathUtils.degToRad(8),
          settleEase,
        );
        const bankRoll =
          lerp(THREE.MathUtils.degToRad(-62), THREE.MathUtils.degToRad(-64), settleEase) +
          Math.sin(this.attractClock * 2.1) * 0.04;

        heroJet.bodyRig.rotation.set(climbPitch, -Math.PI / 2, bankRoll);
        heroJet.setThrustBoost(1.35 + Math.sin(this.attractClock * 20) * 0.14);
      }

      const wakeStart = (TITLE_WORDMARK_START_X - 0.8) * this.titleXScale;
      const wakeEnd = clamp(
        jetWorldX - 1.5 * this.titleXScale,
        wakeStart,
        (TITLE_WORDMARK_END_X + 0.35) * this.titleXScale,
      );
      const span = wakeEnd - wakeStart;
      const postFade =
        slashT < 1 ? 1 : 1 - clamp((this.attractClock - SLASH_ENTRY_DURATION) / 0.75, 0, 1);

      if (span > 0.25 && postFade > 0.02) {
        this.contrailMesh.visible = true;
        this.contrailMesh.scale.x = span;
        this.contrailMesh.position.x = wakeStart + span * 0.5;
        this.contrailMat.opacity = 0.7 * postFade;
      } else {
        this.contrailMesh.visible = false;
      }
    } else if (phase === 'LAUNCHING') {
      this.slashCut01 = 1;
      this.contrailMesh.visible = false;

      const u = easeInOutCubic(launchProgress01);
      const swoopScale = lerp(1.08, 1.0, u);
      heroJet.root.scale.set(swoopScale * this.titleXScale, swoopScale, swoopScale);
      evalCubicBezier3D(_v3A, SWOOP_P0, SWOOP_P1, SWOOP_P2, SWOOP_P3, u);
      _v3A.x *= this.titleXScale;
      heroJet.root.position.copy(_v3A);
      heroJet.x = _v3A.x;
      heroJet.z = _v3A.z;

      heroJet.bodyRig.rotation.order = 'YXZ';
      const yaw = lerp(-Math.PI / 2, 0, easeOutCubic(launchProgress01));
      const barrelRoll = lerp(THREE.MathUtils.degToRad(-64), 0, u) + (1 - u) * Math.PI * 2;
      const divePitch = Math.sin(launchProgress01 * Math.PI) * THREE.MathUtils.degToRad(-24);
      heroJet.bodyRig.position.set(0, 0, 0);
      heroJet.bodyRig.rotation.set(divePitch, yaw, barrelRoll);
      heroJet.setThrustBoost(2.6 - u * 1.4);
    }
  }

  public dispose(): void {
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
