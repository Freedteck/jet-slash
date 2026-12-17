import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WebAudioEngine } from '../audio/WebAudioEngine';
import { JetslashEngine } from '../engine/core/JetslashEngine';
import {
  arcadeStore,
  DEFAULT_SECTOR_ID,
  type GamePhase,
  type RunSummary,
  type SectorId,
  useArcadeStore,
} from '../state/ArcadeStore';
import { AttractOverlay } from '../ui/AttractOverlay';
import { CollectorScoreCard } from '../ui/CollectorScoreCard';
import type { HighlightMomentSnapshot } from '../ui/card/pilotCardUrl';
import { CombatHud } from '../ui/CombatHud';
import { ImperativeHudBridge } from '../ui/ImperativeHudBridge';

export const ArcadeRoute: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JetslashEngine | null>(null);
  const audioRef = useRef<WebAudioEngine | null>(null);

  const hudBridge = useMemo(() => new ImperativeHudBridge(), []);
  const { config, leaderboard } = useArcadeStore();

  const [phase, setPhase] = useState<GamePhase>('ATTRACT');
  const [activeSector, setActiveSector] = useState<SectorId>(DEFAULT_SECTOR_ID);
  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null);
  const [lastMomentCanvas, setLastMomentCanvas] = useState<HTMLCanvasElement | null>(null);
  const [lastMomentPreviewUrl, setLastMomentPreviewUrl] = useState<string | null>(null);
  const [lastSnapshot, setLastSnapshot] = useState<HighlightMomentSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const initialConfig = arcadeStore.getConfig();
    const audio = new WebAudioEngine();
    audio.applyConfig(initialConfig);
    audioRef.current = audio;

    const engine = new JetslashEngine({
      canvas,
      initialConfig,
      hudSink: hudBridge,
      audioSink: audio,
      callbacks: {
        onFirstUserGesture: () => {
          audio.unlock();
        },
        onSectorChange: (nextSector) => {
          setActiveSector(nextSector);
        },
        onPhaseChange: (nextPhase, summary) => {
          setPhase(nextPhase);
          if (summary) {
            setLastSummary(summary);
            setLastMomentCanvas(engine.getCapturedMomentCanvas());
            setLastMomentPreviewUrl(engine.getCapturedMomentDataUrl());
            setLastSnapshot(engine.getCapturedHighlightSnapshot());
          }
        },
      },
    });
    engine.setTitleOverlayElement(wordmarkRef.current);
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.setTitleOverlayElement(null);
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, [hudBridge]);

  useEffect(() => {
    if (phase === 'ATTRACT' || phase === 'LAUNCHING') {
      engineRef.current?.setTitleOverlayElement(wordmarkRef.current);
    } else {
      engineRef.current?.setTitleOverlayElement(null);
    }
  }, [phase]);

  useEffect(() => {
    engineRef.current?.setConfig(config);
    audioRef.current?.applyConfig(config);
  }, [config]);

  const handleSelectSector = useCallback((sector: SectorId) => {
    audioRef.current?.unlock();
    setActiveSector(sector);
    engineRef.current?.selectSector(sector);
  }, []);

  const handleLaunch = useCallback(() => {
    audioRef.current?.unlock();
    engineRef.current?.startLaunch();
  }, []);

  const handleReturnAttract = useCallback(() => {
    engineRef.current?.returnToAttract();
  }, []);

  return (
    <main
      className="arcade-viewport"
      data-sector={activeSector.toLowerCase()}
      aria-label="Jetslash"
    >
      <canvas ref={canvasRef} className="arcade-canvas" />

      <CombatHud bridge={hudBridge} visible={phase === 'PLAYING'} />

      {(phase === 'ATTRACT' || phase === 'LAUNCHING') && (
        <AttractOverlay
          topEntries={leaderboard}
          activeSector={activeSector}
          launching={phase === 'LAUNCHING'}
          wordmarkRef={wordmarkRef}
          onSelectSector={handleSelectSector}
          onLaunchClick={handleLaunch}
        />
      )}

      {phase === 'SCORE_CARD' && lastSummary && (
        <CollectorScoreCard
          summary={lastSummary}
          leaderboard={leaderboard}
          autoReturnEnabled={config.autoReturnAttract}
          momentCanvas={lastMomentCanvas}
          momentPreviewUrl={lastMomentPreviewUrl}
          highlightSnapshot={lastSnapshot}
          onPlayAgain={handleLaunch}
          onReturnAttract={handleReturnAttract}
        />
      )}
    </main>
  );
};
