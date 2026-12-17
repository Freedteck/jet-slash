export type SectorId = 'STRATOSPHERE' | 'ORBITAL' | 'NEBULA';

export const SECTOR_ORDER: readonly SectorId[] = [
  'STRATOSPHERE',
  'ORBITAL',
  'NEBULA',
] as const;

export const DEFAULT_SECTOR_ID: SectorId = 'STRATOSPHERE';

/** Idle Attract Mode auto-cycles through all 3 sectors every 13.5s (12–15s window). */
export const ATTRACT_SECTOR_CYCLE_SEC = 13.5;

/** Manual card selection holds the chosen sector in Attract Mode before resuming idle cycle. */
export const ATTRACT_MANUAL_HOLD_SEC = 30.0;

export interface SkyActPalette {
  zenith: string;
  upper: string;
  horizon: string;
  midDeck: string;
  deepAbyss: string;
  fogHex: string;
  rimLightHex: string;
  cloudTint: readonly [number, number, number];
}

export interface SectorSkyPreset {
  act1: SkyActPalette;
  act2: SkyActPalette;
  act3: SkyActPalette;
  ambientSkyHex: string;
  ambientGroundHex: string;
  ambientIntensity: number;
  sunColorHex: string;
  sunIntensity: number;
  rimIntensity: number;
  cloudOpacityMul: number;
  cloudAdditive: boolean;
  starfieldOpacity: number;
  showPlanetHorizon: boolean;
  streakRgb: readonly [number, number, number];
  streakSpeedMul: number;
}

export interface SectorJetPreset {
  hullHex: string;
  hullEmissiveHex: string;
  hullEmissiveIntensity: number;
  hullRoughness: number;
  hullMetalness: number;
  trimHex: string;
  trimEmissiveHex: string;
  wingPanelHex: string;
  accentHex: string;
  accentEmissiveHex: string;
  canopyHex: string;
  canopyEmissiveHex: string;
  canopyCoreHex: string;
  burnerOuterHex: string;
  burnerMidHex: string;
  contrailHex: string;
}

export interface SectorEnemyPreset {
  hullHex: string;
  hullEmissiveHex: number;
  darkHullHex: string;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  carrierAccentHex: string;
  thrusterHex: string;
  droneShotHex: number;
  interceptorShotHex: number;
  carrierCenterShotHex: number;
  carrierSideShotHex: number;
  killBurstDroneHex: number;
  killBurstInterceptorHex: number;
  killBurstCarrierHex: number;
  speedMul: number;
  swayAmpMul: number;
  swayFreqMul: number;
  spreadAngleMul: number;
  interceptorTwinOffset: number;
  formationSpacingMul: number;
  dartingInterceptorBias: boolean;
  heavySpreadDronePair: boolean;
}

export interface SectorBossPreset {
  codeName: string;
  hudName: string;
  warningTitle: string;
  wave1Subtitle: string;
  wave2Subtitle: string;
  hullHex: string;
  hullEmissiveHex: string;
  edgeHex: string;
  prongHex: string;
  coreHex: string;
  coreEmissiveHex: string;
  podHex: string;
  coreOrbHex: number;
  salvoCenterHex: number;
  salvoWingHex: number;
  lockLeadHex: number;
  salvoSpreadMul: number;
  trackSpeedMul: number;
  beamSweepWeight: number;
  spreadBarrageWeight: number;
  targetedLockWeight: number;
  enrageTempoMul: number;
}

export interface SectorConfig {
  id: SectorId;
  indexLabel: '01' | '02' | '03';
  name: string;
  subtitle: string;
  shortBadge: 'STRAT' | 'ORBIT' | 'NEB';
  urlCode: 's' | 'o' | 'n';
  uiAccent: string;
  uiSecondary: string;
  sky: SectorSkyPreset;
  jet: SectorJetPreset;
  enemies: SectorEnemyPreset;
  boss: SectorBossPreset;
}

