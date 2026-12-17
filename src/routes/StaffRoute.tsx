import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { arcadeStore, useArcadeStore } from '../state/ArcadeStore';
import { PartnerLogos } from '../ui/PartnerLogos';

export const StaffRoute: React.FC = () => {
  const { leaderboard, config } = useArcadeStore();
  const [confirmClearArmed, setConfirmClearArmed] = useState(false);
  const [statusNote, setStatusNote] = useState<string>('');

  const volumePct = Math.round(config.masterVolume * 100);

  const handleDurationSelect = (runDurationSec: 60 | 75) => {
    arcadeStore.updateConfig({ runDurationSec });
    setStatusNote(`${runDurationSec}s mode`);
  };

  const handleMuteToggle = () => {
    const nextMuted = !config.muted;
    arcadeStore.updateConfig({ muted: nextMuted });
    setStatusNote(nextMuted ? 'Muted' : `Volume ${volumePct}%`);
  };

  const handleVolumeChange = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const rawPct = Number(ev.target.value);
    const clamped01 = Math.max(0, Math.min(1, rawPct / 100));
    arcadeStore.updateConfig({
      masterVolume: clamped01,
      muted: clamped01 === 0 ? true : config.muted,
    });
    setStatusNote(`Volume ${Math.round(clamped01 * 100)}%`);
  };

  const handleAutoReturnToggle = () => {
    const next = !config.autoReturnAttract;
    arcadeStore.updateConfig({ autoReturnAttract: next });
    setStatusNote(next ? 'Auto-return on' : 'Auto-return off');
  };

  const handleClearLeaderboard = () => {
    if (!confirmClearArmed) {
      setConfirmClearArmed(true);
      setStatusNote('Confirm to clear scores');
      return;
    }
    arcadeStore.clearLeaderboard();
    setConfirmClearArmed(false);
    setStatusNote('Board cleared');
  };

  const handleSeedDemo = () => {
    arcadeStore.seedDemoScores();
    setConfirmClearArmed(false);
    setStatusNote('Defaults restored');
  };

  const handleExportCsv = () => {
    const csv = arcadeStore.exportLeaderboardCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `jetslash-leaderboard-${stamp}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    setStatusNote(`Exported ${leaderboard.length} scores`);
  };

  return (
    <main className="arcade-viewport arcade-viewport--sky" aria-label="Booth Controls">
      <section className="staff-compact">
        <header className="staff-header">
          <div className="staff-header-left">
            <h1 className="hall-title" style={{ fontSize: '1.55rem' }}>
              STAFF
            </h1>
            {statusNote && <span className="staff-status-banner">{statusNote}</span>}
          </div>
          <PartnerLogos />
        </header>

        <div className="staff-section">
          <div className="staff-module-label">RUN TIME</div>
          <div className="staff-toggle-group" role="group" aria-label="Run Duration">
            <button
              type="button"
              className="staff-segment-btn"
              data-active={config.runDurationSec === 75}
              onClick={() => handleDurationSelect(75)}
            >
              75s
            </button>
            <button
              type="button"
              className="staff-segment-btn"
              data-active={config.runDurationSec === 60}
              onClick={() => handleDurationSelect(60)}
            >
              60s
            </button>
          </div>
          <button
            type="button"
            className="arcade-btn arcade-btn--ghost"
            style={{ width: 'fit-content' }}
            onClick={handleAutoReturnToggle}
          >
            AUTO-RETURN: {config.autoReturnAttract ? 'ON (25s)' : 'OFF'}
          </button>
        </div>

        <div className="staff-section">
          <div className="staff-module-label">AUDIO</div>
          <div className="staff-slider-row">
            <button
              type="button"
              className={`arcade-btn ${config.muted ? 'arcade-btn--hazard' : 'arcade-btn--ghost'}`}
              onClick={handleMuteToggle}
            >
              {config.muted ? 'MUTED' : 'SOUND ON'}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePct}
              onChange={handleVolumeChange}
              className="staff-range"
              aria-label="Master Volume"
            />
            <span className="tabular-nums" style={{ fontWeight: 800 }}>
              {volumePct}%
            </span>
          </div>
        </div>

        <div className="staff-section">
          <div className="staff-module-label">SCORES ({leaderboard.length} / 10)</div>
          <div className="staff-actions-row">
            <button type="button" className="arcade-btn" onClick={handleExportCsv}>
              EXPORT CSV
            </button>
            <button type="button" className="arcade-btn arcade-btn--ghost" onClick={handleSeedDemo}>
              RESET DEFAULTS
            </button>
            <button
              type="button"
              className={`arcade-btn ${confirmClearArmed ? 'arcade-btn--amber' : 'arcade-btn--hazard'}`}
              onClick={handleClearLeaderboard}
            >
              {confirmClearArmed ? 'CONFIRM CLEAR' : 'CLEAR'}
            </button>
            {confirmClearArmed && (
              <button
                type="button"
                className="arcade-btn arcade-btn--ghost"
                onClick={() => {
                  setConfirmClearArmed(false);
                  setStatusNote('');
                }}
              >
                CANCEL
              </button>
            )}
          </div>
        </div>

        <footer className="staff-actions-row" style={{ justifyContent: 'space-between' }}>
          <Link to="/" className="arcade-btn" style={{ textDecoration: 'none' }}>
            BACK TO GAME
          </Link>
          <Link
            to="/leaderboard"
            target="_blank"
            rel="noreferrer"
            className="arcade-btn arcade-btn--ghost"
            style={{ textDecoration: 'none' }}
          >
            LEADERBOARD &#8599;
          </Link>
        </footer>
      </section>
    </main>
  );
};
