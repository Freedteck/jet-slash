import { useSyncExternalStore } from 'react';
import {
  ATTRACT_SECTOR_CYCLE_SEC,
  DEFAULT_SECTOR_ID,
  getNextSectorId,
  getSectorConfig,
  isValidSectorId,
  normalizeSectorId,
  SECTOR_ORDER,
  SECTORS,
  type SectorConfig,
  type SectorId,
} from '../engine/core/SectorConfig';

export {
  ATTRACT_SECTOR_CYCLE_SEC,
  DEFAULT_SECTOR_ID,
  getNextSectorId,
  getSectorConfig,
  isValidSectorId,
  normalizeSectorId,
  SECTOR_ORDER,
  SECTORS,
  type SectorConfig,
  type SectorId,
};

export type GamePhase = 'ATTRACT' | 'LAUNCHING' | 'PLAYING' | 'SCORE_CARD';

export type RunDurationSec = 60 | 75;

export type PowerUpType =
  | 'OVERCLOCK'     // 2x primary fire rate
  | 'DOUBLE_SHOT'   // Parallel twin bolts
  | 'MULTI_THREAD'  // 3-way angled spread
  | 'PAYLOAD'       // Wing-mounted AoE rockets
  | 'REFACTOR'      // Continuous piercing laser beam
  | 'FIREWALL';     // 2-charge diegetic hexagonal shield dome

export type PilotRank = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface OperatorConfig {
  runDurationSec: RunDurationSec;
  muted: boolean;
  masterVolume: number;
  autoReturnAttract: boolean;
}

export interface RunSummary {
  score: number;
  rank: PilotRank;
  sector: SectorId;
  maxCombo: number;
  kills: number;
  squadronWipes: number;
  powerUpsCollected: number;
  bossDefeated: boolean;
  bossHpRemainingPct: number;
  durationPlayedSec: number;
  configuredDurationSec: RunDurationSec;
}

export interface LeaderboardEntry extends RunSummary {
  id: string;
  callsign: string;
  createdAtIso: string;
}

export interface HudImperativeSink {
  updateFrame(snapshot: {
    score: number;
    timeRemainingSec: number;
    combo: number;
    comboProgress01: number;
    shieldCharges: number;
    activeTimers: Partial<Record<Exclude<PowerUpType, 'FIREWALL'>, number>>;
    bossActive: boolean;
    bossHp01: number;
    bossCoreExposed: boolean;
    bossName?: string;
    bossAccentHex?: string;
  }): void;
  triggerBanner(title: string, subtitle?: string, tone?: 'c9' | 'jb' | 'boss'): void;
  spawnScorePopup(ndcX: number, ndcY: number, label: string, accent: string): void;
  triggerHitFlash?(kind: 'shield' | 'damage'): void;
}

export const STORAGE_KEYS = {
  leaderboard: 'jetslash.leaderboard.v2',
  config: 'jetslash.operatorConfig.v1',
} as const;

export const BROADCAST_CHANNEL_NAME = 'jetslash-arcade';
export const MAX_LEADERBOARD_ENTRIES = 10;

export const DEFAULT_OPERATOR_CONFIG: Readonly<OperatorConfig> = Object.freeze({
  runDurationSec: 75,
  muted: false,
  masterVolume: 0.8,
  autoReturnAttract: true,
});

export function computePilotRank(score: number, bossDefeated = false): PilotRank {
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  if ((bossDefeated && safeScore >= 110_000) || safeScore >= 140_000) {
    return 'S+';
  }
  if (safeScore >= 85_000 || (bossDefeated && safeScore >= 72_000)) {
    return 'S';
  }
  if (safeScore >= 50_000) {
    return 'A';
  }
  if (safeScore >= 25_000) {
    return 'B';
  }
  return 'C';
}

export function sanitizeCallsign(raw: string): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 6);

  if (cleaned.length === 0) {
    return 'SKY9';
  }
  if (cleaned.length < 3) {
    return cleaned.padEnd(3, 'X');
  }
  return cleaned;
}

