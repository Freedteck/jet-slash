import * as THREE from 'three';
import { clamp, damp, PLAYER_Z } from '../core/MathScratch';
import {
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  type SectorConfig,
} from '../core/SectorConfig';

export const PLAYER_CORE_HIT_RADIUS = 0.72;
export const PLAYER_VISUAL_HALF_SPAN = 1.72;
const MAX_BANK_ROLL_RAD = THREE.MathUtils.degToRad(32);

function mirrorExtrudeX(source: THREE.BufferGeometry): THREE.BufferGeometry {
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

export interface JetWeaponVisualState {
  overclock01: number;
  spreadTier: 0 | 1 | 2; // 0 = single, 1 = double, 2 = multi-thread
  payload01: number;
  refactor01: number;
  shieldCharges: number; // 0, 1, or 2
}

/**
 * Crisp High-Contrast "Sky-Piercer" Arcade Interceptor:
 * - Elongated needle nose, swept white delta wings, bold dark-navy chine/tail contrast,
 *   swept trapezoidal twin tailfins, and blazing twin afterburners.
 * - Unmistakable horizontal halo + geodesic energy aura when Shield (Firewall) is active.
 */
export class SkyPiercerJet {
  public readonly root = new THREE.Group();
  public readonly bodyRig = new THREE.Group();
  private readonly classicHullGroup = new THREE.Group();
  private readonly orbitalHullGroup = new THREE.Group();
  private readonly nebulaHullGroup = new THREE.Group();

  public x = 0;
  public z = PLAYER_Z;
  public invulnerableTimer = 0;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly hullMat: THREE.MeshStandardMaterial;
  private readonly darkTrimMat: THREE.MeshStandardMaterial;
  private readonly wingPanelMat: THREE.MeshStandardMaterial;
  private readonly canopyMat: THREE.MeshStandardMaterial;
  private readonly canopyCoreMat: THREE.MeshBasicMaterial;
  private readonly cyanAccentMat: THREE.MeshStandardMaterial;
  private readonly burnerOuterMat: THREE.MeshBasicMaterial;
  private readonly burnerMidMat: THREE.MeshBasicMaterial;
  private readonly burnerCoreMat: THREE.MeshBasicMaterial;
  private readonly burnerLeft: THREE.Group;
  private readonly burnerRight: THREE.Group;
  private baseHullEmissiveHex = 0x38bdf8;
  private baseHullEmissiveIntensity = 0.14;

  // High-Visibility Shield Aura (2 charges = dual concentric halo + geodesic dome)
  private readonly shieldGroup = new THREE.Group();
  private readonly shieldShellMat: THREE.MeshBasicMaterial;
  private readonly shieldWireMat: THREE.LineBasicMaterial;
  private readonly shieldOuterRingMat: THREE.MeshBasicMaterial;
  private readonly shieldInnerRing: THREE.Mesh;
  private readonly shieldInnerRingMat: THREE.MeshBasicMaterial;
  private readonly shieldDiscMat: THREE.MeshBasicMaterial;
  private shieldFlashTimer = 0;

  // Diegetic Wing-Flank Power-Up Attachments
  private readonly overclockVents: THREE.Mesh;
  private readonly overclockMat: THREE.MeshBasicMaterial;
  private readonly spreadNodes: THREE.Group;
  private readonly payloadPods: THREE.Group;
  private readonly refactorPrism: THREE.Mesh;

  private currentRollRad = 0;
  private animClock = 0;
  private thrustBoost = 1;

  constructor() {
    this.classicHullGroup.name = 'jet-hull-stratosphere';
    this.orbitalHullGroup.name = 'jet-hull-orbital';
    this.nebulaHullGroup.name = 'jet-hull-nebula';
    this.root.add(this.bodyRig);
    this.bodyRig.add(this.classicHullGroup, this.orbitalHullGroup, this.nebulaHullGroup);

    this.hullMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#38BDF8',
      emissiveIntensity: 0.14,
      flatShading: true,
      roughness: 0.22,
      metalness: 0.18,
      fog: false,
    });

    this.darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#0A192F',
      emissive: '#040B18',
      emissiveIntensity: 0.32,
      flatShading: true,
      roughness: 0.36,
      metalness: 0.58,
      fog: false,
    });

    this.wingPanelMat = new THREE.MeshStandardMaterial({
      color: '#0A192F',
      emissive: '#040B18',
      emissiveIntensity: 0.36,
      flatShading: true,
      roughness: 0.3,
      metalness: 0.5,
      fog: false,
    });

    this.canopyMat = new THREE.MeshStandardMaterial({
      color: '#0284C7',
      emissive: '#00AEEF',
      emissiveIntensity: 0.65,
      flatShading: true,
      roughness: 0.1,
      metalness: 0.82,
      fog: false,
    });

    this.canopyCoreMat = new THREE.MeshBasicMaterial({
      color: '#E0F2FE',
      fog: false,
    });

    this.cyanAccentMat = new THREE.MeshStandardMaterial({
      color: '#00C8FF',
      emissive: '#00AEEF',
      emissiveIntensity: 0.95,
      flatShading: true,
      roughness: 0.2,
      metalness: 0.3,
      fog: false,
    });

    this.burnerOuterMat = new THREE.MeshBasicMaterial({
      color: '#00D8FF',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.burnerMidMat = new THREE.MeshBasicMaterial({
      color: '#FBBF24',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.burnerCoreMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      fog: false,
    });

    this.materials.push(
      this.hullMat,
      this.darkTrimMat,
      this.wingPanelMat,
      this.canopyMat,
      this.canopyCoreMat,
      this.cyanAccentMat,
      this.burnerOuterMat,
      this.burnerMidMat,
      this.burnerCoreMat,
    );

    // Sleek elongated needle nose cone + fuselage spine (pointing toward -Z)
    const noseGeo = new THREE.ConeGeometry(0.42, 2.65, 4);
    noseGeo.rotateX(-Math.PI / 2);
    noseGeo.rotateZ(Math.PI / 4);
    noseGeo.translate(0, 0.04, -1.42);

    const spineGeo = new THREE.BoxGeometry(0.68, 0.34, 2.3);
    spineGeo.translate(0, 0.04, 0.18);

    // Dark navy belly/chine plate for bold silhouette outline against bright sky & clouds
    const chineShape = new THREE.Shape();
    chineShape.moveTo(0, -2.55);
    chineShape.lineTo(1.82, 0.68);
    chineShape.lineTo(1.82, 1.24);
    chineShape.lineTo(0.42, 1.32);
    chineShape.lineTo(-0.42, 1.32);
    chineShape.lineTo(-1.82, 1.24);
    chineShape.lineTo(-1.82, 0.68);
    chineShape.closePath();

    const chineGeo = new THREE.ExtrudeGeometry(chineShape, {
      depth: 0.06,
      bevelEnabled: false,
    });
    chineGeo.rotateX(Math.PI / 2);
    chineGeo.translate(0, -0.02, 0);

    const canopyFrameGeo = new THREE.ConeGeometry(0.32, 1.62, 4);
    canopyFrameGeo.rotateX(-Math.PI / 2);
    canopyFrameGeo.rotateZ(Math.PI / 4);
    canopyFrameGeo.scale(0.86, 0.56, 1);
    canopyFrameGeo.translate(0, 0.2, -0.5);

    const canopyGeo = new THREE.ConeGeometry(0.28, 1.42, 4);
    canopyGeo.rotateX(-Math.PI / 2);
    canopyGeo.rotateZ(Math.PI / 4);
    canopyGeo.scale(0.8, 0.68, 1);
    canopyGeo.translate(0, 0.25, -0.54);

    const canopyInnerGeo = new THREE.ConeGeometry(0.15, 0.78, 4);
    canopyInnerGeo.rotateX(-Math.PI / 2);
    canopyInnerGeo.rotateZ(Math.PI / 4);
    canopyInnerGeo.scale(0.75, 0.55, 1);
    canopyInnerGeo.translate(0, 0.29, -0.68);

    // Crisp Swept Delta Main Wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.28, -0.98);
    wingShape.lineTo(PLAYER_VISUAL_HALF_SPAN, 0.62);
    wingShape.lineTo(PLAYER_VISUAL_HALF_SPAN, 1.14);
    wingShape.lineTo(0.32, 0.96);
    wingShape.closePath();

    const wingExtrude = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.09,
      bevelEnabled: false,
    });
    wingExtrude.rotateX(Math.PI / 2);
    wingExtrude.translate(0, 0.06, 0);

    const wingMirror = mirrorExtrudeX(wingExtrude);

    // Crisp Swept Wing-Root Contrast Chevron Strips (keeps bright white wings razor-sharp)
    const wingPanelShape = new THREE.Shape();
    wingPanelShape.moveTo(0.38, -0.55);
    wingPanelShape.lineTo(1.28, 0.52);
    wingPanelShape.lineTo(1.12, 0.78);
    wingPanelShape.lineTo(0.38, 0.42);
    wingPanelShape.closePath();

    const wingPanelR = new THREE.ExtrudeGeometry(wingPanelShape, { depth: 0.025, bevelEnabled: false });
    wingPanelR.rotateX(Math.PI / 2);
    wingPanelR.translate(0, 0.082, 0);
    const wingPanelL = mirrorExtrudeX(wingPanelR);

    const dorsalSpineGeo = new THREE.BoxGeometry(0.14, 0.08, 1.45);
    dorsalSpineGeo.translate(0, 0.23, 0.42);

    // Swept Forward Canards
    const canardShape = new THREE.Shape();
    canardShape.moveTo(0.2, -1.35);
    canardShape.lineTo(0.78, -0.82);
    canardShape.lineTo(0.78, -0.62);
    canardShape.lineTo(0.22, -0.78);
    canardShape.closePath();

    const canardR = new THREE.ExtrudeGeometry(canardShape, { depth: 0.05, bevelEnabled: false });
    canardR.rotateX(Math.PI / 2);
    canardR.translate(0, 0.05, 0);
    const canardL = mirrorExtrudeX(canardR);

    // Sleek Swept-Back Trapezoidal Vertical Tail Stabilizers (zero boxy rectangles!)
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(-0.88, 0);
    tailShape.lineTo(-1.18, 0.62);
    tailShape.lineTo(-0.62, 0.62);
    tailShape.closePath();

    const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.07, bevelEnabled: false });
    tailGeo.rotateY(Math.PI / 2);

    // Cyan Wingtip Strakes
    const tipGeo = new THREE.BoxGeometry(0.12, 0.12, 0.98);

    // Twin Engine Nacelles
    const nacelleGeo = new THREE.CylinderGeometry(0.19, 0.22, 0.9, 6);
    nacelleGeo.rotateX(Math.PI / 2);

    this.geometries.push(
      noseGeo,
      spineGeo,
      chineGeo,
      canopyFrameGeo,
      canopyGeo,
      canopyInnerGeo,
      wingExtrude,
      wingMirror,
      wingPanelR,
      wingPanelL,
      dorsalSpineGeo,
      canardR,
      canardL,
      tailGeo,
      tipGeo,
      nacelleGeo,
    );

    const noseMesh = new THREE.Mesh(noseGeo, this.hullMat);
    const spineMesh = new THREE.Mesh(spineGeo, this.hullMat);
    const chineMesh = new THREE.Mesh(chineGeo, this.darkTrimMat);
    const canopyFrameMesh = new THREE.Mesh(canopyFrameGeo, this.darkTrimMat);
    const canopyMesh = new THREE.Mesh(canopyGeo, this.canopyMat);
    const canopyInnerMesh = new THREE.Mesh(canopyInnerGeo, this.canopyCoreMat);
    const rightWing = new THREE.Mesh(wingExtrude, this.hullMat);
    const leftWing = new THREE.Mesh(wingMirror, this.hullMat);
    const rightWingPanel = new THREE.Mesh(wingPanelR, this.wingPanelMat);
    const leftWingPanel = new THREE.Mesh(wingPanelL, this.wingPanelMat);
    const dorsalSpineMesh = new THREE.Mesh(dorsalSpineGeo, this.cyanAccentMat);
    const rightCanard = new THREE.Mesh(canardR, this.cyanAccentMat);
    const leftCanard = new THREE.Mesh(canardL, this.cyanAccentMat);

    const leftTail = new THREE.Mesh(tailGeo, this.darkTrimMat);
    leftTail.position.set(-0.44, 0.14, 0.35);
    leftTail.rotation.z = 0.32;

    const rightTail = new THREE.Mesh(tailGeo, this.darkTrimMat);
    rightTail.position.set(0.38, 0.14, 0.35);
    rightTail.rotation.z = -0.32;

    const leftNacelle = new THREE.Mesh(nacelleGeo, this.darkTrimMat);
    leftNacelle.position.set(-0.27, 0.03, 0.95);
    const rightNacelle = new THREE.Mesh(nacelleGeo, this.darkTrimMat);
    rightNacelle.position.set(0.27, 0.03, 0.95);

    const leftTip = new THREE.Mesh(tipGeo, this.cyanAccentMat);
    leftTip.position.set(-PLAYER_VISUAL_HALF_SPAN, 0.05, 0.88);
    const rightTip = new THREE.Mesh(tipGeo, this.cyanAccentMat);
    rightTip.position.set(PLAYER_VISUAL_HALF_SPAN, 0.05, 0.88);

    this.classicHullGroup.add(
      chineMesh,
      noseMesh,
      spineMesh,
      canopyFrameMesh,
      canopyMesh,
      canopyInnerMesh,
      rightWing,
      leftWing,
      rightWingPanel,
      leftWingPanel,
      dorsalSpineMesh,
      rightCanard,
      leftCanard,
      leftNacelle,
      rightNacelle,
      leftTail,
      rightTail,
      leftTip,
      rightTip,
    );

    // Hotter Multi-Stage Twin Afterburner Cones + Glowing Nozzle Lip
    const nozzleLipGeo = new THREE.TorusGeometry(0.18, 0.04, 6, 12);
    const outerConeGeo = new THREE.ConeGeometry(0.26, 2.05, 8);
    outerConeGeo.rotateX(Math.PI / 2);
    outerConeGeo.translate(0, 0, 1.02);

    const midConeGeo = new THREE.ConeGeometry(0.17, 1.38, 8);
    midConeGeo.rotateX(Math.PI / 2);
    midConeGeo.translate(0, 0, 0.69);

    const coreConeGeo = new THREE.ConeGeometry(0.11, 0.96, 6);
    coreConeGeo.rotateX(Math.PI / 2);
    coreConeGeo.translate(0, 0, 0.48);
    this.geometries.push(nozzleLipGeo, outerConeGeo, midConeGeo, coreConeGeo);

    this.burnerLeft = new THREE.Group();
    this.burnerLeft.position.set(-0.27, 0.03, 1.36);
    this.burnerLeft.add(
      new THREE.Mesh(nozzleLipGeo, this.burnerMidMat),
      new THREE.Mesh(outerConeGeo, this.burnerOuterMat),
      new THREE.Mesh(midConeGeo, this.burnerMidMat),
      new THREE.Mesh(coreConeGeo, this.burnerCoreMat),
    );

    this.burnerRight = new THREE.Group();
    this.burnerRight.position.set(0.27, 0.03, 1.36);
    this.burnerRight.add(
      new THREE.Mesh(nozzleLipGeo, this.burnerMidMat),
      new THREE.Mesh(outerConeGeo, this.burnerOuterMat),
      new THREE.Mesh(midConeGeo, this.burnerMidMat),
      new THREE.Mesh(coreConeGeo, this.burnerCoreMat),
    );
    this.bodyRig.add(this.burnerLeft, this.burnerRight);

    // Alternate silhouettes share this rig's controller, materials, and engine flames.
    const orbitalSpineGeo = new THREE.BoxGeometry(0.62, 0.36, 3.25);
    orbitalSpineGeo.translate(0, 0.08, -0.12);
    const orbitalWingShape = new THREE.Shape();
    orbitalWingShape.moveTo(0.28, -1.45);
    orbitalWingShape.lineTo(1.95, -0.92);
    orbitalWingShape.lineTo(1.72, 0.78);
    orbitalWingShape.lineTo(0.34, 1.12);
    orbitalWingShape.closePath();
    const orbitalWingGeo = new THREE.ExtrudeGeometry(orbitalWingShape, { depth: 0.12, bevelEnabled: false });
    orbitalWingGeo.rotateX(Math.PI / 2);
    orbitalWingGeo.translate(0, 0.05, 0);
    const orbitalWingMirror = mirrorExtrudeX(orbitalWingGeo);
    const orbitalBoomGeo = new THREE.BoxGeometry(0.2, 0.3, 2.35);
    const orbitalNacelleGeo = new THREE.CylinderGeometry(0.22, 0.28, 1.7, 8);
    orbitalNacelleGeo.rotateX(Math.PI / 2);
    const orbitalNacelleL = new THREE.Mesh(orbitalNacelleGeo, this.cyanAccentMat);
    orbitalNacelleL.position.set(-0.88, 0.02, 0.8);
    const orbitalNacelleR = new THREE.Mesh(orbitalNacelleGeo, this.cyanAccentMat);
    orbitalNacelleR.position.set(0.88, 0.02, 0.8);
    const orbitalBoomL = new THREE.Mesh(orbitalBoomGeo, this.darkTrimMat);
    orbitalBoomL.position.set(-0.86, 0.1, 0.42);
    const orbitalBoomR = new THREE.Mesh(orbitalBoomGeo, this.darkTrimMat);
    orbitalBoomR.position.set(0.86, 0.1, 0.42);
    this.geometries.push(orbitalSpineGeo, orbitalWingGeo, orbitalWingMirror, orbitalBoomGeo, orbitalNacelleGeo);
    this.orbitalHullGroup.add(
      new THREE.Mesh(orbitalSpineGeo, this.hullMat),
      new THREE.Mesh(orbitalWingGeo, this.hullMat),
      new THREE.Mesh(orbitalWingMirror, this.hullMat),
      orbitalBoomL,
      orbitalBoomR,
      orbitalNacelleL,
      orbitalNacelleR,
      new THREE.Mesh(canopyGeo, this.canopyMat),
      new THREE.Mesh(canopyInnerGeo, this.canopyCoreMat),
    );

    const nebulaHullGeo = new THREE.BoxGeometry(1.18, 0.58, 3.15);
    nebulaHullGeo.translate(0, 0.08, -0.05);
    const nebulaWingShape = new THREE.Shape();
    nebulaWingShape.moveTo(0.44, -1.18);
    nebulaWingShape.lineTo(2.48, -0.52);
    nebulaWingShape.lineTo(2.32, 1.28);
    nebulaWingShape.lineTo(0.46, 1.08);
    nebulaWingShape.closePath();
    const nebulaWingGeo = new THREE.ExtrudeGeometry(nebulaWingShape, { depth: 0.2, bevelEnabled: false });
    nebulaWingGeo.rotateX(Math.PI / 2);
    nebulaWingGeo.translate(0, 0.04, 0);
    const nebulaWingMirror = mirrorExtrudeX(nebulaWingGeo);
    const dorsalFinGeo = new THREE.ConeGeometry(0.38, 1.25, 4);
    dorsalFinGeo.rotateX(Math.PI / 2);
    const nebulaPodGeo = new THREE.BoxGeometry(0.62, 0.58, 1.35);
    this.geometries.push(nebulaHullGeo, nebulaWingGeo, nebulaWingMirror, dorsalFinGeo, nebulaPodGeo);
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(nebulaPodGeo, this.darkTrimMat);
      pod.position.set(side * 1.86, 0.08, 0.5);
      const fin = new THREE.Mesh(dorsalFinGeo, this.cyanAccentMat);
      fin.position.set(side * 0.72, 0.28, 0.48);
      fin.rotation.z = side * -0.18;
      this.nebulaHullGroup.add(pod, fin);
    }
    this.nebulaHullGroup.add(
      new THREE.Mesh(nebulaHullGeo, this.hullMat),
      new THREE.Mesh(nebulaWingGeo, this.hullMat),
      new THREE.Mesh(nebulaWingMirror, this.hullMat),
      new THREE.Mesh(canopyGeo, this.canopyMat),
      new THREE.Mesh(canopyInnerGeo, this.canopyCoreMat),
    );

    // Diegetic Weapon Upgrade Attachments
    const ventGeo = new THREE.BoxGeometry(2.2, 0.09, 0.24);
    this.geometries.push(ventGeo);
    this.overclockMat = new THREE.MeshBasicMaterial({
      color: '#FDE047',
      transparent: true,
      opacity: 0.92,
    });
    this.materials.push(this.overclockMat);
    this.overclockVents = new THREE.Mesh(ventGeo, this.overclockMat);
    this.overclockVents.position.set(0, 0.13, 0.35);
    this.overclockVents.visible = false;
    this.bodyRig.add(this.overclockVents);

    const nodeGeo = new THREE.OctahedronGeometry(0.2, 0);
    const spreadMat = new THREE.MeshBasicMaterial({ color: '#2DD4BF' });
    this.geometries.push(nodeGeo);
    this.materials.push(spreadMat);
    this.spreadNodes = new THREE.Group();
    const spreadL = new THREE.Mesh(nodeGeo, spreadMat);
    spreadL.position.set(-1.22, 0.08, 0.12);
    const spreadR = new THREE.Mesh(nodeGeo, spreadMat);
    spreadR.position.set(1.22, 0.08, 0.12);
    this.spreadNodes.add(spreadL, spreadR);
    this.spreadNodes.visible = false;
    this.bodyRig.add(this.spreadNodes);

    const podGeo = new THREE.BoxGeometry(0.24, 0.22, 0.88);
    const podMat = new THREE.MeshBasicMaterial({ color: '#FF8800' });
    this.geometries.push(podGeo);
    this.materials.push(podMat);
    this.payloadPods = new THREE.Group();
    const podL = new THREE.Mesh(podGeo, podMat);
    podL.position.set(-0.92, -0.1, 0.32);
    const podR = new THREE.Mesh(podGeo, podMat);
    podR.position.set(0.92, -0.1, 0.32);
    this.payloadPods.add(podL, podR);
    this.payloadPods.visible = false;
    this.bodyRig.add(this.payloadPods);

    const prismGeo = new THREE.OctahedronGeometry(0.28, 0);
    const prismMat = new THREE.MeshBasicMaterial({ color: '#E879F9' });
    this.geometries.push(prismGeo);
    this.materials.push(prismMat);
    this.refactorPrism = new THREE.Mesh(prismGeo, prismMat);
    this.refactorPrism.position.set(0, 0.06, -2.65);
    this.refactorPrism.visible = false;
    this.bodyRig.add(this.refactorPrism);

    // Unmistakable Shield Aura: Horizontal Glowing Halo Rings + Geodesic Energy Dome
    const domeGeo = new THREE.IcosahedronGeometry(2.35, 1);
    const domeEdges = new THREE.EdgesGeometry(domeGeo);
    const outerHaloGeo = new THREE.RingGeometry(2.22, 2.58, 36);
    outerHaloGeo.rotateX(-Math.PI / 2);
    const innerHaloGeo = new THREE.RingGeometry(1.78, 2.02, 36);
    innerHaloGeo.rotateX(-Math.PI / 2);
    const auraDiscGeo = new THREE.CircleGeometry(2.45, 36);
    auraDiscGeo.rotateX(-Math.PI / 2);

    this.geometries.push(domeGeo, domeEdges, outerHaloGeo, innerHaloGeo, auraDiscGeo);

    this.shieldShellMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.shieldWireMat = new THREE.LineBasicMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    this.shieldOuterRingMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.shieldInnerRingMat = new THREE.MeshBasicMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.shieldDiscMat = new THREE.MeshBasicMaterial({
      color: '#00AEEF',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.materials.push(
      this.shieldShellMat,
      this.shieldWireMat,
      this.shieldOuterRingMat,
      this.shieldInnerRingMat,
      this.shieldDiscMat,
    );

    const outerRingMesh = new THREE.Mesh(outerHaloGeo, this.shieldOuterRingMat);
    outerRingMesh.position.y = 0.04;
    this.shieldInnerRing = new THREE.Mesh(innerHaloGeo, this.shieldInnerRingMat);
    this.shieldInnerRing.position.y = 0.06;
    const discMesh = new THREE.Mesh(auraDiscGeo, this.shieldDiscMat);
    discMesh.position.y = -0.02;

    const geodesicGroup = new THREE.Group();
    geodesicGroup.scale.set(1, 0.58, 1);
    geodesicGroup.add(
      new THREE.Mesh(domeGeo, this.shieldShellMat),
      new THREE.LineSegments(domeEdges, this.shieldWireMat),
    );

    this.shieldGroup.add(discMesh, outerRingMesh, this.shieldInnerRing, geodesicGroup);
    this.shieldGroup.visible = false;
    this.root.add(this.shieldGroup);

    this.setSector(getSectorConfig(DEFAULT_SECTOR_ID));
    this.syncRootPosition();
  }

  public setSector(sector: SectorConfig): void {
    const j = sector.jet;
    this.classicHullGroup.visible = sector.id === 'STRATOSPHERE';
    this.orbitalHullGroup.visible = sector.id === 'ORBITAL';
    this.nebulaHullGroup.visible = sector.id === 'NEBULA';
    const engineSpan = sector.id === 'STRATOSPHERE' ? 0.27 : sector.id === 'ORBITAL' ? 0.88 : 0.96;
    this.burnerLeft.position.x = -engineSpan;
    this.burnerRight.position.x = engineSpan;
    this.hullMat.color.set(j.hullHex);
    this.hullMat.emissive.set(j.hullEmissiveHex);
    this.baseHullEmissiveHex = this.hullMat.emissive.getHex();
    this.baseHullEmissiveIntensity = j.hullEmissiveIntensity;
    this.hullMat.emissiveIntensity = j.hullEmissiveIntensity;
    this.hullMat.roughness = j.hullRoughness;
    this.hullMat.metalness = j.hullMetalness;

    this.darkTrimMat.color.set(j.trimHex);
    this.darkTrimMat.emissive.set(j.trimEmissiveHex);

    this.wingPanelMat.color.set(j.wingPanelHex);
    this.wingPanelMat.emissive.set(j.wingPanelHex);
    this.wingPanelMat.emissiveIntensity = sector.id === 'STRATOSPHERE' ? 0.32 : 0.65;

    this.cyanAccentMat.color.set(j.accentHex);
    this.cyanAccentMat.emissive.set(j.accentEmissiveHex);

    this.canopyMat.color.set(j.canopyHex);
    this.canopyMat.emissive.set(j.canopyEmissiveHex);
    this.canopyCoreMat.color.set(j.canopyCoreHex);

    this.burnerOuterMat.color.set(j.burnerOuterHex);
    this.burnerMidMat.color.set(j.burnerMidHex);
  }

  public setLogicalPosition(x: number, z = PLAYER_Z): void {
    this.x = x;
    this.z = z;
    this.syncRootPosition();
  }

  public setThrustBoost(boost: number): void {
    this.thrustBoost = clamp(boost, 0.5, 2.8);
  }

  public triggerShieldImpactFlash(): void {
    this.shieldFlashTimer = 0.36;
  }

  public updateBurnerFlicker(dt: number): void {
    this.animClock += dt;
    const flicker = (1.06 + Math.sin(this.animClock * 52) * 0.18) * this.thrustBoost;
    const pulseW = 1.04 + Math.sin(this.animClock * 38) * 0.08;
    this.burnerLeft.scale.set(pulseW, pulseW, flicker);
    this.burnerRight.scale.set(pulseW, pulseW, flicker);
  }

  private syncRootPosition(): void {
    this.root.position.set(this.x, 0, this.z);
  }

  public updateVisuals(
    dt: number,
    velXNorm: number,
    weapons?: JetWeaponVisualState,
  ): void {
    this.animClock += dt;
    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    }
    if (this.shieldFlashTimer > 0) {
      this.shieldFlashTimer = Math.max(0, this.shieldFlashTimer - dt);
    }

    this.bodyRig.rotation.order = 'XYZ';
    const targetRoll = clamp(-velXNorm * MAX_BANK_ROLL_RAD, -MAX_BANK_ROLL_RAD, MAX_BANK_ROLL_RAD);
    this.currentRollRad = damp(this.currentRollRad, targetRoll, 14, dt);

    const hoverBob = Math.sin(this.animClock * 4.2) * 0.08;
    this.bodyRig.position.y = hoverBob;
    this.bodyRig.rotation.set(Math.abs(velXNorm) * -0.05, velXNorm * -0.08, this.currentRollRad);

    // Hot twin afterburner plasma flicker
    const flicker = (1.06 + Math.sin(this.animClock * 52) * 0.18) * this.thrustBoost;
    const pulseW = 1.04 + Math.sin(this.animClock * 38) * 0.08;
    this.burnerLeft.scale.set(pulseW, pulseW, flicker);
    this.burnerRight.scale.set(pulseW, pulseW, flicker);

    // Unshielded damage hull flash
    if (this.invulnerableTimer > 0 && this.shieldFlashTimer <= 0) {
      const flashOn = Math.floor(this.invulnerableTimer * 26) % 2 === 0;
      this.hullMat.emissive.setHex(flashOn ? 0xff1e56 : this.baseHullEmissiveHex);
      this.hullMat.emissiveIntensity = flashOn ? 1.15 : this.baseHullEmissiveIntensity;
      this.bodyRig.visible = Math.floor(this.invulnerableTimer * 30) % 4 !== 0;
    } else {
      this.hullMat.emissive.setHex(this.baseHullEmissiveHex);
      this.hullMat.emissiveIntensity = this.baseHullEmissiveIntensity;
      this.bodyRig.visible = true;
    }

    // Diegetic power-up attachments & high-visibility Shield Aura
    if (weapons) {
      this.overclockVents.visible = weapons.overclock01 > 0;
      if (this.overclockVents.visible) {
        this.overclockMat.opacity = 0.6 + Math.sin(this.animClock * 30) * 0.35;
      }
      this.spreadNodes.visible = weapons.spreadTier > 0;
      if (this.spreadNodes.visible) {
        this.spreadNodes.rotation.z = this.animClock * (weapons.spreadTier === 2 ? 5.5 : 2.8);
      }
      this.payloadPods.visible = weapons.payload01 > 0;
      this.refactorPrism.visible = weapons.refactor01 > 0;
      if (this.refactorPrism.visible) {
        this.refactorPrism.rotation.z = -this.animClock * 8;
        const s = 1 + Math.sin(this.animClock * 22) * 0.22;
        this.refactorPrism.scale.setScalar(s);
      }

      if (weapons.shieldCharges > 0 || this.shieldFlashTimer > 0) {
        this.shieldGroup.visible = true;
        this.shieldGroup.rotation.y = this.animClock * 1.15;
        const flash01 = clamp(this.shieldFlashTimer / 0.36, 0, 1);
        const twoCharge = weapons.shieldCharges >= 2;
        const pulse = 0.5 + 0.5 * Math.sin(this.animClock * 10);

        this.shieldInnerRing.visible = twoCharge || flash01 > 0;
        this.shieldGroup.scale.setScalar(1 + flash01 * 0.22);
        this.shieldOuterRingMat.color.setHex(flash01 > 0.2 ? 0xffffff : 0x38bdf8);
        this.shieldOuterRingMat.opacity = clamp(
          (twoCharge ? 0.88 : 0.58 + pulse * 0.26) + flash01 * 0.4,
          0,
          1,
        );
        this.shieldInnerRingMat.opacity = twoCharge ? 0.78 : flash01 * 0.9;
        this.shieldShellMat.opacity = (twoCharge ? 0.28 : 0.16 + pulse * 0.08) + flash01 * 0.35;
        this.shieldWireMat.opacity = (twoCharge ? 0.92 : 0.65) + flash01 * 0.3;
        this.shieldDiscMat.opacity = (twoCharge ? 0.2 : 0.11) + flash01 * 0.25;
      } else {
        this.shieldGroup.visible = false;
      }
    } else {
      this.overclockVents.visible = false;
      this.spreadNodes.visible = false;
      this.payloadPods.visible = false;
      this.refactorPrism.visible = false;
      this.shieldGroup.visible = false;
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
