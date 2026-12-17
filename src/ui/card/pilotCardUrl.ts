import {
  computePilotRank,
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  normalizeSectorId,
  sanitizeCallsign,
  type PilotRank,
  type SectorId,
} from '../../state/ArcadeStore';

export type SnapshotEnemyType = 0 | 1 | 2; // 0 = Scout, 1 = Interceptor, 2 = Carrier
export type SnapshotHazardKind = 0 | 1 | 2 | 3; // 0 = player bolt, 1 = player rocket, 2 = enemy orb, 3 = impact burst
export type SnapshotBossMode = 0 | 1 | 2 | 3 | 4; // 0 = none, 1 = active hull, 2 = laser sweep, 3 = core exposed, 4 = defeated blast

/**
 * Compact highlight moment state captured during gameplay and serialized directly into
 * the `/card` QR URL so `/card` can recreate the exact sortie moment with zero backend.
 */
export interface HighlightMomentSnapshot {
  sector?: SectorId;
  act: 1 | 2 | 3;
  playerX: number;
  playerBank: number;
  weaponMask: number; // bit0=shield, bit1=overclock, bit2=double, bit3=triple, bit4=payload, bit5=refactor
  bossMode: SnapshotBossMode;
  bossX: number;
  bossZ: number;
  bossHpPct: number;
  leftCurtainX: number;
  rightCurtainX: number;
  enemies: Array<{ t: SnapshotEnemyType; x: number; z: number }>;
  projectiles: Array<{ k: SnapshotHazardKind; x: number; z: number }>;
}

export interface PilotCardSharePayload {
  callsign: string;
  score: number;
  rank: PilotRank;
  sector?: SectorId;
  bossDefeated: boolean;
  bossHpRemainingPct: number;
  maxCombo: number;
  placement?: number | null;
  snapshot?: HighlightMomentSnapshot | null;
}

const WORLD_X_MIN = -13.5;
const WORLD_X_MAX = 13.5;
const WORLD_Z_MIN = -44.0;
const WORLD_Z_MAX = 10.0;

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function encBase36Slot(val: number, min: number, max: number): string {
  const norm = clampVal((val - min) / (max - min), 0, 1);
  return Math.round(norm * 35).toString(36);
}

function decBase36Slot(ch: string, min: number, max: number, fallback: number): number {
  const n = parseInt(ch, 36);
  if (Number.isNaN(n) || n < 0 || n > 35) return fallback;
  return Number((min + (n / 35) * (max - min)).toFixed(2));
}

/**
 * Encodes a `HighlightMomentSnapshot` into a ~30–50 char URL-safe `[0-9a-z.]` token
 * requiring zero percent-escaping inside QR query strings.
 */
export function encodeHighlightMoment(snap: HighlightMomentSnapshot): string {
  const act = snap.act === 2 ? '2' : snap.act === 3 ? '3' : '1';
  const px = encBase36Slot(snap.playerX, WORLD_X_MIN, WORLD_X_MAX);
  const bank = encBase36Slot(snap.playerBank, -1, 1);
  const mask = clampVal(Math.round(snap.weaponMask), 0, 63)
    .toString(36)
    .padStart(2, '0');
  const secCode = getSectorConfig(snap.sector ?? DEFAULT_SECTOR_ID).urlCode;

  const head = `1${act}${px}${bank}${mask}${secCode}`;

  const bossPart =
    snap.bossMode === 0
      ? '0'
      : `${snap.bossMode}${encBase36Slot(snap.bossX, WORLD_X_MIN, WORLD_X_MAX)}${encBase36Slot(
          snap.bossZ,
          WORLD_Z_MIN,
          WORLD_Z_MAX,
        )}${encBase36Slot(snap.bossHpPct, 0, 100)}${encBase36Slot(
          snap.leftCurtainX,
          WORLD_X_MIN,
          WORLD_X_MAX,
        )}${encBase36Slot(snap.rightCurtainX, WORLD_X_MIN, WORLD_X_MAX)}`;

  const enemyPart = snap.enemies
    .slice(0, 5)
    .map(
      (e) =>
        `${clampVal(Math.round(e.t), 0, 2)}${encBase36Slot(
          e.x,
          WORLD_X_MIN,
          WORLD_X_MAX,
        )}${encBase36Slot(e.z, WORLD_Z_MIN, WORLD_Z_MAX)}`,
    )
    .join('');

  const projPart = snap.projectiles
    .slice(0, 7)
    .map(
      (p) =>
        `${clampVal(Math.round(p.k), 0, 3)}${encBase36Slot(
          p.x,
          WORLD_X_MIN,
          WORLD_X_MAX,
        )}${encBase36Slot(p.z, WORLD_Z_MIN, WORLD_Z_MAX)}`,
    )
    .join('');

  return `${head}.${bossPart}.${enemyPart}.${projPart}`;
}

