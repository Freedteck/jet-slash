import React from 'react';
import { Link } from 'react-router-dom';
import { type PilotRank, useArcadeStore } from '../state/ArcadeStore';
import { PartnerLogos } from '../ui/PartnerLogos';
import { SectorBadge } from '../ui/SectorBadge';

export function rankClassName(rank: PilotRank): string {
  switch (rank) {
    case 'S+':
      return 'rank-emblem rank-emblem--s-plus';
    case 'S':
      return 'rank-emblem rank-emblem--s';
    case 'A':
      return 'rank-emblem rank-emblem--a';
    case 'B':
      return 'rank-emblem rank-emblem--b';
    case 'C':
    default:
      return 'rank-emblem rank-emblem--c';
  }
}

export const LeaderboardRoute: React.FC = () => {
  const { leaderboard } = useArcadeStore();

  const slots = Array.from({ length: 10 }, (_, idx) => leaderboard[idx] ?? null);

  return (
    <main className="arcade-viewport arcade-viewport--sky" aria-label="Leaderboard">
      <section className="hall-screen">
        <header className="hall-header">
          <div className="hall-header-left">
            <h1 className="hall-title">LEADERBOARD</h1>
          </div>
          <div className="hall-header-right">
            <PartnerLogos />
            <Link to="/" className="debrief-link-btn" style={{ textDecoration: 'none' }}>
              PLAY
            </Link>
          </div>
        </header>

        <div className="hall-columns-head" role="row">
          <span>#</span>
          <span>CALLSIGN</span>
          <span>SECTOR</span>
          <span>SCORE</span>
          <span>RANK</span>
          <span>BOSS</span>
        </div>

        <div className="hall-rows" role="table" aria-label="Top 10 Standings">
          {slots.map((entry, idx) => {
            const posLabel = String(idx + 1).padStart(2, '0');
            const podiumModifier =
              idx === 0
                ? ' hall-row--podium-1'
                : idx === 1
                  ? ' hall-row--podium-2'
                  : idx === 2
                    ? ' hall-row--podium-3'
                    : '';

            if (!entry) {
              return (
                <div
                  key={`empty-${idx}`}
                  className={`hall-row hall-row--empty${podiumModifier}`}
                  role="row"
                >
                  <span className="hall-pos tabular-nums">{posLabel}</span>
                  <span className="hall-callsign">&mdash;</span>
                  <span className="hall-empty-dash">&mdash;</span>
                  <span className="hall-score tabular-nums">&mdash;</span>
                  <span className="hall-empty-dash">&mdash;</span>
                  <span className="hall-empty-dash">&mdash;</span>
                </div>
              );
            }

            return (
              <div key={entry.id} className={`hall-row${podiumModifier}`} role="row">
                <span className="hall-pos tabular-nums">{posLabel}</span>
                <span className="hall-callsign">{entry.callsign}</span>
                <span>
                  <SectorBadge sector={entry.sector} />
                </span>
                <span className="hall-score tabular-nums">
                  {entry.score.toLocaleString('en-US')}
                </span>
                <span>
                  <span className={rankClassName(entry.rank)}>{entry.rank}</span>
                </span>
                <span
                  className={`hall-boss-stat tabular-nums ${
                    entry.bossDefeated ? 'hall-boss-stat--slain' : ''
                  }`}
                >
                  {entry.bossDefeated ? 'DEFEATED' : `${entry.bossHpRemainingPct}% HP`}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
};
