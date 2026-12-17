import * as THREE from 'three';
import { damp, lerp, _colorA, _colorB } from '../core/MathScratch';

const CLOUD_PUFF_COUNT = 36;
const SPEED_STREAK_COUNT = 84;

const SKY_ZENITH = new THREE.Color('#061630');
const SKY_UPPER = new THREE.Color('#0E356E');
const SKY_HORIZON = new THREE.Color('#4DAEF5');
const SKY_MID_DECK = new THREE.Color('#134E9B');
const SKY_DEEP_ABYSS = new THREE.Color('#071D40');

// Wave 2 (25–50s): Distinct Golden-Sunset Horizon & Deep Twilight-Teal Atmosphere
const WAVE2_ZENITH = new THREE.Color('#071A2E');
const WAVE2_UPPER = new THREE.Color('#0F4668');
const WAVE2_HORIZON = new THREE.Color('#F59E0B');
const WAVE2_MID_DECK = new THREE.Color('#12415E');
const WAVE2_DEEP_ABYSS = new THREE.Color('#061B2E');

const BOSS_ZENITH = new THREE.Color('#070B1E');
const BOSS_UPPER = new THREE.Color('#1C1447');
const BOSS_HORIZON = new THREE.Color('#6D288A');
const BOSS_MID_DECK = new THREE.Color('#1E1548');
const BOSS_DEEP_ABYSS = new THREE.Color('#090B20');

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
  private readonly streakAttr: THREE.BufferAttribute;
  private readonly streakMat: THREE.LineBasicMaterial;

  private wave2Alert01 = 0;
  private bossAlert01 = 0;
  private currentWave2Visual = -1;
  private currentBossVisual = -1;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.fog = new THREE.FogExp2('#15549E', 0.0052);

    // High-altitude sunlit key + cool atmospheric bounce
    this.ambientLight = new THREE.HemisphereLight('#E0F2FE', '#0B2548', 1.35);
    this.sunLight = new THREE.DirectionalLight('#FFFFFF', 2.2);
    this.sunLight.position.set(16, 38, 22);

    this.rimLight = new THREE.DirectionalLight('#38BDF8', 1.15);
    this.rimLight.position.set(-22, 16, -24);

    this.root.add(this.ambientLight, this.sunLight, this.rimLight);

    // Smooth Multi-Stop Stratosphere Sky Dome (zero polygon banding, tuned for both -18° and -45° cameras)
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

    // Soft Layered Volumetric Cloud Sprites below the flight plane (zero faceted rocks)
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

    // Tapered High-Speed Atmospheric Slipstream Lines (Additive vertex-color fade, zero grids/rails)
    this.streakPositions = new Float32Array(SPEED_STREAK_COUNT * 6);
    this.streakSpeeds = new Float32Array(SPEED_STREAK_COUNT);
    this.streakLengths = new Float32Array(SPEED_STREAK_COUNT);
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
      // Tail vertex (upstream -Z, fades to 0)
      this.streakPositions[base] = x;
      this.streakPositions[base + 1] = y;
      this.streakPositions[base + 2] = z;
      // Leading tip vertex (downstream +Z, crisp bright slipstream)
      this.streakPositions[base + 3] = x;
      this.streakPositions[base + 4] = y;
      this.streakPositions[base + 5] = z + len;

      this.streakLengths[i] = len;
      this.streakSpeeds[i] = 56 + nextRand() * 38;

      const intensity = 0.22 + nextRand() * 0.26;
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
    streakGeo.setAttribute('position', this.streakAttr);
    streakGeo.setAttribute('color', new THREE.BufferAttribute(streakColors, 3));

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

    this.applyAtmospherePalette(0, 0);
    this.scene.add(this.root);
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

  private applyAtmospherePalette(wave2Blend: number, bossBlend: number): void {
    if (
      Math.abs(wave2Blend - this.currentWave2Visual) < 0.004 &&
      Math.abs(bossBlend - this.currentBossVisual) < 0.004
    ) {
      return;
    }
    this.currentWave2Visual = wave2Blend;
    this.currentBossVisual = bossBlend;

    const zenith = _colorA.copy(SKY_ZENITH).lerp(WAVE2_ZENITH, wave2Blend).lerp(BOSS_ZENITH, bossBlend);
    const upper = _colorB.copy(SKY_UPPER).lerp(WAVE2_UPPER, wave2Blend).lerp(BOSS_UPPER, bossBlend);
    const horR = lerp(lerp(SKY_HORIZON.r, WAVE2_HORIZON.r, wave2Blend), BOSS_HORIZON.r, bossBlend);
    const horG = lerp(lerp(SKY_HORIZON.g, WAVE2_HORIZON.g, wave2Blend), BOSS_HORIZON.g, bossBlend);
    const horB = lerp(lerp(SKY_HORIZON.b, WAVE2_HORIZON.b, wave2Blend), BOSS_HORIZON.b, bossBlend);
    const midR = lerp(lerp(SKY_MID_DECK.r, WAVE2_MID_DECK.r, wave2Blend), BOSS_MID_DECK.r, bossBlend);
    const midG = lerp(lerp(SKY_MID_DECK.g, WAVE2_MID_DECK.g, wave2Blend), BOSS_MID_DECK.g, bossBlend);
    const midB = lerp(lerp(SKY_MID_DECK.b, WAVE2_MID_DECK.b, wave2Blend), BOSS_MID_DECK.b, bossBlend);
    const deepR = lerp(lerp(SKY_DEEP_ABYSS.r, WAVE2_DEEP_ABYSS.r, wave2Blend), BOSS_DEEP_ABYSS.r, bossBlend);
    const deepG = lerp(lerp(SKY_DEEP_ABYSS.g, WAVE2_DEEP_ABYSS.g, wave2Blend), BOSS_DEEP_ABYSS.g, bossBlend);
    const deepB = lerp(lerp(SKY_DEEP_ABYSS.b, WAVE2_DEEP_ABYSS.b, wave2Blend), BOSS_DEEP_ABYSS.b, bossBlend);

    const arr = this.skyColors.array as Float32Array;
    for (let i = 0; i < this.skyNormY.length; i += 1) {
      const ny = this.skyNormY[i]!;
      let r: number;
      let g: number;
      let b: number;

      // Smooth atmosphere curve covering [-1..+1] with wide, silky horizon transitions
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

    const cloudTintR = lerp(lerp(1.0, 1.0, wave2Blend), 0.86, bossBlend);
    const cloudTintG = lerp(lerp(1.0, 0.91, wave2Blend), 0.68, bossBlend);
    const cloudTintB = lerp(lerp(1.0, 0.78, wave2Blend), 0.96, bossBlend);
    for (let i = 0; i < this.clouds.length; i += 1) {
      const c = this.clouds[i]!;
      c.mat.color.setRGB(cloudTintR, cloudTintG, cloudTintB);
      c.mat.opacity = c.baseOpacity * lerp(1.0, 0.72, bossBlend);
    }

    this.rimLight.color.setRGB(
      lerp(lerp(0x38 / 255, 0xfb / 255, wave2Blend), 0xff / 255, bossBlend),
      lerp(lerp(0xbd / 255, 0xbf / 255, wave2Blend), 0x31 / 255, bossBlend),
      lerp(lerp(0xf8 / 255, 0x24 / 255, wave2Blend), 0x8c / 255, bossBlend),
    );
  }

  public update(dt: number, speedMultiplier = 1): void {
    // Smooth ~1.5-second atmosphere blend across Wave 1 -> Wave 2 -> Boss Act 3
    const nextWave2 = damp(
      this.currentWave2Visual < 0 ? 0 : this.currentWave2Visual,
      this.wave2Alert01,
      1.65,
      dt,
    );
    const nextBoss = damp(
      this.currentBossVisual < 0 ? 0 : this.currentBossVisual,
      this.bossAlert01,
      1.85,
      dt,
    );
    this.applyAtmospherePalette(nextWave2, nextBoss);

    const cloudScrollSpeed = 38 * speedMultiplier;
    for (let i = 0; i < this.clouds.length; i += 1) {
      const c = this.clouds[i]!;
      c.sprite.position.z += cloudScrollSpeed * c.speedMul * dt;
      if (c.sprite.position.z > 36) {
        c.sprite.position.z -= 190;
      }
    }

    for (let i = 0; i < SPEED_STREAK_COUNT; i += 1) {
      const base = i * 6;
      const dz = this.streakSpeeds[i]! * speedMultiplier * dt;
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