export const SECTORS: Readonly<Record<SectorId, SectorConfig>> = Object.freeze({
  STRATOSPHERE: {
    id: 'STRATOSPHERE',
    indexLabel: '01',
    name: 'STRATOSPHERE',
    subtitle: 'AZURE SKYLINE',
    shortBadge: 'STRAT',
    urlCode: 's',
    uiAccent: '#38BDF8',
    uiSecondary: '#00AEEF',
    sky: {
      act1: {
        zenith: '#061630',
        upper: '#0E356E',
        horizon: '#4DAEF5',
        midDeck: '#134E9B',
        deepAbyss: '#071D40',
        fogHex: '#134E9B',
        rimLightHex: '#38BDF8',
        cloudTint: [1.0, 1.0, 1.0],
      },
      act2: {
        zenith: '#071A2E',
        upper: '#0F4668',
        horizon: '#F59E0B',
        midDeck: '#12415E',
        deepAbyss: '#061B2E',
        fogHex: '#12415E',
        rimLightHex: '#FBBF24',
        cloudTint: [1.0, 0.91, 0.78],
      },
      act3: {
        zenith: '#070B1E',
        upper: '#1C1447',
        horizon: '#6D288A',
        midDeck: '#1E1548',
        deepAbyss: '#090B20',
        fogHex: '#1E1548',
        rimLightHex: '#FF318C',
        cloudTint: [0.86, 0.68, 0.96],
      },
      ambientSkyHex: '#E0F2FE',
      ambientGroundHex: '#0B2548',
      ambientIntensity: 1.35,
      sunColorHex: '#FFFFFF',
      sunIntensity: 2.2,
      rimIntensity: 1.15,
      cloudOpacityMul: 1.0,
      cloudAdditive: false,
      starfieldOpacity: 0.0,
      showPlanetHorizon: false,
      streakRgb: [0.68, 0.9, 1.0],
      streakSpeedMul: 1.0,
    },
    jet: {
      hullHex: '#FFFFFF',
      hullEmissiveHex: '#38BDF8',
      hullEmissiveIntensity: 0.14,
      hullRoughness: 0.22,
      hullMetalness: 0.18,
      trimHex: '#0A192F',
      trimEmissiveHex: '#040B18',
      wingPanelHex: '#0A192F',
      accentHex: '#00C8FF',
      accentEmissiveHex: '#00AEEF',
      canopyHex: '#0284C7',
      canopyEmissiveHex: '#00AEEF',
      canopyCoreHex: '#E0F2FE',
      burnerOuterHex: '#00D8FF',
      burnerMidHex: '#FBBF24',
      contrailHex: '#7DD3FC',
    },
    enemies: {
      hullHex: '#F1F5F9',
      hullEmissiveHex: 0x1e293b,
      darkHullHex: '#0F172A',
      primaryAccentHex: '#FF318C',
      secondaryAccentHex: '#EC1C65',
      carrierAccentHex: '#8B5CF6',
      thrusterHex: '#FF8800',
      droneShotHex: 0xff318c,
      interceptorShotHex: 0xec1c65,
      carrierCenterShotHex: 0xff8800,
      carrierSideShotHex: 0x8b5cf6,
      killBurstDroneHex: 0xff318c,
      killBurstInterceptorHex: 0xec1c65,
      killBurstCarrierHex: 0x8b5cf6,
      speedMul: 1.0,
      swayAmpMul: 1.0,
      swayFreqMul: 1.0,
      spreadAngleMul: 1.0,
      interceptorTwinOffset: 0.55,
      formationSpacingMul: 1.0,
      dartingInterceptorBias: false,
      heavySpreadDronePair: false,
    },
    boss: {
      codeName: '0x00 NULL-POINTER',
      hudName: '0x00 NULL-POINTER',
      warningTitle: 'WARNING — 0x00 NULL-POINTER',
      wave1Subtitle: 'ENGAGE',
      wave2Subtitle: 'INTERCEPTORS INBOUND',
      hullHex: '#111322',
      hullEmissiveHex: '#090A14',
      edgeHex: '#FF318C',
      prongHex: '#EC1C65',
      coreHex: '#C4B5FD',
      coreEmissiveHex: '#8B5CF6',
      podHex: '#FF8800',
      coreOrbHex: 0x8b5cf6,
      salvoCenterHex: 0xff318c,
      salvoWingHex: 0xec1c65,
      lockLeadHex: 0xff8800,
      salvoSpreadMul: 1.0,
      trackSpeedMul: 1.0,
      beamSweepWeight: 1.0,
      spreadBarrageWeight: 1.0,
      targetedLockWeight: 1.0,
      enrageTempoMul: 1.24,
    },
  },

  ORBITAL: {
    id: 'ORBITAL',
    indexLabel: '02',
    name: 'ORBITAL',
    subtitle: 'DEEP SPACE',
    shortBadge: 'ORBIT',
    urlCode: 'o',
    uiAccent: '#22D3EE',
    uiSecondary: '#8B5CF6',
    sky: {
      act1: {
        zenith: '#01030A',
        upper: '#030A1C',
        horizon: '#0B3B66',
        midDeck: '#05152D',
        deepAbyss: '#020712',
        fogHex: '#05152D',
        rimLightHex: '#22D3EE',
        cloudTint: [0.55, 0.92, 1.0],
      },
      act2: {
        zenith: '#020513',
        upper: '#081B3E',
        horizon: '#0891B2',
        midDeck: '#0A284B',
        deepAbyss: '#030B1B',
        fogHex: '#0A284B',
        rimLightHex: '#38BDF8',
        cloudTint: [0.5, 0.95, 1.0],
      },
      act3: {
        zenith: '#03020E',
        upper: '#120C36',
        horizon: '#4F46E5',
        midDeck: '#14123D',
        deepAbyss: '#050416',
        fogHex: '#14123D',
        rimLightHex: '#A855F7',
        cloudTint: [0.68, 0.62, 1.0],
      },
      ambientSkyHex: '#CFFAFE',
      ambientGroundHex: '#091B38',
      ambientIntensity: 1.48,
      sunColorHex: '#E0F2FE',
      sunIntensity: 2.35,
      rimIntensity: 1.65,
      cloudOpacityMul: 0.0,
      cloudAdditive: true,
      starfieldOpacity: 0.96,
      showPlanetHorizon: true,
      streakRgb: [0.52, 0.96, 1.0],
      streakSpeedMul: 1.28,
    },
    jet: {
      hullHex: '#3B4C66',
      hullEmissiveHex: '#0EA5E9',
      hullEmissiveIntensity: 0.28,
      hullRoughness: 0.26,
      hullMetalness: 0.68,
      trimHex: '#0B1324',
      trimEmissiveHex: '#040B16',
      wingPanelHex: '#22D3EE',
      accentHex: '#00F0FF',
      accentEmissiveHex: '#06B6D4',
      canopyHex: '#00E5FF',
      canopyEmissiveHex: '#22D3EE',
      canopyCoreHex: '#FFFFFF',
      burnerOuterHex: '#00F0FF',
      burnerMidHex: '#38BDF8',
      contrailHex: '#22D3EE',
    },
    enemies: {
      hullHex: '#CBD5E1',
      hullEmissiveHex: 0x0f2942,
      darkHullHex: '#0B1528',
      primaryAccentHex: '#22D3EE',
      secondaryAccentHex: '#A855F7',
      carrierAccentHex: '#38BDF8',
      thrusterHex: '#C084FC',
      droneShotHex: 0x22d3ee,
      interceptorShotHex: 0xa855f7,
      carrierCenterShotHex: 0x38bdf8,
      carrierSideShotHex: 0x8b5cf6,
      killBurstDroneHex: 0x22d3ee,
      killBurstInterceptorHex: 0xa855f7,
      killBurstCarrierHex: 0x38bdf8,
      speedMul: 1.16,
      swayAmpMul: 1.22,
      swayFreqMul: 1.28,
      spreadAngleMul: 0.94,
      interceptorTwinOffset: 0.46,
      formationSpacingMul: 0.95,
      dartingInterceptorBias: true,
      heavySpreadDronePair: false,
    },
    boss: {
      codeName: 'ORBITAL WARDEN',
      hudName: 'ORBITAL WARDEN',
      warningTitle: 'WARNING — ORBITAL WARDEN',
      wave1Subtitle: 'ORBITAL INTERCEPT',
      wave2Subtitle: 'VOID DART SWARM',
      hullHex: '#0B1426',
      hullEmissiveHex: '#061224',
      edgeHex: '#00F0FF',
      prongHex: '#8B5CF6',
      coreHex: '#E0F2FE',
      coreEmissiveHex: '#22D3EE',
      podHex: '#A855F7',
      coreOrbHex: 0x22d3ee,
      salvoCenterHex: 0x00f0ff,
      salvoWingHex: 0xa855f7,
      lockLeadHex: 0x38bdf8,
      salvoSpreadMul: 0.94,
      trackSpeedMul: 1.22,
      beamSweepWeight: 1.3,
      spreadBarrageWeight: 0.55,
      targetedLockWeight: 1.65,
      enrageTempoMul: 1.2,
    },
  },

  NEBULA: {
    id: 'NEBULA',
    indexLabel: '03',
    name: 'NEBULA',
    subtitle: 'COSMIC RIFT',
    shortBadge: 'NEB',
    urlCode: 'n',
    uiAccent: '#FF318C',
    uiSecondary: '#FF8800',
    sky: {
      act1: {
        zenith: '#16041F',
        upper: '#4C0E3E',
        horizon: '#FF477E',
        midDeck: '#5B1443',
        deepAbyss: '#1F0626',
        fogHex: '#5B1443',
        rimLightHex: '#FF8800',
        cloudTint: [1.0, 0.56, 0.76],
      },
      act2: {
        zenith: '#1D0814',
        upper: '#6D1E2E',
        horizon: '#FF8800',
        midDeck: '#75292E',
        deepAbyss: '#260B14',
        fogHex: '#75292E',
        rimLightHex: '#FDE047',
        cloudTint: [1.0, 0.74, 0.42],
      },
      act3: {
        zenith: '#10031C',
        upper: '#3C0A4E',
        horizon: '#EC1C65',
        midDeck: '#360E4C',
        deepAbyss: '#140522',
        fogHex: '#360E4C',
        rimLightHex: '#FF318C',
        cloudTint: [0.96, 0.48, 0.88],
      },
      ambientSkyHex: '#FFE4E6',
      ambientGroundHex: '#2E0B29',
      ambientIntensity: 1.4,
      sunColorHex: '#FFF7ED',
      sunIntensity: 2.25,
      rimIntensity: 1.45,
      cloudOpacityMul: 0.88,
      cloudAdditive: true,
      starfieldOpacity: 0.52,
      showPlanetHorizon: false,
      streakRgb: [1.0, 0.68, 0.36],
      streakSpeedMul: 1.06,
    },
    jet: {
      hullHex: '#FFFBEB',
      hullEmissiveHex: '#F59E0B',
      hullEmissiveIntensity: 0.2,
      hullRoughness: 0.2,
      hullMetalness: 0.34,
      trimHex: '#260824',
      trimEmissiveHex: '#140314',
      wingPanelHex: '#FF318C',
      accentHex: '#FBBF24',
      accentEmissiveHex: '#FF8800',
      canopyHex: '#FF318C',
      canopyEmissiveHex: '#EC1C65',
      canopyCoreHex: '#FEF08A',
      burnerOuterHex: '#FF318C',
      burnerMidHex: '#FDE047',
      contrailHex: '#FDBA74',
    },
    enemies: {
      hullHex: '#FEF3C7',
      hullEmissiveHex: 0x3b0d2c,
      darkHullHex: '#240824',
      primaryAccentHex: '#FF8800',
      secondaryAccentHex: '#FF318C',
      carrierAccentHex: '#FBBF24',
      thrusterHex: '#FDE047',
      droneShotHex: 0xff8800,
      interceptorShotHex: 0xff318c,
      carrierCenterShotHex: 0xfde047,
      carrierSideShotHex: 0xec1c65,
      killBurstDroneHex: 0xff8800,
      killBurstInterceptorHex: 0xff318c,
      killBurstCarrierHex: 0xfbbf24,
      speedMul: 0.94,
      swayAmpMul: 1.08,
      swayFreqMul: 0.94,
      spreadAngleMul: 1.34,
      interceptorTwinOffset: 0.85,
      formationSpacingMul: 1.14,
      dartingInterceptorBias: false,
      heavySpreadDronePair: true,
    },
    boss: {
      codeName: 'NEBULA DREADNOUGHT',
      hudName: 'NEBULA DREADNOUGHT',
      warningTitle: 'WARNING — NEBULA DREADNOUGHT',
      wave1Subtitle: 'NEBULA BREACH',
      wave2Subtitle: 'SOLAR HEAVY WING',
      hullHex: '#1F0921',
      hullEmissiveHex: '#130415',
      edgeHex: '#FF8800',
      prongHex: '#FF318C',
      coreHex: '#FEF08A',
      coreEmissiveHex: '#F59E0B',
      podHex: '#EC1C65',
      coreOrbHex: 0xff8800,
      salvoCenterHex: 0xfbbf24,
      salvoWingHex: 0xff318c,
      lockLeadHex: 0xfde047,
      salvoSpreadMul: 1.28,
      trackSpeedMul: 0.95,
      beamSweepWeight: 0.8,
      spreadBarrageWeight: 1.9,
      targetedLockWeight: 0.55,
      enrageTempoMul: 1.34,
    },
  },
});

export function isValidSectorId(val: unknown): val is SectorId {
  return val === 'STRATOSPHERE' || val === 'ORBITAL' || val === 'NEBULA';
}

export function normalizeSectorId(val: unknown): SectorId {
  if (typeof val !== 'string') {
    return DEFAULT_SECTOR_ID;
  }
  const clean = val.trim().toUpperCase();
  if (clean === 'ORBITAL' || clean === 'ORBIT' || clean === 'O' || clean === '02' || clean === '2') {
    return 'ORBITAL';
  }
  if (clean === 'NEBULA' || clean === 'NEB' || clean === 'N' || clean === '03' || clean === '3') {
    return 'NEBULA';
  }
  return 'STRATOSPHERE';
}

export function getSectorConfig(id?: SectorId | string | null): SectorConfig {
  const normalized = id && isValidSectorId(id) ? id : normalizeSectorId(id);
  return SECTORS[normalized];
}

export function getNextSectorId(current: SectorId): SectorId {
  const idx = SECTOR_ORDER.indexOf(current);
  if (idx < 0) return SECTOR_ORDER[0]!;
  return SECTOR_ORDER[(idx + 1) % SECTOR_ORDER.length]!;
}
