import { afterEach, describe, expect, it } from 'vitest';
import {
  ArcadeStore,
  computePilotRank,
  escapeCsvCell,
   sanitizeCallsign,
  SEEDED_RIVAL_ENTRIES,
  serializeLeaderboardCsv,
  STORAGE_KEYS,
  type LeaderboardEntry,
  type RunSummary,
  type StorageLike,
} from '../state/ArcadeStore';
import { encodeQrMatrix } from '../ui/card/qrEncoder';
import { buildPilotCardUrl, parsePilotCardSearchParams } from '../ui/card/pilotCardUrl';

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  public setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function makeSummary(overrides: Partial<RunSummary> = {}): RunSummary {
  const score = overrides.score ?? 62_000;
  const bossDefeated = overrides.bossDefeated ?? false;
  return {
    score,
    rank: overrides.rank ?? computePilotRank(score, bossDefeated),
    sector: overrides.sector ?? 'STRATOSPHERE',
    maxCombo: overrides.maxCombo ?? 5,
    kills: overrides.kills ?? 58,
    squadronWipes: overrides.squadronWipes ?? 4,
    powerUpsCollected: overrides.powerUpsCollected ?? 4,
    bossDefeated,
    bossHpRemainingPct: bossDefeated ? 0 : (overrides.bossHpRemainingPct ?? 31),
    durationPlayedSec: overrides.durationPlayedSec ?? 75,
    configuredDurationSec: overrides.configuredDurationSec ?? 75,
  };
}

