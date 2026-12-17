import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DEFAULT_SECTOR_ID, getSectorConfig, normalizeSectorId } from '../state/ArcadeStore';
import { PartnerLogos } from '../ui/PartnerLogos';
import { SectorBadge } from '../ui/SectorBadge';
import {
  buildPilotCardUrl,
  parsePilotCardSearchParams,
  synthesizeFallbackSnapshot,
} from '../ui/card/pilotCardUrl';
import {
  downloadPilotCardPng,
  drawRecreatedMomentScene,
} from '../ui/card/renderPilotCardPng';
import { rankClassName } from './LeaderboardRoute';

export const PilotCardRoute: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [savedPng, setSavedPng] = useState(false);
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const card = useMemo(
    () => parsePilotCardSearchParams(searchParams),
    [searchParams],
  );

  const sector = normalizeSectorId(card.sector ?? DEFAULT_SECTOR_ID);
  const sectorCfg = getSectorConfig(sector);

  const momentSnapshot = useMemo(
    () =>
      card.snapshot
        ? { ...card.snapshot, sector }
        : synthesizeFallbackSnapshot({
            score: card.score,
            bossDefeated: card.bossDefeated,
            bossHpRemainingPct: card.bossHpRemainingPct,
            maxCombo: card.maxCombo,
            sector,
          }),
    [card.bossDefeated, card.bossHpRemainingPct, card.maxCombo, card.score, card.snapshot, sector],
  );

  useEffect(() => {
    const canvas = sceneCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawRecreatedMomentScene(ctx, 0, 0, canvas.width, canvas.height, momentSnapshot);
  }, [momentSnapshot]);

  const bossLabel = card.bossDefeated
    ? 'BOSS DEFEATED'
    : `BOSS HP: ${card.bossHpRemainingPct}%`;

  const handleDownload = () => {
    downloadPilotCardPng({
      callsign: card.callsign,
      placement: card.placement,
      score: card.score,
      rank: card.rank,
      sector,
      bossDefeated: card.bossDefeated,
      bossHpRemainingPct: card.bossHpRemainingPct,
      maxCombo: card.maxCombo,
      snapshot: momentSnapshot,
      shareUrl: buildPilotCardUrl({ ...card, sector, snapshot: momentSnapshot }),
    });
    setSavedPng(true);
  };

  return (
    <main
      className="arcade-viewport arcade-viewport--sky pilot-card-page"
      data-sector={sector.toLowerCase()}
      aria-label="Pilot Card"
    >
      <section className="pilot-card-shell">
        <header className="pilot-card-header">
          <PartnerLogos />
          {card.placement !== null && (
            <span className="pilot-card-place tabular-nums">RANKED #{card.placement}</span>
          )}
        </header>

        <div className="pilot-card-brand">
          <h1 className="pilot-card-wordmark">Jetslash</h1>
          <div className="pilot-card-brand-right">
            <SectorBadge sector={sector} />
            <span className="debrief-label">PILOT CARD</span>
          </div>
        </div>

        {/* Code-Recreated Sortie Freeze-Frame from QR Coordinates */}
        <div
          className="pilot-card-scene-frame"
          style={{ borderColor: sectorCfg.uiAccent }}
        >
          <canvas
            ref={sceneCanvasRef}
            width={640}
            height={360}
            className="pilot-card-scene-canvas"
            aria-label="Recreated Sortie Highlight Moment"
          />
          <span className="pilot-card-scene-tag">
            {sectorCfg.name} &bull;{' '}
            {momentSnapshot.act === 3
              ? 'BOSS CLIMAX'
              : momentSnapshot.act === 2
                ? 'WAVE 2'
                : 'WAVE 1'}
          </span>
        </div>

        <div className="pilot-card-identity">
          <div>
            <span className="debrief-label">CALLSIGN</span>
            <div className="pilot-card-callsign">{card.callsign}</div>
          </div>
          <div className="pilot-card-rank-wrap">
            <span className="debrief-label">RANK</span>
            <span className={`${rankClassName(card.rank)} pilot-card-rank`}>{card.rank}</span>
          </div>
        </div>

        <div className="pilot-card-score-block">
          <span className="debrief-label">FINAL SCORE</span>
          <span className="pilot-card-score tabular-nums">
            {card.score.toLocaleString('en-US')}
          </span>
        </div>

        <div className="pilot-card-stats-row">
          <div className="pilot-card-stat">
            <span className="debrief-label">BOSS</span>
            <span
              className={`pilot-card-stat-value tabular-nums ${
                card.bossDefeated ? 'is-slain' : ''
              }`}
            >
              {bossLabel}
            </span>
          </div>

          <div className="pilot-card-stat">
            <span className="debrief-label">MAX COMBO</span>
            <span className="pilot-card-stat-value pilot-card-stat-value--combo tabular-nums">
              x{card.maxCombo.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="pilot-card-actions">
          <button type="button" className="debrief-play-again-btn" onClick={handleDownload}>
            {savedPng ? 'CARD PNG SAVED' : 'SAVE PILOT CARD (PNG)'}
          </button>
          <Link to="/" className="arcade-btn arcade-btn--ghost pilot-card-play-link">
            PLAY JETSLASH
          </Link>
        </div>
      </section>
    </main>
  );
};
