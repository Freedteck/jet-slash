import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/MathScratch';
import {
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  SECTORS,
  type SectorConfig,
  type SectorId,
  type SkyActPalette,
} from '../core/SectorConfig';

const CLOUD_PUFF_COUNT = 36;
const SPEED_STREAK_COUNT = 84;
const STAR_COUNT = 220;

interface ParsedActColors {
  zenith: THREE.Color;
  upper: THREE.Color;
  horizon: THREE.Color;
  midDeck: THREE.Color;
  deepAbyss: THREE.Color;
  rimLight: THREE.Color;
  cloudTint: readonly [number, number, number];
}

interface ParsedSectorSky {
  act1: ParsedActColors;
  act2: ParsedActColors;
  act3: ParsedActColors;
  ambientSky: THREE.Color;
  ambientGround: THREE.Color;
  sunColor: THREE.Color;
}

function parseActPalette(p: SkyActPalette): ParsedActColors {
  return {
    zenith: new THREE.Color(p.zenith),
    upper: new THREE.Color(p.upper),
    horizon: new THREE.Color(p.horizon),
    midDeck: new THREE.Color(p.midDeck),
    deepAbyss: new THREE.Color(p.deepAbyss),
    rimLight: new THREE.Color(p.rimLightHex),
    cloudTint: p.cloudTint,
  };
}

const PARSED_SECTOR_SKIES: Readonly<Record<SectorId, ParsedSectorSky>> = {
  STRATOSPHERE: {
    act1: parseActPalette(SECTORS.STRATOSPHERE.sky.act1),
    act2: parseActPalette(SECTORS.STRATOSPHERE.sky.act2),
    act3: parseActPalette(SECTORS.STRATOSPHERE.sky.act3),
    ambientSky: new THREE.Color(SECTORS.STRATOSPHERE.sky.ambientSkyHex),
    ambientGround: new THREE.Color(SECTORS.STRATOSPHERE.sky.ambientGroundHex),
    sunColor: new THREE.Color(SECTORS.STRATOSPHERE.sky.sunColorHex),
  },
  ORBITAL: {
    act1: parseActPalette(SECTORS.ORBITAL.sky.act1),
    act2: parseActPalette(SECTORS.ORBITAL.sky.act2),
    act3: parseActPalette(SECTORS.ORBITAL.sky.act3),
    ambientSky: new THREE.Color(SECTORS.ORBITAL.sky.ambientSkyHex),
    ambientGround: new THREE.Color(SECTORS.ORBITAL.sky.ambientGroundHex),
    sunColor: new THREE.Color(SECTORS.ORBITAL.sky.sunColorHex),
  },
  NEBULA: {
    act1: parseActPalette(SECTORS.NEBULA.sky.act1),
    act2: parseActPalette(SECTORS.NEBULA.sky.act2),
    act3: parseActPalette(SECTORS.NEBULA.sky.act3),
    ambientSky: new THREE.Color(SECTORS.NEBULA.sky.ambientSkyHex),
    ambientGround: new THREE.Color(SECTORS.NEBULA.sky.ambientGroundHex),
    sunColor: new THREE.Color(SECTORS.NEBULA.sky.sunColorHex),
  },
};

