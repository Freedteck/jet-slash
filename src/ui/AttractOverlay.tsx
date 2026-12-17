import React from 'react';
import type { LeaderboardEntry, SectorId } from '../state/ArcadeStore';
import { PartnerLogos } from './PartnerLogos';
import { SectorSelectorRail } from './SectorSelectorRail';

interface AttractOverlayProps {
  topEntries: readonly LeaderboardEntry[];
  activeSector: SectorId;
  launching: boolean;
  wordmarkRef: React.RefObject<HTMLDivElement | null>;
  onSelectSector: (sector: SectorId) => void;
  onLaunchClick: () => void;
}

export const AttractOverlay: React.FC<AttractOverlayProps> = ({
  topEntries,
  activeSector,
  launching,
  wordmarkRef,
  onSelectSector,
  onLaunchClick,
}) => {
  const podium = topEntries.slice(0, 3);

  return (
    <div className="attract-overlay" data-launching={launching}>
      <header className="attract-top-bar">
        <PartnerLogos />
      </header>

      {/* Crisp 2D Arcade Wordmark synced to the 3D hero jet slash & "h" perch */}
      <div ref={wordmarkRef} className="title-wordmark-anchor" aria-label="Jetslash">
        <svg
          viewBox="0 0 720 210"
          preserveAspectRatio="xMidYMid meet"
          className="title-wordmark-svg"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="jetslash-top-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F0F9FF" />
            </linearGradient>
            <linearGradient id="jetslash-bot-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#BAE6FD" />
            </linearGradient>
            <linearGradient id="jetslash-seam-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.25" />
              <stop offset="45%" stopColor="#00AEEF" stopOpacity="0.95" />
              <stop offset="82%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#FF318C" stopOpacity="1" />
            </linearGradient>

            <clipPath id="jetslash-clip-uncut" clipPathUnits="userSpaceOnUse">
              <rect data-slash-part="uncut" x="0" y="-20" width="740" height="250" />
            </clipPath>
            <clipPath id="jetslash-clip-upper" clipPathUnits="userSpaceOnUse">
              <rect data-slash-part="upper" x="-20" y="-20" width="0" height="123" />
            </clipPath>
            <clipPath id="jetslash-clip-lower" clipPathUnits="userSpaceOnUse">
              <rect data-slash-part="lower" x="-20" y="109" width="0" height="125" />
            </clipPath>
          </defs>

          {/* Intact portion ahead of the jet's nose */}
          <g clipPath="url(#jetslash-clip-uncut)">
            <text
              x="16"
              y="154"
              textLength="688"
              lengthAdjust="spacing"
              className="title-svg-text title-svg-text--upper"
            >
              Jetslash
            </text>
          </g>

          {/* Sheared upper half behind the jet's slash */}
          <g clipPath="url(#jetslash-clip-upper)">
            <g transform="translate(8, -4)">
              <text
                x="16"
                y="154"
                textLength="688"
                lengthAdjust="spacing"
                className="title-svg-text title-svg-text--upper"
              >
                Jetslash
              </text>
            </g>
          </g>

          {/* Sheared lower half behind the jet's slash */}
          <g clipPath="url(#jetslash-clip-lower)">
            <g transform="translate(-3, 4)">
              <text
                x="16"
                y="154"
                textLength="688"
                lengthAdjust="spacing"
                className="title-svg-text title-svg-text--lower"
              >
                Jetslash
              </text>
            </g>
          </g>

          {/* Razor-sharp horizontal laser slash seam ending right at the letter "h" */}
          <rect
            data-slash-part="seam"
            x="10"
            y="104.5"
            width="0"
            height="3.5"
            rx="1.75"
            fill="url(#jetslash-seam-grad)"
            className="title-slash-seam"
          />
        </svg>
      </div>

      <SectorSelectorRail
        activeSector={activeSector}
        launching={launching}
        onSelectSector={onSelectSector}
      />

      <div className="attract-bottom-cluster">
        {podium.length > 0 && (
          <div className="attract-podium-strip" aria-label="Top Scores">
            {podium.map((entry, idx) => (
              <div key={entry.id} className="attract-podium-item">
                <span className="attract-chip-pos tabular-nums">#{idx + 1}</span>
                <span className="attract-chip-callsign">{entry.callsign}</span>
                <span className="attract-chip-score tabular-nums">
                  {entry.score.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          className="attract-launch-cta"
          onClick={onLaunchClick}
          disabled={launching}
        >
          <span className="attract-cta-main">LAUNCH</span>
          <span className="attract-cta-sub">CLICK &middot; SPACE &middot; STICK</span>
        </button>
      </div>
    </div>
  );
};