export function decodeHighlightMoment(raw: string | null | undefined): HighlightMomentSnapshot | null {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.trim().toLowerCase().split('.');
  if (parts.length < 2) return null;

  const head = parts[0]!;
  if (head.length < 6 || head[0] !== '1') return null;

  const actNum = Number(head[1]);
  const act: 1 | 2 | 3 = actNum === 2 ? 2 : actNum === 3 ? 3 : 1;
  const playerX = decBase36Slot(head[2]!, WORLD_X_MIN, WORLD_X_MAX, 0);
  const playerBank = decBase36Slot(head[3]!, -1, 1, 0);
  const parsedMask = parseInt(head.slice(4, 6), 36);
  const weaponMask = Number.isNaN(parsedMask) ? 0 : clampVal(parsedMask, 0, 63);
  const sector = head.length >= 7 ? normalizeSectorId(head[6]) : DEFAULT_SECTOR_ID;

  const bossStr = parts[1] ?? '0';
  let bossMode: SnapshotBossMode = 0;
  let bossX = 0;
  let bossZ = -24;
  let bossHpPct = 100;
  let leftCurtainX = -4.9;
  let rightCurtainX = 4.9;

  if (bossStr.length >= 6 && bossStr[0] !== '0') {
    const bm = Number(bossStr[0]);
    if (bm === 1 || bm === 2 || bm === 3 || bm === 4) {
      bossMode = bm;
    }
    bossX = decBase36Slot(bossStr[1]!, WORLD_X_MIN, WORLD_X_MAX, 0);
    bossZ = decBase36Slot(bossStr[2]!, WORLD_Z_MIN, WORLD_Z_MAX, -24);
    bossHpPct = Math.round(decBase36Slot(bossStr[3]!, 0, 100, 50));
    leftCurtainX = decBase36Slot(bossStr[4]!, WORLD_X_MIN, WORLD_X_MAX, -4.9);
    rightCurtainX = decBase36Slot(bossStr[5]!, WORLD_X_MIN, WORLD_X_MAX, 4.9);
  }

  const enemyStr = parts[2] ?? '';
  const enemies: HighlightMomentSnapshot['enemies'] = [];
  for (let i = 0; i + 2 < enemyStr.length && enemies.length < 5; i += 3) {
    const tRaw = Number(enemyStr[i]);
    const t: SnapshotEnemyType = tRaw === 1 ? 1 : tRaw === 2 ? 2 : 0;
    const x = decBase36Slot(enemyStr[i + 1]!, WORLD_X_MIN, WORLD_X_MAX, 0);
    const z = decBase36Slot(enemyStr[i + 2]!, WORLD_Z_MIN, WORLD_Z_MAX, -18);
    enemies.push({ t, x, z });
  }

  const projStr = parts[3] ?? '';
  const projectiles: HighlightMomentSnapshot['projectiles'] = [];
  for (let i = 0; i + 2 < projStr.length && projectiles.length < 7; i += 3) {
    const kRaw = Number(projStr[i]);
    const k: SnapshotHazardKind = kRaw === 1 ? 1 : kRaw === 2 ? 2 : kRaw === 3 ? 3 : 0;
    const x = decBase36Slot(projStr[i + 1]!, WORLD_X_MIN, WORLD_X_MAX, 0);
    const z = decBase36Slot(projStr[i + 2]!, WORLD_Z_MIN, WORLD_Z_MAX, -10);
    projectiles.push({ k, x, z });
  }

  return {
    sector,
    act,
    playerX,
    playerBank,
    weaponMask,
    bossMode,
    bossX,
    bossZ,
    bossHpPct,
    leftCurtainX,
    rightCurtainX,
    enemies,
    projectiles,
  };
}