export const SEEDED_RIVAL_ENTRIES: readonly LeaderboardEntry[] = Object.freeze([
  {
    id: 'seed-1',
    callsign: 'ACE',
    score: 148_400,
    rank: 'S+',
    sector: 'STRATOSPHERE',
    maxCombo: 8,
    kills: 94,
    squadronWipes: 9,
    powerUpsCollected: 7,
    bossDefeated: true,
    bossHpRemainingPct: 0,
    durationPlayedSec: 68.4,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:00:00.000Z',
  },
  {
    id: 'seed-2',
    callsign: 'VIPER',
    score: 126_850,
    rank: 'S+',
    sector: 'ORBITAL',
    maxCombo: 8,
    kills: 86,
    squadronWipes: 8,
    powerUpsCollected: 6,
    bossDefeated: true,
    bossHpRemainingPct: 0,
    durationPlayedSec: 72.9,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:05:00.000Z',
  },
  {
    id: 'seed-3',
    callsign: 'NOVA',
    score: 96_200,
    rank: 'S',
    sector: 'NEBULA',
    maxCombo: 7,
    kills: 79,
    squadronWipes: 7,
    powerUpsCollected: 6,
    bossDefeated: false,
    bossHpRemainingPct: 9,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:10:00.000Z',
  },
  {
    id: 'seed-4',
    callsign: 'ECHO',
    score: 78_900,
    rank: 'A',
    sector: 'STRATOSPHERE',
    maxCombo: 6,
    kills: 71,
    squadronWipes: 6,
    powerUpsCollected: 5,
    bossDefeated: false,
    bossHpRemainingPct: 22,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:15:00.000Z',
  },
  {
    id: 'seed-5',
    callsign: 'APEX',
    score: 64_500,
    rank: 'A',
    sector: 'ORBITAL',
    maxCombo: 5,
    kills: 63,
    squadronWipes: 5,
    powerUpsCollected: 5,
    bossDefeated: false,
    bossHpRemainingPct: 34,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:20:00.000Z',
  },
  {
    id: 'seed-6',
    callsign: 'GHOST',
    score: 52_300,
    rank: 'A',
    sector: 'NEBULA',
    maxCombo: 4,
    kills: 55,
    squadronWipes: 4,
    powerUpsCollected: 4,
    bossDefeated: false,
    bossHpRemainingPct: 46,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:25:00.000Z',
  },
  {
    id: 'seed-7',
    callsign: 'ZERO',
    score: 41_750,
    rank: 'B',
    sector: 'STRATOSPHERE',
    maxCombo: 4,
    kills: 48,
    squadronWipes: 3,
    powerUpsCollected: 4,
    bossDefeated: false,
    bossHpRemainingPct: 58,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:30:00.000Z',
  },
  {
    id: 'seed-8',
    callsign: 'BLITZ',
    score: 33_100,
    rank: 'B',
    sector: 'ORBITAL',
    maxCombo: 3,
    kills: 41,
    squadronWipes: 2,
    powerUpsCollected: 3,
    bossDefeated: false,
    bossHpRemainingPct: 69,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:35:00.000Z',
  },
  {
    id: 'seed-9',
    callsign: 'SKY',
    score: 26_400,
    rank: 'B',
    sector: 'STRATOSPHERE',
    maxCombo: 3,
    kills: 35,
    squadronWipes: 2,
    powerUpsCollected: 3,
    bossDefeated: false,
    bossHpRemainingPct: 77,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:40:00.000Z',
  },
  {
    id: 'seed-10',
    callsign: 'ROOK',
    score: 19_800,
    rank: 'C',
    sector: 'NEBULA',
    maxCombo: 2,
    kills: 28,
    squadronWipes: 1,
    powerUpsCollected: 2,
    bossDefeated: false,
    bossHpRemainingPct: 86,
    durationPlayedSec: 75,
    configuredDurationSec: 75,
    createdAtIso: '2026-05-01T09:45:00.000Z',
  },
]);

export function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  if (a.bossDefeated !== b.bossDefeated) {
    return a.bossDefeated ? -1 : 1;
  }
  if (b.maxCombo !== a.maxCombo) {
    return b.maxCombo - a.maxCombo;
  }
  return a.createdAtIso.localeCompare(b.createdAtIso);
}