function createStarPinpointTexture(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    const ny = (py / (size - 1)) * 2 - 1;
    for (let px = 0; px < size; px += 1) {
      const nx = (px / (size - 1)) * 2 - 1;
      const d = Math.hypot(nx, ny);
      const core = Math.max(0, 1 - d / 0.36);
      const halo = Math.max(0, 1 - d / 0.96);
      const alpha = Math.min(1, core * 0.95 + halo * halo * 0.45);
      const idx = (py * size + px) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

interface SoftCloudSprite {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  baseOpacity: number;
  speedMul: number;
}

function createSoftCloudTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);

  const lobes = [
    { cx: 0.0, cy: -0.02, rx: 0.62, ry: 0.44, weight: 0.75 },
    { cx: -0.28, cy: 0.04, rx: 0.44, ry: 0.34, weight: 0.58 },
    { cx: 0.29, cy: 0.05, rx: 0.42, ry: 0.33, weight: 0.56 },
    { cx: 0.03, cy: -0.14, rx: 0.42, ry: 0.3, weight: 0.48 },
  ];

  for (let py = 0; py < size; py += 1) {
    const ny = (py / (size - 1)) * 2 - 1;
    for (let px = 0; px < size; px += 1) {
      const nx = (px / (size - 1)) * 2 - 1;
      const radialEdge = Math.hypot(nx * 0.96, ny * 1.15);

      let density = 0;
      if (radialEdge < 0.98) {
        for (let l = 0; l < lobes.length; l += 1) {
          const lobe = lobes[l]!;
          const dx = (nx - lobe.cx) / lobe.rx;
          const dy = (ny - lobe.cy) / lobe.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            const falloff = 1 - d2;
            density += falloff * falloff * lobe.weight;
          }
        }
        const edgeFade = THREE.MathUtils.clamp((0.98 - radialEdge) / 0.32, 0, 1);
        density = Math.min(1, density * 0.82) * edgeFade * edgeFade;
      }

      // Subtle sunlit top highlight -> soft sky-blue cloud underside
      const topShade = THREE.MathUtils.clamp(0.55 - ny * 0.55, 0, 1);
      const r = Math.round(lerp(195, 252, topShade));
      const g = Math.round(lerp(228, 254, topShade));
      const b = 255;
      const a = Math.round(THREE.MathUtils.clamp(density, 0, 1) * 255);

      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class StratosphereScene {
  public readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly ambientLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly skyGeom: THREE.SphereGeometry;
  private readonly skyNormY: Float32Array;
  private readonly skyColors: THREE.BufferAttribute;

  private readonly clouds: SoftCloudSprite[] = [];

  private readonly streakPositions: Float32Array;
  private readonly streakSpeeds: Float32Array;
  private readonly streakLengths: Float32Array;
  private readonly streakIntensities: Float32Array;
  private readonly streakAttr: THREE.BufferAttribute;
  private readonly streakColorAttr: THREE.BufferAttribute;
  private readonly streakMat: THREE.LineBasicMaterial;

  // Orbital & Nebula Parallax Starfield (zero runtime allocations)
  private readonly starPoints: THREE.Points;
  private readonly starPositions: Float32Array;
  private readonly starSpeeds: Float32Array;
  private readonly starAttr: THREE.BufferAttribute;
  private readonly starMat: THREE.PointsMaterial;

  // Orbital Faint Curved Cyan Planet Horizon Below
  private readonly planetGroup = new THREE.Group();
  private readonly planetBodyMat: THREE.MeshBasicMaterial;
  private readonly planetHaloMat: THREE.MeshBasicMaterial;

  private sector: SectorConfig = getSectorConfig(DEFAULT_SECTOR_ID);
  private wave2Alert01 = 0;
  private bossAlert01 = 0;

  private renderedZenith = new THREE.Color();
  private renderedUpper = new THREE.Color();
  private renderedHor = new THREE.Color();
  private renderedMid = new THREE.Color();
  private renderedDeep = new THREE.Color();
  private renderedRim = new THREE.Color();
  private renderedCloudTint: [number, number, number] = [1, 1, 1];
  private renderedCloudOpacityMul = 1;
  private renderedStarOpacity = 0;
  private renderedPlanetOpacity = 0;
  private renderedStreakRgb: [number, number, number] = [0.68, 0.9, 1.0];
  private hasRenderedOnce = false;

  private readonly targetZenith = new THREE.Color();
  private readonly targetUpper = new THREE.Color();
  private readonly targetHor = new THREE.Color();
  private readonly targetMid = new THREE.Color();
  private readonly targetDeep = new THREE.Color();
  private readonly targetRim = new THREE.Color();

  constructor(private readonly scene: THREE.Scene, initialSectorId: SectorId = DEFAULT_SECTOR_ID) {
    this.sector = getSectorConfig(initialSectorId);
    this.scene.fog = new THREE.FogExp2('#15549E', 0.0052);

    // High-altitude sunlit key + cool atmospheric bounce
    this.ambientLight = new THREE.HemisphereLight('#E0F2FE', '#0B2548', 1.35);
    this.sunLight = new THREE.DirectionalLight('#FFFFFF', 2.2);
    this.sunLight.position.set(16, 38, 22);

    this.rimLight = new THREE.DirectionalLight('#38BDF8', 1.15);
    this.rimLight.position.set(-22, 16, -24);

    this.root.add(this.ambientLight, this.sunLight, this.rimLight);

    // Smooth Multi-Stop Sky Dome (zero polygon banding, tuned for both -18° and -45° cameras)
    const skyRadius = 210;
    this.skyGeom = new THREE.SphereGeometry(skyRadius, 48, 32);
    this.geometries.push(this.skyGeom);
    const posAttr = this.skyGeom.attributes.position as THREE.BufferAttribute;
    this.skyNormY = new Float32Array(posAttr.count);
    const colorFloats = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i += 1) {
      this.skyNormY[i] = posAttr.getY(i) / skyRadius; // [-1..+1]
    }

    this.skyColors = new THREE.BufferAttribute(colorFloats, 3);
    this.skyGeom.setAttribute('color', this.skyColors);

    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.materials.push(skyMat);
    const skyMesh = new THREE.Mesh(this.skyGeom, skyMat);
    skyMesh.renderOrder = -20;
    this.root.add(skyMesh);

    // Deterministic RNG so scene is clean & consistent on boot
    let seed = 421337;
    const nextRand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    // Deep-Space Parallax Starfield (visible in ORBITAL & NEBULA)
    const starTexture = createStarPinpointTexture();
    this.textures.push(starTexture);
    this.starPositions = new Float32Array(STAR_COUNT * 3);
    this.starSpeeds = new Float32Array(STAR_COUNT);
    const starColors = new Float32Array(STAR_COUNT * 3);

    for (let i = 0; i < STAR_COUNT; i += 1) {
      const layer = i % 3; // 0 = distant backdrop, 1 = mid-space, 2 = fast foreground parallax
      const sx = (nextRand() - 0.5) * (layer === 0 ? 156 : layer === 1 ? 116 : 86);
      const sy =
        layer === 0
          ? -38 + nextRand() * 56
          : layer === 1
            ? -24 + nextRand() * 40
            : -14 + nextRand() * 28;
      const sz = -175 + nextRand() * 195;

      const idx3 = i * 3;
      this.starPositions[idx3] = sx;
      this.starPositions[idx3 + 1] = sy;
      this.starPositions[idx3 + 2] = sz;
      this.starSpeeds[i] = layer === 0 ? 6 + nextRand() * 5 : layer === 1 ? 16 + nextRand() * 10 : 32 + nextRand() * 18;

      const tintPick = nextRand();
      const bright = 0.58 + nextRand() * 0.42;
      if (tintPick < 0.55) {
        starColors[idx3] = 0.86 * bright;
        starColors[idx3 + 1] = 0.96 * bright;
        starColors[idx3 + 2] = 1.0 * bright;
      } else if (tintPick < 0.82) {
        starColors[idx3] = 0.35 * bright;
        starColors[idx3 + 1] = 0.92 * bright;
        starColors[idx3 + 2] = 1.0 * bright;
      } else {
        starColors[idx3] = 0.88 * bright;
        starColors[idx3 + 1] = 0.72 * bright;
        starColors[idx3 + 2] = 1.0 * bright;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    this.geometries.push(starGeo);
    this.starAttr = new THREE.BufferAttribute(this.starPositions, 3);
    starGeo.setAttribute('position', this.starAttr);
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    this.starMat = new THREE.PointsMaterial({
      size: 1.35,
      map: starTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      sizeAttenuation: true,
    });
    this.materials.push(this.starMat);
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.starPoints.renderOrder = -18;
    this.starPoints.visible = false;
    this.root.add(this.starPoints);

    // Orbital Faint Curved Cyan Planet Horizon Below (exact perspective tangent shading)
    const planetCenterY = -135;
    const planetCenterZ = -52;
    const planetRadius = 92;
    const toCamY = 25 - planetCenterY;
    const toCamZ = 22 - planetCenterZ;
    const toCamDist = Math.hypot(toCamY, toCamZ);
    const dirY = toCamY / toCamDist;
    const dirZ = toCamZ / toCamDist;
    const tangentDot = planetRadius / toCamDist; // ~0.522 exact grazing silhouette horizon

    const planetGeo = new THREE.SphereGeometry(planetRadius, 72, 48);
    this.geometries.push(planetGeo);
    const pPos = planetGeo.attributes.position as THREE.BufferAttribute;
    const pCols = new Float32Array(pPos.count * 3);

    for (let i = 0; i < pPos.count; i += 1) {
      const nx = pPos.getX(i) / planetRadius;
      const ny = pPos.getY(i) / planetRadius;
      const nz = pPos.getZ(i) / planetRadius;
      const viewDot = ny * dirY + nz * dirZ;
      // Rim peaks right along the curved planetary horizon arc, fading into deep night-side ocean below
      const rimBand = 1 - THREE.MathUtils.smoothstep(viewDot, tangentDot - 0.02, tangentDot + 0.13);
      const midBand = 1 - THREE.MathUtils.smoothstep(viewDot, tangentDot + 0.04, tangentDot + 0.34);
      const centerGlow = clamp(1 - Math.abs(nx) * 0.65, 0.35, 1);

      const r = (0.015 + midBand * 0.04 + rimBand * 0.16 * centerGlow);
      const g = (0.045 + midBand * 0.14 + rimBand * 0.68 * centerGlow);
      const b = (0.11 + midBand * 0.26 + rimBand * 0.88 * centerGlow);
      const cIdx = i * 3;
      pCols[cIdx] = r;
      pCols[cIdx + 1] = g;
      pCols[cIdx + 2] = b;
    }
    planetGeo.setAttribute('color', new THREE.BufferAttribute(pCols, 3));

    this.planetBodyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.materials.push(this.planetBodyMat);
    const planetBodyMesh = new THREE.Mesh(planetGeo, this.planetBodyMat);
    planetBodyMesh.renderOrder = -16;

    // Soft Additive Atmospheric Rim Crescent hugging the curved planet horizon
    const haloRadius = 94.8;
    const haloTangent = haloRadius / toCamDist;
    const haloGeo = new THREE.SphereGeometry(haloRadius, 72, 36);
    this.geometries.push(haloGeo);
    const hPos = haloGeo.attributes.position as THREE.BufferAttribute;
    const hCols = new Float32Array(hPos.count * 3);
    for (let i = 0; i < hPos.count; i += 1) {
      const nx = hPos.getX(i) / haloRadius;
      const ny = hPos.getY(i) / haloRadius;
      const nz = hPos.getZ(i) / haloRadius;
      const viewDot = ny * dirY + nz * dirZ;
      const outerRise = THREE.MathUtils.smoothstep(viewDot, haloTangent - 0.045, haloTangent + 0.025);
      const innerFade = 1 - THREE.MathUtils.smoothstep(viewDot, haloTangent + 0.025, haloTangent + 0.15);
      const crown = clamp(1 - Math.abs(nx) * 0.55, 0.3, 1);
      const glow = outerRise * innerFade * crown;
      const cIdx = i * 3;
      hCols[cIdx] = glow * 0.14;
      hCols[cIdx + 1] = glow * 0.78;
      hCols[cIdx + 2] = glow * 0.96;
    }
    haloGeo.setAttribute('color', new THREE.BufferAttribute(hCols, 3));

    this.planetHaloMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.materials.push(this.planetHaloMat);
    const planetHaloMesh = new THREE.Mesh(haloGeo, this.planetHaloMat);
    planetHaloMesh.renderOrder = -15;

    this.planetGroup.position.set(0, planetCenterY, planetCenterZ);
    this.planetGroup.add(planetBodyMesh, planetHaloMesh);
    this.planetGroup.visible = false;
    this.root.add(this.planetGroup);

    // Soft Layered Volumetric Cloud / Cosmic Nebula Sprites below the flight plane
    const cloudTexture = createSoftCloudTexture();
    this.textures.push(cloudTexture);

    for (let i = 0; i < CLOUD_PUFF_COUNT; i += 1) {
      const baseOpacity = 0.13 + nextRand() * 0.14;
      const mat = new THREE.SpriteMaterial({
        map: cloudTexture,
        color: '#FFFFFF',
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        fog: false,
      });
      this.materials.push(mat);

      const sprite = new THREE.Sprite(mat);
      const isDeepDeck = i % 2 === 0;
      const spreadX = (nextRand() - 0.5) * (isDeepDeck ? 96 : 74);
      const altitudeY = isDeepDeck ? -16.5 - nextRand() * 8.5 : -8.5 - nextRand() * 5.5;
      const startZ = -155 + (i / CLOUD_PUFF_COUNT) * 190;

      const width = (isDeepDeck ? 28 : 20) + nextRand() * 18;
      const height = width * (0.3 + nextRand() * 0.12);
      sprite.scale.set(width, height, 1);
      sprite.position.set(spreadX, altitudeY, startZ);
      sprite.renderOrder = -10;
      this.root.add(sprite);

      this.clouds.push({
        sprite,
        mat,
        baseOpacity,
        speedMul: (isDeepDeck ? 0.72 : 1.08) + nextRand() * 0.35,
      });
    }

    // Tapered High-Speed Atmospheric / Star / Cosmic-Dust Streaks
    this.streakPositions = new Float32Array(SPEED_STREAK_COUNT * 6);
    this.streakSpeeds = new Float32Array(SPEED_STREAK_COUNT);
    this.streakLengths = new Float32Array(SPEED_STREAK_COUNT);
    this.streakIntensities = new Float32Array(SPEED_STREAK_COUNT);
    const streakColors = new Float32Array(SPEED_STREAK_COUNT * 6);

    for (let i = 0; i < SPEED_STREAK_COUNT; i += 1) {
      const flankSign = i % 2 === 0 ? -1 : 1;
      const peripheral = i % 3 !== 0;
      const x = peripheral
        ? flankSign * (7.5 + nextRand() * 24)
        : (nextRand() - 0.5) * 32;
      const y = peripheral ? -4.5 + nextRand() * 9.0 : -4.8 - nextRand() * 4.5;
      const z = -125 + nextRand() * 150;
      const len = 4.2 + nextRand() * 5.8;

      const base = i * 6;
      this.streakPositions[base] = x;
      this.streakPositions[base + 1] = y;
      this.streakPositions[base + 2] = z;
      this.streakPositions[base + 3] = x;
      this.streakPositions[base + 4] = y;
      this.streakPositions[base + 5] = z + len;

      this.streakLengths[i] = len;
      this.streakSpeeds[i] = 56 + nextRand() * 38;

      const intensity = 0.22 + nextRand() * 0.26;
      this.streakIntensities[i] = intensity;
      streakColors[base] = 0;
      streakColors[base + 1] = 0;
      streakColors[base + 2] = 0;
      streakColors[base + 3] = 0.68 * intensity;
      streakColors[base + 4] = 0.9 * intensity;
      streakColors[base + 5] = 1.0 * intensity;
    }

    const streakGeo = new THREE.BufferGeometry();
    this.geometries.push(streakGeo);
    this.streakAttr = new THREE.BufferAttribute(this.streakPositions, 3);
    this.streakColorAttr = new THREE.BufferAttribute(streakColors, 3);
    streakGeo.setAttribute('position', this.streakAttr);
    streakGeo.setAttribute('color', this.streakColorAttr);

    this.streakMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(this.streakMat);
    const streakLines = new THREE.LineSegments(streakGeo, this.streakMat);
    streakLines.renderOrder = -5;
    this.root.add(streakLines);

    this.setSector(this.sector, true);
    this.scene.add(this.root);
  }

  public getSector(): SectorConfig {
    return this.sector;
  }

  public setSector(sector: SectorConfig, immediate = true): void {
    this.sector = sector;
    const parsed = PARSED_SECTOR_SKIES[sector.id];
    this.ambientLight.color.copy(parsed.ambientSky);
    this.ambientLight.groundColor.copy(parsed.ambientGround);
    this.ambientLight.intensity = sector.sky.ambientIntensity;
    this.sunLight.color.copy(parsed.sunColor);
    this.sunLight.intensity = sector.sky.sunIntensity;
    this.rimLight.intensity = sector.sky.rimIntensity;

    const blending = sector.sky.cloudAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
    for (let i = 0; i < this.clouds.length; i += 1) {
      const c = this.clouds[i]!;
      if (c.mat.blending !== blending) {
        c.mat.blending = blending;
        c.mat.needsUpdate = true;
      }
    }

    if (immediate || !this.hasRenderedOnce) {
      this.syncRenderedState(0, true);
    }
  }

  public setWaveActTarget(act: 1 | 2 | 3): void {
    this.wave2Alert01 = act === 2 ? 1 : 0;
    this.bossAlert01 = act === 3 ? 1 : 0;
  }

  public setBossAlertTarget(alert01: number): void {
    this.bossAlert01 = THREE.MathUtils.clamp(alert01, 0, 1);
    if (this.bossAlert01 > 0.5) {
      this.wave2Alert01 = 0;
    } else if (this.bossAlert01 === 0) {
      this.wave2Alert01 = 0;
    }
  }

  private computeTargetColors(): {
    cloudTint: readonly [number, number, number];
    cloudOpacityMul: number;
    starOpacity: number;
    planetOpacity: number;
  } {
    const parsed = PARSED_SECTOR_SKIES[this.sector.id];
    const w2 = this.wave2Alert01;
    const b3 = this.bossAlert01;

    this.targetZenith.copy(parsed.act1.zenith).lerp(parsed.act2.zenith, w2).lerp(parsed.act3.zenith, b3);
    this.targetUpper.copy(parsed.act1.upper).lerp(parsed.act2.upper, w2).lerp(parsed.act3.upper, b3);
    this.targetHor.copy(parsed.act1.horizon).lerp(parsed.act2.horizon, w2).lerp(parsed.act3.horizon, b3);
    this.targetMid.copy(parsed.act1.midDeck).lerp(parsed.act2.midDeck, w2).lerp(parsed.act3.midDeck, b3);
    this.targetDeep.copy(parsed.act1.deepAbyss).lerp(parsed.act2.deepAbyss, w2).lerp(parsed.act3.deepAbyss, b3);
    this.targetRim.copy(parsed.act1.rimLight).lerp(parsed.act2.rimLight, w2).lerp(parsed.act3.rimLight, b3);

    const ctR = lerp(lerp(parsed.act1.cloudTint[0], parsed.act2.cloudTint[0], w2), parsed.act3.cloudTint[0], b3);
    const ctG = lerp(lerp(parsed.act1.cloudTint[1], parsed.act2.cloudTint[1], w2), parsed.act3.cloudTint[1], b3);
    const ctB = lerp(lerp(parsed.act1.cloudTint[2], parsed.act2.cloudTint[2], w2), parsed.act3.cloudTint[2], b3);

    return {
      cloudTint: [ctR, ctG, ctB],
      cloudOpacityMul: this.sector.sky.cloudOpacityMul * lerp(1.0, 0.72, b3),
      starOpacity: this.sector.sky.starfieldOpacity,
      planetOpacity: this.sector.sky.showPlanetHorizon ? 1.0 : 0.0,
    };
  }

  private syncRenderedState(dt: number, snapImmediate: boolean): void {
    const targets = this.computeTargetColors();
    const rate = 1.85;

    if (snapImmediate || !this.hasRenderedOnce) {
      this.renderedZenith.copy(this.targetZenith);
      this.renderedUpper.copy(this.targetUpper);
      this.renderedHor.copy(this.targetHor);
      this.renderedMid.copy(this.targetMid);
      this.renderedDeep.copy(this.targetDeep);
      this.renderedRim.copy(this.targetRim);
      this.renderedCloudTint[0] = targets.cloudTint[0];
      this.renderedCloudTint[1] = targets.cloudTint[1];
      this.renderedCloudTint[2] = targets.cloudTint[2];
      this.renderedCloudOpacityMul = targets.cloudOpacityMul;
      this.renderedStarOpacity = targets.starOpacity;
      this.renderedPlanetOpacity = targets.planetOpacity;
      this.renderedStreakRgb[0] = this.sector.sky.streakRgb[0];
      this.renderedStreakRgb[1] = this.sector.sky.streakRgb[1];
      this.renderedStreakRgb[2] = this.sector.sky.streakRgb[2];
      this.hasRenderedOnce = true;
      this.writeAtmosphereBuffers(true);
      return;
    }

    const prevMidR = this.renderedMid.r;
    const prevMidG = this.renderedMid.g;
    const prevMidB = this.renderedMid.b;
    const prevHorR = this.renderedHor.r;
    const prevHorG = this.renderedHor.g;
    const prevHorB = this.renderedHor.b;
    const prevStar = this.renderedStarOpacity;
    const prevPlanet = this.renderedPlanetOpacity;
    const prevStreakR = this.renderedStreakRgb[0];

    this.renderedZenith.r = damp(this.renderedZenith.r, this.targetZenith.r, rate, dt);
    this.renderedZenith.g = damp(this.renderedZenith.g, this.targetZenith.g, rate, dt);
    this.renderedZenith.b = damp(this.renderedZenith.b, this.targetZenith.b, rate, dt);

    this.renderedUpper.r = damp(this.renderedUpper.r, this.targetUpper.r, rate, dt);
    this.renderedUpper.g = damp(this.renderedUpper.g, this.targetUpper.g, rate, dt);
    this.renderedUpper.b = damp(this.renderedUpper.b, this.targetUpper.b, rate, dt);

    this.renderedHor.r = damp(this.renderedHor.r, this.targetHor.r, rate, dt);
    this.renderedHor.g = damp(this.renderedHor.g, this.targetHor.g, rate, dt);
    this.renderedHor.b = damp(this.renderedHor.b, this.targetHor.b, rate, dt);

    this.renderedMid.r = damp(this.renderedMid.r, this.targetMid.r, rate, dt);
    this.renderedMid.g = damp(this.renderedMid.g, this.targetMid.g, rate, dt);
    this.renderedMid.b = damp(this.renderedMid.b, this.targetMid.b, rate, dt);

    this.renderedDeep.r = damp(this.renderedDeep.r, this.targetDeep.r, rate, dt);
    this.renderedDeep.g = damp(this.renderedDeep.g, this.targetDeep.g, rate, dt);
    this.renderedDeep.b = damp(this.renderedDeep.b, this.targetDeep.b, rate, dt);

    this.renderedRim.r = damp(this.renderedRim.r, this.targetRim.r, rate, dt);
    this.renderedRim.g = damp(this.renderedRim.g, this.targetRim.g, rate, dt);
    this.renderedRim.b = damp(this.renderedRim.b, this.targetRim.b, rate, dt);

    this.renderedCloudTint[0] = damp(this.renderedCloudTint[0], targets.cloudTint[0], rate, dt);
    this.renderedCloudTint[1] = damp(this.renderedCloudTint[1], targets.cloudTint[1], rate, dt);
    this.renderedCloudTint[2] = damp(this.renderedCloudTint[2], targets.cloudTint[2], rate, dt);
    this.renderedCloudOpacityMul = damp(this.renderedCloudOpacityMul, targets.cloudOpacityMul, rate, dt);
    this.renderedStarOpacity = damp(this.renderedStarOpacity, targets.starOpacity, rate * 1.2, dt);
    this.renderedPlanetOpacity = damp(this.renderedPlanetOpacity, targets.planetOpacity, rate * 1.2, dt);

    this.renderedStreakRgb[0] = damp(this.renderedStreakRgb[0], this.sector.sky.streakRgb[0], rate * 1.4, dt);
    this.renderedStreakRgb[1] = damp(this.renderedStreakRgb[1], this.sector.sky.streakRgb[1], rate * 1.4, dt);
    this.renderedStreakRgb[2] = damp(this.renderedStreakRgb[2], this.sector.sky.streakRgb[2], rate * 1.4, dt);

    const delta =
      Math.abs(this.renderedMid.r - prevMidR) +
      Math.abs(this.renderedMid.g - prevMidG) +
      Math.abs(this.renderedMid.b - prevMidB) +
      Math.abs(this.renderedHor.r - prevHorR) +
      Math.abs(this.renderedHor.g - prevHorG) +
      Math.abs(this.renderedHor.b - prevHorB) +
      Math.abs(this.renderedStarOpacity - prevStar) +
      Math.abs(this.renderedPlanetOpacity - prevPlanet);

    const streakChanged = Math.abs(this.renderedStreakRgb[0] - prevStreakR) > 0.001;
    if (delta > 0.0006 || streakChanged) {
      this.writeAtmosphereBuffers(streakChanged);
    }
  }

  private writeAtmosphereBuffers(updateStreaks: boolean): void {
    const zenith = this.renderedZenith;
    const upper = this.renderedUpper;
    const horR = this.renderedHor.r;
    const horG = this.renderedHor.g;
    const horB = this.renderedHor.b;
    const midR = this.renderedMid.r;
    const midG = this.renderedMid.g;
    const midB = this.renderedMid.b;
    const deepR = this.renderedDeep.r;
    const deepG = this.renderedDeep.g;
    const deepB = this.renderedDeep.b;

    const arr = this.skyColors.array as Float32Array;
    for (let i = 0; i < this.skyNormY.length; i += 1) {
      const ny = this.skyNormY[i]!;
      let r: number;
      let g: number;
      let b: number;

      if (ny < -0.62) {
        const u = THREE.MathUtils.smoothstep(ny, -0.96, -0.62);
        r = lerp(deepR, midR, u);
        g = lerp(deepG, midG, u);
        b = lerp(deepB, midB, u);
      } else if (ny < -0.14) {
        const u = THREE.MathUtils.smoothstep(ny, -0.62, -0.14);
        r = lerp(midR, horR, u);
        g = lerp(midG, horG, u);
        b = lerp(midB, horB, u);
      } else if (ny < 0.12) {
        const u = THREE.MathUtils.smoothstep(ny, -0.14, 0.12);
        r = lerp(horR, upper.r, u);
        g = lerp(horG, upper.g, u);
        b = lerp(horB, upper.b, u);
      } else {
        const u = THREE.MathUtils.smoothstep(ny, 0.12, 0.48);
        r = lerp(upper.r, zenith.r, u);
        g = lerp(upper.g, zenith.g, u);
        b = lerp(upper.b, zenith.b, u);
      }

      const idx = i * 3;
      arr[idx] = r;
      arr[idx + 1] = g;
      arr[idx + 2] = b;
    }
    this.skyColors.needsUpdate = true;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setRGB(midR, midG, midB);
    }

    const showClouds = this.renderedCloudOpacityMul > 0.01;
    for (let i = 0; i < this.clouds.length; i += 1) {
      const c = this.clouds[i]!;
      c.sprite.visible = showClouds;
      if (showClouds) {
        c.mat.color.setRGB(
          this.renderedCloudTint[0],
          this.renderedCloudTint[1],
          this.renderedCloudTint[2],
        );
        c.mat.opacity = c.baseOpacity * this.renderedCloudOpacityMul;
      }
    }

    this.starPoints.visible = this.renderedStarOpacity > 0.01;
    this.starMat.opacity = this.renderedStarOpacity;

    this.planetGroup.visible = this.renderedPlanetOpacity > 0.01;
    this.planetBodyMat.opacity = 0.94 * this.renderedPlanetOpacity;
    this.planetHaloMat.opacity = 0.88 * this.renderedPlanetOpacity;

    this.rimLight.color.copy(this.renderedRim);

    if (updateStreaks) {
      const sCols = this.streakColorAttr.array as Float32Array;
      const sr = this.renderedStreakRgb[0];
      const sg = this.renderedStreakRgb[1];
      const sb = this.renderedStreakRgb[2];
      for (let i = 0; i < SPEED_STREAK_COUNT; i += 1) {
        const base = i * 6;
        const intensity = this.streakIntensities[i]!;
        sCols[base + 3] = sr * intensity;
        sCols[base + 4] = sg * intensity;
        sCols[base + 5] = sb * intensity;
      }
      this.streakColorAttr.needsUpdate = true;
    }
  }

  public update(dt: number, speedMultiplier = 1): void {
    this.syncRenderedState(dt, false);

    if (this.renderedCloudOpacityMul > 0.01) {
      const cloudScrollSpeed = 38 * speedMultiplier;
      for (let i = 0; i < this.clouds.length; i += 1) {
        const c = this.clouds[i]!;
        c.sprite.position.z += cloudScrollSpeed * c.speedMul * dt;
        if (c.sprite.position.z > 36) {
          c.sprite.position.z -= 190;
        }
      }
    }

    if (this.starPoints.visible) {
      for (let i = 0; i < STAR_COUNT; i += 1) {
        const idxZ = i * 3 + 2;
        let sz = this.starPositions[idxZ]! + this.starSpeeds[i]! * speedMultiplier * dt;
        if (sz > 24) {
          sz -= 195;
        }
        this.starPositions[idxZ] = sz;
      }
      this.starAttr.needsUpdate = true;
    }

    const streakSpeedMul = speedMultiplier * this.sector.sky.streakSpeedMul;
    for (let i = 0; i < SPEED_STREAK_COUNT; i += 1) {
      const base = i * 6;
      const dz = this.streakSpeeds[i]! * streakSpeedMul * dt;
      const len = this.streakLengths[i]!;
      let z0 = this.streakPositions[base + 2]! + dz;
      if (z0 > 26) {
        z0 -= 150;
      }
      this.streakPositions[base + 2] = z0;
      this.streakPositions[base + 5] = z0 + len;
    }
    this.streakAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.scene.remove(this.root);
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
    for (const t of this.textures) {
      t.dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
  }
}