/**
 * Builds a deterministic fallback snapshot from run telemetry when a link was opened
 * with basic stats query params only.
 */
export function synthesizeFallbackSnapshot(payload: {
  score: number;
  bossDefeated: boolean;
  bossHpRemainingPct: number;
  maxCombo: number;
  sector?: SectorId;
}): HighlightMomentSnapshot {
  const isBossMoment = payload.bossDefeated || payload.bossHpRemainingPct < 98;
  return {
    sector: normalizeSectorId(payload.sector),
    act: isBossMoment ? 3 : payload.score >= 35_000 ? 2 : 1,
    playerX: 1.4,
    playerBank: -0.35,
    weaponMask: (payload.maxCombo >= 4 ? 1 : 0) | 8 | (payload.score >= 70_000 ? 32 : 2),
    bossMode: payload.bossDefeated ? 4 : isBossMoment ? 3 : 0,
    bossX: 0.6,
    bossZ: -23.5,
    bossHpPct: payload.bossDefeated ? 0 : payload.bossHpRemainingPct,
    leftCurtainX: -5.2,
    rightCurtainX: 5.2,
    enemies: isBossMoment
      ? []
      : [
          { t: 1, x: -4.8, z: -20 },
          { t: 2, x: 0.8, z: -26 },
          { t: 1, x: 5.4, z: -17 },
        ],
    projectiles: [
      { k: 0, x: 1.4, z: -8 },
      { k: 1, x: -1.6, z: -14 },
      { k: 2, x: -3.2, z: -6 },
      { k: 2, x: 4.1, z: -4 },
      { k: 3, x: 0.8, z: -22 },
    ],
  };
}

/**
 * Resolves the active origin dynamically from `window.location.origin`
 * (never a hardcoded host) so hosted QR links work out-of-the-box with zero backend.
 */