export function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeLeaderboardCsv(entries: readonly LeaderboardEntry[]): string {
  const header = [
    'Placement',
    'Callsign',
    'Score',
    'Rank',
    'Sector',
    'MaxCombo',
    'Kills',
    'SquadronWipes',
    'PowerUpsCollected',
    'BossDefeated',
    'BossHpRemainingPct',
    'DurationPlayedSec',
    'ConfiguredDurationSec',
    'CreatedAtIso',
  ].join(',');

  const rows = entries.map((entry, idx) =>
    [
      idx + 1,
      entry.callsign,
      entry.score,
      entry.rank,
      entry.sector,
      entry.maxCombo,
      entry.kills,
      entry.squadronWipes,
      entry.powerUpsCollected,
      entry.bossDefeated ? 'YES' : 'NO',
      entry.bossHpRemainingPct,
      entry.durationPlayedSec.toFixed(1),
      entry.configuredDurationSec,
      entry.createdAtIso,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header, ...rows].join('\r\n');
}

type SyncMessage =
  | { type: 'LEADERBOARD_UPDATED'; entries: LeaderboardEntry[] }
  | { type: 'CONFIG_UPDATED'; config: OperatorConfig };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isValidRank(val: unknown): val is PilotRank {
  return val === 'S+' || val === 'S' || val === 'A' || val === 'B' || val === 'C';
}

function normalizeEntry(raw: unknown): LeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.score !== 'number' || !Number.isFinite(obj.score)) {
    return null;
  }
  const score = Math.max(0, Math.floor(obj.score));
  const bossDefeated = Boolean(obj.bossDefeated);
  const rank = isValidRank(obj.rank) ? obj.rank : computePilotRank(score, bossDefeated);
  const configuredDurationSec: RunDurationSec = obj.configuredDurationSec === 60 ? 60 : 75;
  const rawHp = typeof obj.bossHpRemainingPct === 'number' && Number.isFinite(obj.bossHpRemainingPct)
    ? obj.bossHpRemainingPct
    : bossDefeated
      ? 0
      : 100;

  return {
    id: typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    callsign: typeof obj.callsign === 'string' && obj.callsign.trim().length > 0 ? sanitizeCallsign(obj.callsign) : 'SKY9',
    score,
    rank,
    sector: normalizeSectorId(obj.sector),
    maxCombo: typeof obj.maxCombo === 'number' && Number.isFinite(obj.maxCombo) ? Math.max(1, Math.min(8, Number(obj.maxCombo))) : 1,
    kills: typeof obj.kills === 'number' && Number.isFinite(obj.kills) ? Math.max(0, Math.floor(obj.kills)) : 0,
    squadronWipes: typeof obj.squadronWipes === 'number' && Number.isFinite(obj.squadronWipes) ? Math.max(0, Math.floor(obj.squadronWipes)) : 0,
    powerUpsCollected: typeof obj.powerUpsCollected === 'number' && Number.isFinite(obj.powerUpsCollected) ? Math.max(0, Math.floor(obj.powerUpsCollected)) : 0,
    bossDefeated,
    bossHpRemainingPct: bossDefeated ? 0 : Math.max(1, Math.min(100, Math.round(rawHp))),
    durationPlayedSec: typeof obj.durationPlayedSec === 'number' && Number.isFinite(obj.durationPlayedSec) ? Math.max(0, obj.durationPlayedSec) : configuredDurationSec,
    configuredDurationSec,
    createdAtIso: typeof obj.createdAtIso === 'string' && obj.createdAtIso.length > 0 ? obj.createdAtIso : new Date().toISOString(),
  };
}

function normalizeConfig(raw: unknown): OperatorConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_OPERATOR_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const runDurationSec: RunDurationSec = obj.runDurationSec === 60 ? 60 : 75;
  const muted = typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_OPERATOR_CONFIG.muted;
  const masterVolume =
    typeof obj.masterVolume === 'number' && Number.isFinite(obj.masterVolume)
      ? Math.max(0, Math.min(1, obj.masterVolume))
      : DEFAULT_OPERATOR_CONFIG.masterVolume;
  const autoReturnAttract =
    typeof obj.autoReturnAttract === 'boolean' ? obj.autoReturnAttract : DEFAULT_OPERATOR_CONFIG.autoReturnAttract;

  return {
    runDurationSec,
    muted,
    masterVolume,
    autoReturnAttract,
  };
}

export interface ArcadeSnapshot {
  leaderboard: readonly LeaderboardEntry[];
  config: Readonly<OperatorConfig>;
}

export class ArcadeStore {
  private readonly storage: StorageLike | null;
  private channel: BroadcastChannel | null = null;
  private leaderboard: LeaderboardEntry[];
  private config: OperatorConfig;
  private snapshot: ArcadeSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly boundStorageHandler: ((ev: StorageEvent) => void) | null;

