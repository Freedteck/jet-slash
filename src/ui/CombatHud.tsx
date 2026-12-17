import React, { useEffect, useRef } from 'react';
import type { PowerUpType } from '../state/ArcadeStore';
import {
  HUD_POPUP_POOL_SIZE,
  type HudDomRefs,
  type ImperativeHudBridge,
} from './ImperativeHudBridge';

interface CombatHudProps {
  bridge: ImperativeHudBridge;
  visible: boolean;
}

const WEAPON_DISPLAY_META: readonly {
  key: Exclude<PowerUpType, 'FIREWALL'>;
  shortLabel: string;
  accent: string;
}[] = [
  { key: 'OVERCLOCK', shortLabel: 'RAPID 2X', accent: '#FDE047' },
  { key: 'MULTI_THREAD', shortLabel: 'TRIPLE SHOT', accent: '#2DD4BF' },
  { key: 'DOUBLE_SHOT', shortLabel: 'TWIN SHOT', accent: '#00AEEF' },
  { key: 'PAYLOAD', shortLabel: 'ROCKETS', accent: '#FF8800' },
  { key: 'REFACTOR', shortLabel: 'LASER BEAM', accent: '#E879F9' },
];

export const CombatHud: React.FC<CombatHudProps> = ({ bridge, visible }) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scoreRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<HTMLSpanElement | null>(null);
  const timerPlateRef = useRef<HTMLDivElement | null>(null);
  const comboRef = useRef<HTMLSpanElement | null>(null);
  const comboFillRef = useRef<HTMLDivElement | null>(null);
  const shieldPip0Ref = useRef<HTMLSpanElement | null>(null);
  const shieldPip1Ref = useRef<HTMLSpanElement | null>(null);

  const bossPanelRef = useRef<HTMLDivElement | null>(null);
  const bossNameRef = useRef<HTMLSpanElement | null>(null);
  const bossPctRef = useRef<HTMLSpanElement | null>(null);
  const bossBarFillRef = useRef<HTMLDivElement | null>(null);
  const bossCoreBadgeRef = useRef<HTMLSpanElement | null>(null);

  const bannerBoxRef = useRef<HTMLDivElement | null>(null);
  const bannerTitleRef = useRef<HTMLDivElement | null>(null);
  const bannerSubRef = useRef<HTMLDivElement | null>(null);
  const hitFlashRef = useRef<HTMLDivElement | null>(null);

  const weaponRowsRef = useRef<Record<Exclude<PowerUpType, 'FIREWALL'>, HTMLElement | null>>({
    OVERCLOCK: null,
    DOUBLE_SHOT: null,
    MULTI_THREAD: null,
    PAYLOAD: null,
    REFACTOR: null,
  });
  const weaponTimersRef = useRef<Record<Exclude<PowerUpType, 'FIREWALL'>, HTMLElement | null>>({
    OVERCLOCK: null,
    DOUBLE_SHOT: null,
    MULTI_THREAD: null,
    PAYLOAD: null,
    REFACTOR: null,
  });
  const weaponBarsRef = useRef<Record<Exclude<PowerUpType, 'FIREWALL'>, HTMLElement | null>>({
    OVERCLOCK: null,
    DOUBLE_SHOT: null,
    MULTI_THREAD: null,
    PAYLOAD: null,
    REFACTOR: null,
  });

  const popupsRef = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const refs: HudDomRefs = {
      root: rootRef.current,
      scoreValue: scoreRef.current,
      timerValue: timerRef.current,
      timerPlate: timerPlateRef.current,
      comboValue: comboRef.current,
      comboBarFill: comboFillRef.current,
      shieldPips: [shieldPip0Ref.current, shieldPip1Ref.current],
      weaponRows: weaponRowsRef.current,
      weaponTimers: weaponTimersRef.current,
      weaponBars: weaponBarsRef.current,
      bossPanel: bossPanelRef.current,
      bossNameValue: bossNameRef.current,
      bossPctValue: bossPctRef.current,
      bossBarFill: bossBarFillRef.current,
      bossCoreBadge: bossCoreBadgeRef.current,
      bannerBox: bannerBoxRef.current,
      bannerTitle: bannerTitleRef.current,
      bannerSub: bannerSubRef.current,
      hitFlashOverlay: hitFlashRef.current,
      popups: popupsRef.current,
    };
    bridge.bindRefs(refs);
    return () => {
      bridge.bindRefs(null);
    };
  }, [bridge]);

  return (
    <div
      ref={rootRef}
      className="combat-hud"
      style={{
        opacity: visible ? 1 : 0,
        pointerEvents: 'none',
      }}
      aria-hidden={!visible}
    >
      {/* Crisp Shield-Deflect & Hull-Hit Screen Edge Vignette */}
      <div ref={hitFlashRef} className="hud-hit-flash" data-flash="none" />

      {/* Pure Corner Arcade Readouts: Score (Top-Left) | Boss HP | Time (Top-Right) */}
      <div className="hud-top-row">
        <div className="hud-corner-stat">
          <span className="hud-micro-label">SCORE</span>
          <span ref={scoreRef} className="hud-score-readout tabular-nums">
            0000000
          </span>
        </div>

        <div ref={bossPanelRef} className="hud-boss-panel">
          <div className="hud-boss-header">
            <span ref={bossNameRef} className="hud-boss-name">
              0x00 NULL-POINTER
            </span>
            <span ref={bossPctRef} className="hud-boss-pct tabular-nums">
              100%
            </span>
          </div>
          <div className="hud-boss-bar-track">
            <div ref={bossBarFillRef} className="hud-boss-bar-fill" />
            <div className="hud-boss-bar-segments" />
          </div>
          <span ref={bossCoreBadgeRef} className="hud-boss-sub" data-exposed="false">
            DESTROY WING PYLONS
          </span>
        </div>

        <div ref={timerPlateRef} className="hud-corner-stat hud-timer-box" data-urgent="false">
          <span className="hud-micro-label">TIME</span>
          <span ref={timerRef} className="hud-timer-readout tabular-nums">
            75.0
          </span>
        </div>
      </div>

      {/* Center Callout Banner */}
      <div ref={bannerBoxRef} className="hud-wave-banner" data-visible="false" data-tone="c9">
        <div ref={bannerTitleRef} className="hud-banner-title">
          WAVE 1
        </div>
        <div ref={bannerSubRef} className="hud-banner-sub">
          ENGAGE
        </div>
      </div>

      {/* Bottom Corner Readouts: Combo + Shield (Left) & Active Weapons (Right) */}
      <div className="hud-bottom-row">
        <div className="hud-combo-box">
          <div className="hud-combo-top">
            <div>
              <span className="hud-micro-label">COMBO</span>
              <span ref={comboRef} className="hud-combo-value tabular-nums" data-high="false">
                x1.0
              </span>
            </div>
            <div className="hud-shield-cluster">
              <span className="hud-micro-label">SHIELD</span>
              <div className="hud-shield-pips">
                <span ref={shieldPip0Ref} className="hud-shield-pip" data-charged="false" />
                <span ref={shieldPip1Ref} className="hud-shield-pip" data-charged="false" />
              </div>
            </div>
          </div>
          <div className="hud-combo-track">
            <div ref={comboFillRef} className="hud-combo-fill" />
          </div>
        </div>

        <div className="hud-weapons-stack">
          {WEAPON_DISPLAY_META.map((w) => (
            <div
              key={w.key}
              ref={(el) => {
                weaponRowsRef.current[w.key] = el;
              }}
              className="hud-weapon-row"
              style={{ display: 'none' }}
            >
              <span className="hud-weapon-name" style={{ color: w.accent }}>
                {w.shortLabel}
              </span>
              <div className="hud-weapon-bar-track">
                <div
                  ref={(el) => {
                    weaponBarsRef.current[w.key] = el;
                  }}
                  className="hud-weapon-bar-fill"
                  style={{ background: w.accent }}
                />
              </div>
              <span
                ref={(el) => {
                  weaponTimersRef.current[w.key] = el;
                }}
                className="hud-weapon-sec tabular-nums"
              >
                9.0s
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Floating World Score Popups */}
      <div className="hud-popup-layer">
        {Array.from({ length: HUD_POPUP_POOL_SIZE }, (_, idx) => (
          <div
            key={`popup-${idx}`}
            ref={(el) => {
              popupsRef.current[idx] = el;
            }}
            className="hud-score-popup tabular-nums"
          />
        ))}
      </div>
    </div>
  );
};
