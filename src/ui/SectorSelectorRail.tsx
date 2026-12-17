import React, { useEffect, useRef } from 'react';
import {
  getSectorConfig,
  SECTOR_ORDER,
  type SectorId,
} from '../state/ArcadeStore';

interface SectorSelectorRailProps {
  activeSector: SectorId;
  launching: boolean;
  onSelectSector: (sector: SectorId) => void;
}

function fract(v: number): number {
  return v - Math.floor(v);
}

/**
 * Lightweight 2D Canvas arcade preview loop (zero WebGL contexts!) rendering each sector's
 * signature sky motion, atmospheric features, incoming squadron silhouettes, and banked jet.
 */
function drawSectorPreviewFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sectorId: SectorId,
  t: number,
): void {
  ctx.clearRect(0, 0, w, h);

  // 1. Sector Sky Backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (sectorId === 'ORBITAL') {
    sky.addColorStop(0, '#01030B');
    sky.addColorStop(0.48, '#041028');
    sky.addColorStop(0.82, '#082B52');
    sky.addColorStop(1, '#04142B');
  } else if (sectorId === 'NEBULA') {
    const shift = 0.5 + 0.5 * Math.sin(t * 0.9);
    sky.addColorStop(0, '#16041F');
    sky.addColorStop(0.38, '#4E0E3E');
    sky.addColorStop(0.72, shift > 0.5 ? '#EC1C65' : '#FF318C');
    sky.addColorStop(1, '#FF8800');
  } else {
    sky.addColorStop(0, '#061630');
    sky.addColorStop(0.46, '#0E3A78');
    sky.addColorStop(0.8, '#3898EC');
    sky.addColorStop(1, '#15549E');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // 2. Sector Signature Horizon / Clouds / Starfield (Zero WebGL)
  if (sectorId === 'ORBITAL') {
    // Parallax starfield pinpoints
    for (let i = 0; i < 26; i += 1) {
      const layer = (i % 3) + 1;
      const sx = fract(Math.sin(i * 91.7 + 0.37) * 43758.5453) * w;
      const sy = fract(fract(Math.cos(i * 47.3) * 19283.13) + t * (0.06 * layer)) * h;
      const r = layer === 3 ? 1.35 : layer === 2 ? 1.0 : 0.75;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(34, 211, 238, 0.92)'
          : i % 5 === 0
            ? 'rgba(192, 132, 252, 0.85)'
            : 'rgba(224, 242, 254, 0.88)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint Curved Cyan Planet Horizon Below
    const planetCx = w * 0.5;
    const planetCy = h * 1.62;
    const planetR = h * 1.22;

    const haloGrad = ctx.createRadialGradient(
      planetCx,
      planetCy,
      planetR * 0.95,
      planetCx,
      planetCy,
      planetR * 1.09,
    );
    haloGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
    haloGrad.addColorStop(0.55, 'rgba(34, 211, 238, 0.42)');
    haloGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR * 1.09, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineTo(planetCx, planetCy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#030C1D';
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  } else if (sectorId === 'NEBULA') {
    // Warm cosmic dust specks + glowing magenta/amber nebula wisps
    for (let i = 0; i < 14; i += 1) {
      const sx = fract(Math.sin(i * 73.1 + 0.19) * 24631.7) * w;
      const sy = fract(fract(Math.cos(i * 31.9) * 15431.9) + t * 0.08) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 180, 210, 0.65)';
      ctx.beginPath();
      ctx.arc(sx, sy, 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
    const wisps = [
      [0.24, 0.25, 0.34, 0.11, 'rgba(255, 49, 140, 0.22)'],
      [0.76, 0.58, 0.36, 0.12, 'rgba(255, 136, 0, 0.22)'],
      [0.45, 0.82, 0.3, 0.1, 'rgba(253, 186, 116, 0.18)'],
    ] as const;
    for (let i = 0; i < wisps.length; i += 1) {
      const [wx, wyBase, rx, ry, col] = wisps[i]!;
      const wy = fract(wyBase + t * (0.14 + i * 0.03)) * (h + 28) - 14;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(w * wx, wy, w * rx, h * ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Stratosphere soft volumetric cumulus puffs scrolling down
    const puffs = [
      [0.22, 0.18, 0.28, 0.09],
      [0.78, 0.52, 0.3, 0.1],
      [0.46, 0.84, 0.24, 0.08],
    ] as const;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.2)';
    for (let i = 0; i < puffs.length; i += 1) {
      const [cx, cyBase, rx, ry] = puffs[i]!;
      const cy = fract(cyBase + t * (0.16 + i * 0.03)) * (h + 24) - 12;
      ctx.beginPath();
      ctx.ellipse(w * cx, cy, w * rx, h * ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. High-Speed Slipstream / Star / Cosmic Dust Streaks
  ctx.strokeStyle =
    sectorId === 'ORBITAL'
      ? 'rgba(34, 211, 238, 0.52)'
      : sectorId === 'NEBULA'
        ? 'rgba(253, 186, 116, 0.48)'
        : 'rgba(186, 230, 253, 0.44)';
  ctx.lineWidth = 1.35;
  const streakLanes = [0.11, 0.24, 0.76, 0.89];
  const streakRate = sectorId === 'ORBITAL' ? 1.35 : 1.0;
  for (let i = 0; i < streakLanes.length; i += 1) {
    const lx = w * streakLanes[i]!;
    const prog = fract(i * 0.29 + t * 0.65 * streakRate);
    const y0 = prog * (h + 26) - 20;
    ctx.beginPath();
    ctx.moveTo(lx, y0);
    ctx.lineTo(lx, y0 + 15);
    ctx.stroke();
  }

  // 4. Distant Enemy Squadron Silhouettes
  const enemyRate = sectorId === 'ORBITAL' ? 2.8 : sectorId === 'NEBULA' ? 1.5 : 2.0;
  const enemySpread = sectorId === 'NEBULA' ? 0.29 : 0.22;
  for (const side of [-1, 1] as const) {
    const ex =
      w * (0.5 + side * enemySpread) + Math.sin(t * enemyRate + side) * (sectorId === 'ORBITAL' ? 9 : 5);
    const ey = h * 0.29 + Math.cos(t * 1.7 + side * 1.4) * 4;
    ctx.fillStyle =
      sectorId === 'ORBITAL' ? '#CBD5E1' : sectorId === 'NEBULA' ? '#FEF3C7' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(ex, ey + 6);
    ctx.lineTo(ex + 8, ey - 4);
    ctx.lineTo(ex - 8, ey - 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle =
      sectorId === 'ORBITAL' ? '#22D3EE' : sectorId === 'NEBULA' ? '#FF8800' : '#FF318C';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Banked Sector Player Jet Silhouette + Twin Bolts + Flickering Afterburners
  const bankWave = Math.sin(t * (sectorId === 'ORBITAL' ? 2.5 : 1.95));
  const jetX = w * 0.5 + bankWave * (w * 0.16);
  const jetY = h * 0.66;

  // Ascending Twin Bolts
  const boltProg = fract(t * 2.6);
  const boltY = jetY - 14 - boltProg * (h * 0.42);
  ctx.fillStyle =
    sectorId === 'NEBULA' ? '#FDE047' : sectorId === 'ORBITAL' ? '#22D3EE' : '#00AEEF';
  ctx.fillRect(jetX - 5.5, boltY, 2.2, 8.5);
  ctx.fillRect(jetX + 3.3, boltY, 2.2, 8.5);

  ctx.save();
  ctx.translate(jetX, jetY);
  ctx.rotate(bankWave * 0.19);

  const burnerLen = 12 + Math.sin(t * 36) * 2.8;
  const burnerColor =
    sectorId === 'ORBITAL'
      ? 'rgba(0, 240, 255, 0.95)'
      : sectorId === 'NEBULA'
        ? 'rgba(255, 49, 140, 0.95)'
        : 'rgba(0, 216, 255, 0.95)';
  const coreBurnerColor = sectorId === 'ORBITAL' ? '#E0F2FE' : '#FDE047';

  for (const bx of [-4.2, 4.2]) {
    ctx.fillStyle = burnerColor;
    ctx.beginPath();
    ctx.moveTo(bx - 2.6, 9);
    ctx.lineTo(bx + 2.6, 9);
    ctx.lineTo(bx, 9 + burnerLen);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = coreBurnerColor;
    ctx.beginPath();
    ctx.moveTo(bx - 1.4, 9);
    ctx.lineTo(bx + 1.4, 9);
    ctx.lineTo(bx, 9 + burnerLen * 0.62);
    ctx.closePath();
    ctx.fill();
  }

  // Chine Outline
  ctx.fillStyle =
    sectorId === 'ORBITAL' ? '#091224' : sectorId === 'NEBULA' ? '#260824' : '#0A192F';
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.lineTo(18.5, 7.5);
  ctx.lineTo(18.5, 11.5);
  ctx.lineTo(-18.5, 11.5);
  ctx.lineTo(-18.5, 7.5);
  ctx.closePath();
  ctx.fill();

  // Delta Hull
  ctx.fillStyle =
    sectorId === 'ORBITAL' ? '#3B4C66' : sectorId === 'NEBULA' ? '#FFFBEB' : '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -17.2);
  ctx.lineTo(17, 7);
  ctx.lineTo(17, 10.2);
  ctx.lineTo(4.8, 8.2);
  ctx.lineTo(0, 11);
  ctx.lineTo(-4.8, 8.2);
  ctx.lineTo(-17, 10.2);
  ctx.lineTo(-17, 7);
  ctx.closePath();
  ctx.fill();

  // Sector Wing-Root Trim Chevrons & Wingtips
  ctx.fillStyle =
    sectorId === 'ORBITAL' ? '#00F0FF' : sectorId === 'NEBULA' ? '#FF318C' : '#0A192F';
  ctx.beginPath();
  ctx.moveTo(3.6, -4);
  ctx.lineTo(11.5, 5.2);
  ctx.lineTo(9.2, 7.4);
  ctx.lineTo(3.6, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-3.6, -4);
  ctx.lineTo(-11.5, 5.2);
  ctx.lineTo(-9.2, 7.4);
  ctx.lineTo(-3.6, 4.2);
  ctx.closePath();
  ctx.fill();

  // Wingtip Accent Strakes
  ctx.fillStyle =
    sectorId === 'ORBITAL' ? '#00F0FF' : sectorId === 'NEBULA' ? '#FBBF24' : '#00C8FF';
  ctx.fillRect(-17.8, 5.5, 2.0, 5.5);
  ctx.fillRect(15.8, 5.5, 2.0, 5.5);

  // Canopy
  ctx.fillStyle =
    sectorId === 'ORBITAL' ? '#22D3EE' : sectorId === 'NEBULA' ? '#FF318C' : '#0284C7';
  ctx.beginPath();
  ctx.moveTo(0, -11.5);
  ctx.lineTo(2.8, 1.5);
  ctx.lineTo(-2.8, 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export const SectorSelectorRail: React.FC<SectorSelectorRailProps> = ({
  activeSector,
  launching,
  onSelectSector,
}) => {
  const canvasRefs = useRef<Record<SectorId, HTMLCanvasElement | null>>({
    STRATOSPHERE: null,
    ORBITAL: null,
    NEBULA: null,
  });

  useEffect(() => {
    let rafId: number | null = null;
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    const renderPreviews = (nowMs: number) => {
      const elapsedSec = (nowMs - startMs) * 0.001;
      for (let i = 0; i < SECTOR_ORDER.length; i += 1) {
        const id = SECTOR_ORDER[i]!;
        const canvas = canvasRefs.current[id];
        if (!canvas) continue;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        drawSectorPreviewFrame(ctx, canvas.width, canvas.height, id, elapsedSec + i * 1.7);
      }
      if (typeof requestAnimationFrame !== 'undefined') {
        rafId = requestAnimationFrame(renderPreviews);
      }
    };

    renderPreviews(startMs);
    return () => {
      if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <aside
      className="attract-sector-rail"
      aria-label="Select Combat Sector"
      onPointerDown={(ev) => ev.stopPropagation()}
    >
      <div className="attract-sector-rail-label">SECTORS</div>
      <div className="attract-sector-stack" role="radiogroup" aria-label="Combat Sectors">
        {SECTOR_ORDER.map((sectorId) => {
          const cfg = getSectorConfig(sectorId);
          const isActive = activeSector === sectorId;
          return (
            <button
              key={sectorId}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={launching}
              data-sector={sectorId.toLowerCase()}
              data-active={isActive}
              className="attract-sector-card"
              style={
                {
                  '--sector-accent': cfg.uiAccent,
                  '--sector-secondary': cfg.uiSecondary,
                } as React.CSSProperties
              }
              onClick={(ev) => {
                ev.stopPropagation();
                onSelectSector(sectorId);
              }}
            >
              <canvas
                ref={(el) => {
                  canvasRefs.current[sectorId] = el;
                }}
                width={216}
                height={144}
                className="attract-sector-canvas"
                aria-hidden="true"
              />
              <div className="attract-sector-scrim" aria-hidden="true" />
              <div className="attract-sector-top">
                <span className="attract-sector-idx tabular-nums">{cfg.indexLabel}</span>
                {isActive && <span className="attract-sector-live-dot" aria-hidden="true" />}
              </div>
              <div className="attract-sector-bottom">
                <span className="attract-sector-name">{cfg.name}</span>
                <span className="attract-sector-sub">{cfg.subtitle}</span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