describe('ArcadeStore & Leaderboard Utilities', () => {
  const activeStores: ArcadeStore[] = [];

  afterEach(() => {
    while (activeStores.length > 0) {
      activeStores.pop()?.dispose();
    }
  });

  it('computes deterministic pilot ranks across S+, S, A, B, and C cutoffs', () => {
    expect(computePilotRank(12_400, false)).toBe('C');
    expect(computePilotRank(25_000, false)).toBe('B');
    expect(computePilotRank(50_000, false)).toBe('A');
    expect(computePilotRank(85_000, false)).toBe('S');
    expect(computePilotRank(74_000, true)).toBe('S');
    expect(computePilotRank(115_000, true)).toBe('S+');
    expect(computePilotRank(142_000, false)).toBe('S+');
  });

  it('sanitizes callsigns to 3-6 uppercase arcade characters', () => {
    expect(sanitizeCallsign('  c9_ace!@# ')).toBe('C9_ACE');
    expect(sanitizeCallsign('ab')).toBe('ABX');
    expect(sanitizeCallsign('')).toBe('SKY9');
    expect(sanitizeCallsign('jetbrains2026')).toBe('JETBRA');
  });

  it('falls back gracefully to seeded rival scores and default config when storage is empty or corrupted', () => {
    const corrupted = new MemoryStorage();
    corrupted.setItem(STORAGE_KEYS.leaderboard, '{not-valid-json');
    corrupted.setItem(STORAGE_KEYS.config, '{"runDurationSec":999,"masterVolume":"loud"}');

    const store = new ArcadeStore({ storage: corrupted, channelName: 'test-corrupt' });
    activeStores.push(store);

    expect(store.getLeaderboard()).toHaveLength(10);
    expect(store.getLeaderboard()[0]?.callsign).toBe(SEEDED_RIVAL_ENTRIES[0]?.callsign);
    expect(store.getConfig().runDurationSec).toBe(75);
    expect(store.getConfig().masterVolume).toBe(0.8);
    expect(store.getConfig().muted).toBe(false);
  });

  it('sorts scores descending, applies tie-breakers, and truncates strictly to Top 10', () => {
    const storage = new MemoryStorage();
    const store = new ArcadeStore({ storage, channelName: 'test-ranking' });
    activeStores.push(store);

    store.clearLeaderboard();
    expect(store.getLeaderboard()).toHaveLength(0);

    for (let i = 1; i <= 12; i += 1) {
      store.submitScore(
        `PLT${i}`,
        makeSummary({ score: i * 10_000, maxCombo: Math.min(8, i) }),
        `2026-05-02T10:${String(i).padStart(2, '0')}:00.000Z`,
      );
    }

    const board = store.getLeaderboard();
    expect(board).toHaveLength(10);
    expect(board[0]?.score).toBe(120_000);
    expect(board[9]?.score).toBe(30_000);

    // Low score outside Top 10 returns null placement
    const miss = store.submitScore('LOWBIE', makeSummary({ score: 15_000 }));
    expect(miss.placement).toBeNull();
    expect(store.getLeaderboard()).toHaveLength(10);

    // Tie-break: bossDefeated beats non-defeated at identical score
    const tieSlain = store.submitScore(
      'SLAYER',
      makeSummary({ score: 120_000, bossDefeated: true }),
      '2026-05-02T11:00:00.000Z',
    );
    expect(tieSlain.placement).toBe(1);
    expect(store.getLeaderboard()[0]?.callsign).toBe('SLAYER');
  });

  it('synchronizes leaderboard submissions and operator config across tabs via BroadcastChannel', async () => {
    const sharedChannel = `jetslash-sync-test-${Date.now()}`;
    const cabinetStore = new ArcadeStore({ storage: new MemoryStorage(), channelName: sharedChannel });
    const monitorStore = new ArcadeStore({ storage: new MemoryStorage(), channelName: sharedChannel });
    activeStores.push(cabinetStore, monitorStore);

    let monitorNotifications = 0;
    monitorStore.subscribe(() => {
      monitorNotifications += 1;
    });

    cabinetStore.updateConfig({ runDurationSec: 60, masterVolume: 0.45, muted: true });
    cabinetStore.submitScore('ACEC9', makeSummary({ score: 165_000, bossDefeated: true, maxCombo: 8 }));

    // Allow BroadcastChannel microtask/message turn to settle
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(monitorNotifications).toBeGreaterThanOrEqual(1);
    expect(monitorStore.getConfig().runDurationSec).toBe(60);
    expect(monitorStore.getConfig().masterVolume).toBeCloseTo(0.45, 5);
    expect(monitorStore.getConfig().muted).toBe(true);
    expect(monitorStore.getLeaderboard()[0]?.callsign).toBe('ACEC9');
    expect(monitorStore.getLeaderboard()[0]?.score).toBe(165_000);
  });

  it('serializes RFC-4180 CSV with proper quoting and escaping for commas, quotes, and newlines', () => {
    expect(escapeCsvCell('SIMPLE')).toBe('SIMPLE');
    expect(escapeCsvCell('C9,JET')).toBe('"C9,JET"');
    expect(escapeCsvCell('PILOT "ACE"')).toBe('"PILOT ""ACE"""');
    expect(escapeCsvCell('LINE1\nLINE2')).toBe('"LINE1\nLINE2"');

    const trickyEntry: LeaderboardEntry = {
      id: 'csv-1',
      callsign: 'C9,"JR"',
      score: 132_500,
      rank: 'S+',
      sector: 'ORBITAL',
      maxCombo: 8,
      kills: 88,
      squadronWipes: 7,
      powerUpsCollected: 6,
      bossDefeated: true,
      bossHpRemainingPct: 0,
      durationPlayedSec: 66.25,
      configuredDurationSec: 75,
      createdAtIso: '2026-05-03T12:00:00.000Z',
    };

    const csv = serializeLeaderboardCsv([trickyEntry]);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Placement,Callsign,Score,Rank,Sector');
    expect(lines[1]).toBe('1,"C9,""JR""",132500,S+,ORBITAL,8,88,7,6,YES,0,66.3,75,2026-05-03T12:00:00.000Z');
  });

  it('encodes deterministic offline ISO/IEC 18004 QR matrices with intact 7x7 finder patterns', () => {
    const qr = encodeQrMatrix('JETSLASH|VIPER|148400|S+|C9xJB2026');
    expect(qr.size).toBe(29); // Version 3 (29x29)
    expect(qr.modules).toHaveLength(29);
    expect(qr.modules[0]).toHaveLength(29);

    // Top-left 7x7 finder outer ring corners & 3x3 center core must be dark (true)
    expect(qr.modules[0]?.[0]).toBe(true);
    expect(qr.modules[0]?.[6]).toBe(true);
    expect(qr.modules[6]?.[0]).toBe(true);
    expect(qr.modules[3]?.[3]).toBe(true);
    // Separator row/col 7 must be light (false)
    expect(qr.modules[7]?.[0]).toBe(false);
    expect(qr.modules[0]?.[7]).toBe(false);
  });

  it('builds dynamic hosted /card URLs with compact highlight-moment snapshot, round-trips query params, and encodes QR matrices', () => {
    const hostedOrigin = 'https://jetslash-booth.cloud9-jetbrains.example';
    const url = buildPilotCardUrl(
      {
        callsign: 'VIPER',
        score: 148_400,
        rank: 'S+',
        sector: 'ORBITAL',
        bossDefeated: true,
        bossHpRemainingPct: 0,
        maxCombo: 8.0,
        placement: 1,
        snapshot: {
          sector: 'ORBITAL',
          act: 3,
          playerX: 2.5,
          playerBank: -0.4,
          weaponMask: 1 | 8 | 32,
          bossMode: 4,
          bossX: 0.5,
          bossZ: -23,
          bossHpPct: 0,
          leftCurtainX: -4.9,
          rightCurtainX: 4.9,
          enemies: [{ t: 1, x: -5.2, z: -18 }],
          projectiles: [
            { k: 3, x: 0.5, z: -23 },
            { k: 2, x: -3.0, z: -6 },
          ],
        },
      },
      hostedOrigin,
    );

    expect(url.startsWith(`${hostedOrigin}/card?`)).toBe(true);
    expect(url).not.toContain('localhost');
    expect(url).toContain('sec=o');

    const queryString = url.slice(url.indexOf('?'));
    const parsed = parsePilotCardSearchParams(queryString);
    expect(parsed.callsign).toBe('VIPER');
    expect(parsed.score).toBe(148_400);
    expect(parsed.rank).toBe('S+');
    expect(parsed.sector).toBe('ORBITAL');
    expect(parsed.bossDefeated).toBe(true);
    expect(parsed.bossHpRemainingPct).toBe(0);
    expect(parsed.maxCombo).toBe(8);
    expect(parsed.placement).toBe(1);
    expect(parsed.snapshot).not.toBeNull();
    expect(parsed.snapshot?.sector).toBe('ORBITAL');
    expect(parsed.snapshot?.act).toBe(3);
    expect(parsed.snapshot?.bossMode).toBe(4);
    expect(parsed.snapshot?.weaponMask).toBe(41);
    expect(parsed.snapshot?.playerX).toBeCloseTo(2.5, 0);
    expect(parsed.snapshot?.enemies).toHaveLength(1);
    expect(parsed.snapshot?.projectiles).toHaveLength(2);

    // Also handles full readable param names and unencoded '+' in manual rank=S+ URLs
    const manualParsed = parsePilotCardSearchParams(
      'callsign=nova&score=96200&rank=S+&sector=nebula&bossHp=9&defeated=0&combo=7.2',
    );
    expect(manualParsed.callsign).toBe('NOVA');
    expect(manualParsed.rank).toBe('S+');
    expect(manualParsed.sector).toBe('NEBULA');
    expect(manualParsed.bossDefeated).toBe(false);
    expect(manualParsed.bossHpRemainingPct).toBe(9);
    expect(manualParsed.maxCombo).toBeCloseTo(7.2, 2);

    // Persists sector in localStorage and normalizes legacy entries missing sector to STRATOSPHERE
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEYS.leaderboard,
      JSON.stringify([{ id: 'legacy-1', callsign: 'OLD', score: 88_000, rank: 'S', bossDefeated: false }]),
    );
    const legacyStore = new ArcadeStore({ storage, channelName: 'test-sector-persist' });
    activeStores.push(legacyStore);
    expect(legacyStore.getLeaderboard()[0]?.sector).toBe('STRATOSPHERE');

    legacyStore.submitScore('COSMO', makeSummary({ score: 151_000, sector: 'NEBULA', bossDefeated: true }));
    const reloaded = new ArcadeStore({ storage, channelName: 'test-sector-reload' });
    activeStores.push(reloaded);
    expect(reloaded.getLeaderboard()[0]?.callsign).toBe('COSMO');
    expect(reloaded.getLeaderboard()[0]?.sector).toBe('NEBULA');

    // Full hosted URL with highlight snapshot encodes cleanly into QR matrix
    const hostedQr = encodeQrMatrix(url);
    expect(hostedQr.size).toBeGreaterThanOrEqual(41);
    expect(hostedQr.modules[0]?.[0]).toBe(true);
    expect(hostedQr.modules[0]?.[hostedQr.size - 1]).toBe(true);
    expect(hostedQr.modules[hostedQr.size - 1]?.[0]).toBe(true);
  });
});