  constructor(options?: { storage?: StorageLike | null; channelName?: string }) {
    this.storage = options?.storage !== undefined ? options.storage : getDefaultStorage();
    this.leaderboard = this.loadLeaderboardFromStorage();
    this.config = this.loadConfigFromStorage();
    this.snapshot = {
      leaderboard: this.leaderboard,
      config: this.config,
    };

    const channelName = options?.channelName ?? BROADCAST_CHANNEL_NAME;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(channelName);
        this.channel.onmessage = (event: MessageEvent<SyncMessage>) => {
          this.handleSyncMessage(event.data);
        };
      } catch {
        this.channel = null;
      }
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this.boundStorageHandler = (event: StorageEvent) => {
        if (event.key === STORAGE_KEYS.leaderboard) {
          this.leaderboard = this.loadLeaderboardFromStorage();
          this.refreshSnapshotAndNotify();
        } else if (event.key === STORAGE_KEYS.config) {
          this.config = this.loadConfigFromStorage();
          this.refreshSnapshotAndNotify();
        }
      };
      window.addEventListener('storage', this.boundStorageHandler);
    } else {
      this.boundStorageHandler = null;
    }
  }

  private loadLeaderboardFromStorage(): LeaderboardEntry[] {
    if (!this.storage) {
      return [...SEEDED_RIVAL_ENTRIES].sort(compareLeaderboardEntries).slice(0, MAX_LEADERBOARD_ENTRIES);
    }
    try {
      const raw = this.storage.getItem(STORAGE_KEYS.leaderboard);
      if (raw === null) {
        const seeded = [...SEEDED_RIVAL_ENTRIES].sort(compareLeaderboardEntries).slice(0, MAX_LEADERBOARD_ENTRIES);
        this.safeWriteStorage(STORAGE_KEYS.leaderboard, JSON.stringify(seeded));
        return seeded;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [...SEEDED_RIVAL_ENTRIES].sort(compareLeaderboardEntries).slice(0, MAX_LEADERBOARD_ENTRIES);
      }
      if (parsed.length === 0) {
        return [];
      }
      const normalized = parsed
        .map(normalizeEntry)
        .filter((item): item is LeaderboardEntry => item !== null)
        .sort(compareLeaderboardEntries)
        .slice(0, MAX_LEADERBOARD_ENTRIES);

      if (normalized.length === 0) {
        return [...SEEDED_RIVAL_ENTRIES].sort(compareLeaderboardEntries).slice(0, MAX_LEADERBOARD_ENTRIES);
      }
      return normalized;
    } catch {
      return [...SEEDED_RIVAL_ENTRIES].sort(compareLeaderboardEntries).slice(0, MAX_LEADERBOARD_ENTRIES);
    }
  }

  private loadConfigFromStorage(): OperatorConfig {
    if (!this.storage) {
      return { ...DEFAULT_OPERATOR_CONFIG };
    }
    try {
      const raw = this.storage.getItem(STORAGE_KEYS.config);
      if (raw === null) {
        this.safeWriteStorage(STORAGE_KEYS.config, JSON.stringify(DEFAULT_OPERATOR_CONFIG));
        return { ...DEFAULT_OPERATOR_CONFIG };
      }
      const parsed: unknown = JSON.parse(raw);
      return normalizeConfig(parsed);
    } catch {
      return { ...DEFAULT_OPERATOR_CONFIG };
    }
  }

  private safeWriteStorage(key: string, payload: string): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(key, payload);
    } catch {
      // Ignore quota / kiosk write restrictions gracefully
    }
  }

  private handleSyncMessage(data: SyncMessage | undefined): void {
    if (!data || typeof data !== 'object') {
      return;
    }
    if (data.type === 'LEADERBOARD_UPDATED' && Array.isArray(data.entries)) {
      this.leaderboard = data.entries
        .map(normalizeEntry)
        .filter((item): item is LeaderboardEntry => item !== null)
        .sort(compareLeaderboardEntries)
        .slice(0, MAX_LEADERBOARD_ENTRIES);
      this.refreshSnapshotAndNotify();
    } else if (data.type === 'CONFIG_UPDATED' && data.config) {
      this.config = normalizeConfig(data.config);
      this.refreshSnapshotAndNotify();
    }
  }

  private postSyncMessage(message: SyncMessage): void {
    if (!this.channel) {
      return;
    }
    try {
      this.channel.postMessage(message);
    } catch {
      // Ignore closed channel errors
    }
  }

  private refreshSnapshotAndNotify(): void {
    this.snapshot = {
      leaderboard: this.leaderboard,
      config: this.config,
    };
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getSnapshot = (): ArcadeSnapshot => this.snapshot;

  public getLeaderboard(): readonly LeaderboardEntry[] {
    return this.leaderboard;
  }

  public getConfig(): Readonly<OperatorConfig> {
    return this.config;
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public submitScore(
    callsign: string,
    summary: RunSummary,
    createdAtIso = new Date().toISOString(),
  ): { entry: LeaderboardEntry; placement: number | null } {
    const cleanScore = Number.isFinite(summary.score) ? Math.max(0, Math.floor(summary.score)) : 0;
    const bossDefeated = Boolean(summary.bossDefeated);
    const entry: LeaderboardEntry = {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      callsign: sanitizeCallsign(callsign),
      score: cleanScore,
      rank: computePilotRank(cleanScore, bossDefeated),
      sector: normalizeSectorId(summary.sector),
      maxCombo: Math.max(1, Math.min(8, Number.isFinite(summary.maxCombo) ? summary.maxCombo : 1)),
      kills: Math.max(0, Math.floor(summary.kills || 0)),
      squadronWipes: Math.max(0, Math.floor(summary.squadronWipes || 0)),
      powerUpsCollected: Math.max(0, Math.floor(summary.powerUpsCollected || 0)),
      bossDefeated,
      bossHpRemainingPct: bossDefeated
        ? 0
        : Math.max(1, Math.min(100, Math.round(summary.bossHpRemainingPct || 100))),
      durationPlayedSec: Math.max(0, Number(summary.durationPlayedSec) || 0),
      configuredDurationSec: summary.configuredDurationSec === 60 ? 60 : 75,
      createdAtIso,
    };

    const next = [...this.leaderboard, entry]
      .sort(compareLeaderboardEntries)
      .slice(0, MAX_LEADERBOARD_ENTRIES);

    const index = next.findIndex((item) => item.id === entry.id);
    this.leaderboard = next;
    this.safeWriteStorage(STORAGE_KEYS.leaderboard, JSON.stringify(this.leaderboard));
    this.postSyncMessage({ type: 'LEADERBOARD_UPDATED', entries: this.leaderboard });
    this.refreshSnapshotAndNotify();

    return {
      entry,
      placement: index >= 0 ? index + 1 : null,
    };
  }

  public updateConfig(patch: Partial<OperatorConfig>): Readonly<OperatorConfig> {
    this.config = normalizeConfig({
      ...this.config,
      ...patch,
    });
    this.safeWriteStorage(STORAGE_KEYS.config, JSON.stringify(this.config));
    this.postSyncMessage({ type: 'CONFIG_UPDATED', config: this.config });
    this.refreshSnapshotAndNotify();
    return this.config;
  }

  public clearLeaderboard(): void {
    this.leaderboard = [];
    this.safeWriteStorage(STORAGE_KEYS.leaderboard, JSON.stringify([]));
    this.postSyncMessage({ type: 'LEADERBOARD_UPDATED', entries: [] });
    this.refreshSnapshotAndNotify();
  }

  public seedDemoScores(): readonly LeaderboardEntry[] {
    this.leaderboard = [...SEEDED_RIVAL_ENTRIES]
      .sort(compareLeaderboardEntries)
      .slice(0, MAX_LEADERBOARD_ENTRIES);
    this.safeWriteStorage(STORAGE_KEYS.leaderboard, JSON.stringify(this.leaderboard));
    this.postSyncMessage({ type: 'LEADERBOARD_UPDATED', entries: this.leaderboard });
    this.refreshSnapshotAndNotify();
    return this.leaderboard;
  }

  public exportLeaderboardCsv(): string {
    return serializeLeaderboardCsv(this.leaderboard);
  }

  public dispose(): void {
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore
      }
      this.channel = null;
    }
    if (this.boundStorageHandler && typeof window !== 'undefined') {
      window.removeEventListener('storage', this.boundStorageHandler);
    }
    this.listeners.clear();
  }
}

export const arcadeStore = new ArcadeStore();

export function useArcadeStore(): ArcadeSnapshot {
  return useSyncExternalStore(arcadeStore.subscribe, arcadeStore.getSnapshot, arcadeStore.getSnapshot);
}