export function resolveHostedOrigin(explicitOrigin?: string): string {
  if (explicitOrigin && explicitOrigin.trim().length > 0) {
    return explicitOrigin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}

/**
 * Builds the zero-backend `/card` URL encoding the pilot's run telemetry and
 * highlight moment coordinates in query parameters.
 */
export function buildPilotCardUrl(
  payload: PilotCardSharePayload,
  explicitOrigin?: string,
): string {
  const origin = resolveHostedOrigin(explicitOrigin);
  const callsign = sanitizeCallsign(payload.callsign);
  const score = Math.max(0, Math.floor(Number.isFinite(payload.score) ? payload.score : 0));
  const bossDefeated = Boolean(payload.bossDefeated);
  const bossHp = bossDefeated
    ? 0
    : Math.max(1, Math.min(100, Math.round(payload.bossHpRemainingPct || 100)));
  const combo = Math.max(1, Math.min(8, Number.isFinite(payload.maxCombo) ? payload.maxCombo : 1));
  const rank = payload.rank || computePilotRank(score, bossDefeated);
  const sector = normalizeSectorId(payload.sector ?? payload.snapshot?.sector);

  const params = new URLSearchParams();
  params.set('c', callsign);
  params.set('s', String(score));
  params.set('r', rank);
  params.set('sec', getSectorConfig(sector).urlCode);
  params.set('b', String(bossHp));
  params.set('d', bossDefeated ? '1' : '0');
  params.set('m', combo.toFixed(1));
  if (payload.placement && payload.placement >= 1) {
    params.set('p', String(Math.floor(payload.placement)));
  }
  if (payload.snapshot) {
    params.set('snap', encodeHighlightMoment({ ...payload.snapshot, sector }));
  }

  return `${origin}/card?${params.toString()}`;
}

function parseRankParam(raw: string | null, score: number, bossDefeated: boolean): PilotRank {
  if (!raw) {
    return computePilotRank(score, bossDefeated);
  }
  const upper = raw.toUpperCase();
  if (upper === 'S+' || upper === 'S ') {
    return 'S+';
  }
  const trimmed = upper.trim();
  if (trimmed === 'S' || trimmed === 'A' || trimmed === 'B' || trimmed === 'C') {
    return trimmed;
  }
  return computePilotRank(score, bossDefeated);
}

/**
 * Parses `/card` URL query parameters (both compact QR keys and full readable keys)
 * into a validated `PilotCardSharePayload` including the decoded highlight snapshot.
 */
export function parsePilotCardSearchParams(
  input: URLSearchParams | string,
): PilotCardSharePayload {
  const params = typeof input === 'string' ? new URLSearchParams(input) : input;

  const rawCallsign = params.get('callsign') ?? params.get('c') ?? params.get('pilot') ?? 'ACE';
  const callsign = sanitizeCallsign(rawCallsign);

  const rawScore = Number(params.get('score') ?? params.get('s') ?? '0');
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.floor(rawScore)) : 0;

  const rawDefeated = (
    params.get('defeated') ??
    params.get('d') ??
    params.get('bossDefeated') ??
    params.get('boss') ??
    ''
  )
    .trim()
    .toLowerCase();

  const rawBossHpStr =
    params.get('bossHp') ?? params.get('b') ?? params.get('hp') ?? params.get('bossHpRemainingPct');
  const parsedBossHp = rawBossHpStr !== null ? Number(rawBossHpStr) : NaN;

  const bossDefeated =
    rawDefeated === '1' ||
    rawDefeated === 'true' ||
    rawDefeated === 'yes' ||
    rawDefeated === 'defeated' ||
    rawDefeated === 'slain' ||
    (Number.isFinite(parsedBossHp) && parsedBossHp <= 0);

  const bossHpRemainingPct = bossDefeated
    ? 0
    : Number.isFinite(parsedBossHp)
      ? Math.max(1, Math.min(100, Math.round(parsedBossHp)))
      : 100;

  const rawCombo = Number(params.get('combo') ?? params.get('m') ?? params.get('maxCombo') ?? '1');
  const maxCombo = Number.isFinite(rawCombo)
    ? Math.max(1, Math.min(8, Number(rawCombo.toFixed(1))))
    : 1;

  const rank = parseRankParam(params.get('rank') ?? params.get('r'), score, bossDefeated);

  const rawPlace = params.get('place') ?? params.get('p') ?? params.get('placement');
  const parsedPlace = rawPlace !== null ? Math.floor(Number(rawPlace)) : NaN;
  const placement = Number.isFinite(parsedPlace) && parsedPlace >= 1 ? parsedPlace : null;

  const rawSnapshot = decodeHighlightMoment(params.get('snap'));
  const rawSectorParam = params.get('sec') ?? params.get('sector') ?? params.get('space');
  const sector =
    rawSectorParam !== null
      ? normalizeSectorId(rawSectorParam)
      : normalizeSectorId(rawSnapshot?.sector);
  const snapshot = rawSnapshot ? { ...rawSnapshot, sector } : null;

  return {
    callsign,
    score,
    rank,
    sector,
    bossDefeated,
    bossHpRemainingPct,
    maxCombo,
    placement,
    snapshot,
  };
}
