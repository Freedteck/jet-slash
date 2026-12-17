import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  arcadeStore,
  sanitizeCallsign,
  type LeaderboardEntry,
  type RunSummary,
} from '../state/ArcadeStore';
import { rankClassName } from '../routes/LeaderboardRoute';
import { PartnerLogos } from './PartnerLogos';
import { SectorBadge } from './SectorBadge';
import {
  buildPilotCardUrl,
  synthesizeFallbackSnapshot,
  type HighlightMomentSnapshot,
} from './card/pilotCardUrl';
import { encodeQrMatrix } from './card/qrEncoder';
import {
  downloadPilotCardPng,
  drawRecreatedMomentScene,
} from './card/renderPilotCardPng';

const AUTO_RETURN_SECONDS = 25;

interface CollectorScoreCardProps {
  summary: RunSummary;
  leaderboard: readonly LeaderboardEntry[];
  autoReturnEnabled: boolean;
  momentCanvas?: HTMLCanvasElement | null;
  momentPreviewUrl?: string | null;
  highlightSnapshot?: HighlightMomentSnapshot | null;
  onPlayAgain: () => void;
  onReturnAttract: () => void;
}

export const CollectorScoreCard: React.FC<CollectorScoreCardProps> = ({
  summary,
  leaderboard,
  autoReturnEnabled,
  momentCanvas = null,
  momentPreviewUrl = null,
  highlightSnapshot = null,
  onPlayAgain,
  onReturnAttract,
}) => {
  const [callsignInput, setCallsignInput] = useState('');
  const [submittedEntryId, setSubmittedEntryId] = useState<string | null>(null);
  const [submittedCallsign, setSubmittedCallsign] = useState<string | null>(null);
  const [placement, setPlacement] = useState<number | null>(null);
  const [idleRemainingSec, setIdleRemainingSec] = useState(AUTO_RETURN_SECONDS);
  const [cardSaved, setCardSaved] = useState(false);
  const fallbackPreviewRef = useRef<HTMLCanvasElement | null>(null);

  const resetIdleTimer = () => {
    setIdleRemainingSec(AUTO_RETURN_SECONDS);
  };

  useEffect(() => {
    if (!autoReturnEnabled) return undefined;

    const timer = window.setInterval(() => {
      setIdleRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onReturnAttract();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [autoReturnEnabled, onReturnAttract]);

  const effectiveSnapshot = useMemo(
    () =>
      highlightSnapshot
        ? { ...highlightSnapshot, sector: summary.sector }
        : synthesizeFallbackSnapshot({
            score: summary.score,
            bossDefeated: summary.bossDefeated,
            bossHpRemainingPct: summary.bossHpRemainingPct,
            maxCombo: summary.maxCombo,
            sector: summary.sector,
          }),
    [
      highlightSnapshot,
      summary.bossDefeated,
      summary.bossHpRemainingPct,
      summary.maxCombo,
      summary.score,
      summary.sector,
    ],
  );

  useEffect(() => {
    if (momentPreviewUrl) return;
    const canvas = fallbackPreviewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawRecreatedMomentScene(ctx, 0, 0, canvas.width, canvas.height, effectiveSnapshot);
  }, [effectiveSnapshot, momentPreviewUrl]);

  const effectiveCallsign =
    submittedCallsign ??
    sanitizeCallsign(callsignInput.trim().length > 0 ? callsignInput : 'ACE');

  const cardShareUrl = useMemo(
    () =>
      buildPilotCardUrl({
        callsign: effectiveCallsign,
        score: summary.score,
        rank: summary.rank,
        sector: summary.sector,
        bossDefeated: summary.bossDefeated,
        bossHpRemainingPct: summary.bossHpRemainingPct,
        maxCombo: summary.maxCombo,
        placement,
        snapshot: effectiveSnapshot,
      }),
    [
      effectiveCallsign,
      effectiveSnapshot,
      placement,
      summary.bossDefeated,
      summary.bossHpRemainingPct,
      summary.maxCombo,
      summary.rank,
      summary.score,
      summary.sector,
    ],
  );

  const qrMatrix = useMemo(() => encodeQrMatrix(cardShareUrl), [cardShareUrl]);

  const commitScoreIfNeeded = (): { callsign: string; placement: number | null } => {
    if (submittedCallsign !== null) {
      return { callsign: submittedCallsign, placement };
    }
    const raw = callsignInput.trim().length > 0 ? callsignInput : 'ACE';
    const clean = sanitizeCallsign(raw);
    const res = arcadeStore.submitScore(clean, summary);
    setSubmittedEntryId(res.entry.id);
    setSubmittedCallsign(res.entry.callsign);
    setPlacement(res.placement);
    return { callsign: res.entry.callsign, placement: res.placement };
  };

  const handleSubmitCallsign = (ev: React.FormEvent) => {
    ev.preventDefault();
    resetIdleTimer();
    commitScoreIfNeeded();
  };

  const handleDownloadCard = () => {
    resetIdleTimer();
    const committed = commitScoreIfNeeded();
    const finalShareUrl = buildPilotCardUrl({
      callsign: committed.callsign,
      score: summary.score,
      rank: summary.rank,
      sector: summary.sector,
      bossDefeated: summary.bossDefeated,
      bossHpRemainingPct: summary.bossHpRemainingPct,
      maxCombo: summary.maxCombo,
      placement: committed.placement,
      snapshot: effectiveSnapshot,
    });
    downloadPilotCardPng({
      callsign: committed.callsign,
      placement: committed.placement,
      summary,
      sector: summary.sector,
      snapshot: effectiveSnapshot,
      momentSource: momentCanvas,
      shareUrl: finalShareUrl,
    });
    setCardSaved(true);
  };

  const bossStatusLabel = summary.bossDefeated
    ? 'BOSS DEFEATED'
    : `BOSS HP: ${summary.bossHpRemainingPct}%`;

  const topFive = leaderboard.slice(0, 5);
  const qrQuiet = 2;
  const qrSpan = qrMatrix.size + qrQuiet * 2;

  return (
    <section
      className="debrief-backdrop"
      aria-label="Run Debrief"
      onPointerDown={resetIdleTimer}
      onKeyDown={resetIdleTimer}
    >
      <div className="debrief-stage">
        <header className="debrief-top">
          <PartnerLogos />
          <div className="debrief-top-meta">
            {autoReturnEnabled && (
              <span className="debrief-idle-timer tabular-nums">{idleRemainingSec}s</span>
            )}
            <button type="button" className="debrief-link-btn" onClick={onReturnAttract}>
              TITLE
            </button>
          </div>
        </header>

        {/* Hero 2-Second Readout: Final Score + Rank + Boss Status */}
        <div className="debrief-hero">
          <div className="debrief-score-block">
            <span className="debrief-label">FINAL SCORE</span>
            <span className="debrief-score-giant tabular-nums">
              {summary.score.toLocaleString('en-US')}
            </span>
          </div>

          <div className="debrief-badges">
            <div className="debrief-rank-block">
              <span className="debrief-label">SECTOR</span>
              <span className="debrief-sector-slot">
                <SectorBadge sector={summary.sector} />
              </span>
            </div>

            <div className="debrief-rank-block">
              <span className="debrief-label">RANK</span>
              <span className={`${rankClassName(summary.rank)} debrief-rank-giant`}>
                {summary.rank}
              </span>
            </div>

            <div className="debrief-boss-block">
              <span className="debrief-label">BOSS</span>
              <span
                className={`debrief-boss-status tabular-nums ${
                  summary.bossDefeated
                    ? 'debrief-boss-status--slain'
                    : 'debrief-boss-status--alive'
                }`}
              >
                {bossStatusLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Callsign Input */}
        {submittedCallsign === null ? (
          <form className="debrief-callsign-row" onSubmit={handleSubmitCallsign}>
            <input
              id="pilot-callsign-input"
              type="text"
              maxLength={6}
              value={callsignInput}
              onChange={(ev) => {
                resetIdleTimer();
                setCallsignInput(ev.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
              }}
              className="debrief-callsign-input"
              placeholder="CALLSIGN"
              aria-label="Callsign"
              autoFocus
            />
            <button type="submit" className="arcade-btn">
              SAVE SCORE
            </button>
          </form>
        ) : (
          <div className="debrief-saved-line">
            <span className="debrief-saved-callsign">{submittedCallsign}</span>
            <span className="debrief-saved-place tabular-nums">
              {placement !== null ? `RANKED #${placement}` : 'SCORE SAVED'}
            </span>
          </div>
        )}

        {/* Top 5 Leaderboard */}
        <div className="debrief-top5" aria-label="Top 5 Leaderboard">
          <div className="debrief-label">TOP 5</div>
          <div className="debrief-top5-list">
            {topFive.length === 0 ? (
              <div className="debrief-empty">NO SCORES YET</div>
            ) : (
              topFive.map((entry, idx) => {
                const podiumMod =
                  idx === 0
                    ? ' debrief-top5-row--podium-1'
                    : idx === 1
                      ? ' debrief-top5-row--podium-2'
                      : idx === 2
                        ? ' debrief-top5-row--podium-3'
                        : '';
                return (
                  <div
                    key={entry.id}
                    className={`debrief-top5-row${podiumMod}${
                      entry.id === submittedEntryId ? ' debrief-top5-row--you' : ''
                    }`}
                  >
                    <span className="debrief-row-pos tabular-nums">#{idx + 1}</span>
                    <span className="debrief-row-callsign">{entry.callsign}</span>
                    <span>
                      <SectorBadge sector={entry.sector} />
                    </span>
                    <span className="debrief-row-score tabular-nums">
                      {entry.score.toLocaleString('en-US')}
                    </span>
                    <span>
                      <span className={rankClassName(entry.rank)}>{entry.rank}</span>
                    </span>
                    <span
                      className={`debrief-row-boss tabular-nums ${
                        entry.bossDefeated ? 'is-slain' : ''
                      }`}
                    >
                      {entry.bossDefeated ? 'DEFEATED' : `${entry.bossHpRemainingPct}% HP`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Captured / Recreated Moment Preview + Dynamic QR Code + SAVE PNG */}
        <div className="debrief-collector-row" aria-label="Pilot Collector Card">
          <div className="debrief-moment-preview">
            {momentPreviewUrl ? (
              <img
                src={momentPreviewUrl}
                alt="Captured Sortie Moment"
                className="debrief-moment-img"
              />
            ) : (
              <canvas
                ref={fallbackPreviewRef}
                width={320}
                height={180}
                className="debrief-moment-img"
                aria-label="Recreated Sortie Moment"
              />
            )}
          </div>

          <a
            href={cardShareUrl}
            target="_blank"
            rel="noreferrer"
            className="debrief-qr-mini-link"
            title="Open Mobile Pilot Card"
          >
            <svg
              viewBox={`0 0 ${qrSpan} ${qrSpan}`}
              shapeRendering="crispEdges"
              className="debrief-qr-mini-svg"
              role="img"
              aria-label="Scan for Mobile Pilot Card"
            >
              <rect width={qrSpan} height={qrSpan} fill="#FFFFFF" />
              {qrMatrix.modules.map((row, rIdx) =>
                row.map((dark, cIdx) =>
                  dark ? (
                    <rect
                      key={`${rIdx}-${cIdx}`}
                      x={cIdx + qrQuiet}
                      y={rIdx + qrQuiet}
                      width={1}
                      height={1}
                      fill="#041024"
                    />
                  ) : null,
                ),
              )}
            </svg>
          </a>

          <div className="debrief-collector-meta">
            <span className="debrief-label">PILOT COLLECTOR CARD</span>
            <span className="debrief-collector-hint">Scan QR for mobile card or save PNG</span>
          </div>

          <button
            type="button"
            className="arcade-btn arcade-btn--ghost debrief-save-png-btn"
            onClick={handleDownloadCard}
          >
            {cardSaved ? 'SAVED PNG' : 'SAVE PNG'}
          </button>
        </div>

        {/* Instant Play Again */}
        <div className="debrief-actions">
          <button type="button" className="debrief-play-again-btn" onClick={onPlayAgain}>
            PLAY AGAIN
          </button>
        </div>
      </div>
    </section>
  );
};
