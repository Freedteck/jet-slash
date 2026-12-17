import {
  computePilotRank,
  DEFAULT_SECTOR_ID,
  getSectorConfig,
  normalizeSectorId,
  sanitizeCallsign,
  type PilotRank,
  type RunSummary,
  type SectorId,
} from '../../state/ArcadeStore';
import {
  buildPilotCardUrl,
  synthesizeFallbackSnapshot,
  type HighlightMomentSnapshot,
} from './pilotCardUrl';
import { encodeQrMatrix } from './qrEncoder';

export interface PilotCardRenderInput {
  callsign: string;
  placement?: number | null;
  summary?: RunSummary;
  score?: number;
  rank?: PilotRank;
  sector?: SectorId;
  bossDefeated?: boolean;
  bossHpRemainingPct?: number;
  maxCombo?: number;
  snapshot?: HighlightMomentSnapshot | null;
  momentSource?: CanvasImageSource | null;
  shareUrl?: string;
}

function drawChamferRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

function projectSnapshotPoint(
  worldX: number,
  worldZ: number,
  x: number,
  y: number,
  w: number,
  h: number,
): { px: number; py: number; scale: number } {
  const uZ = Math.max(0, Math.min(1, (worldZ - -40) / (9 - -40)));
  const scale = 0.44 + 0.66 * Math.pow(uZ, 1.25);
  const py = y + h * (0.12 + 0.76 * Math.pow(uZ, 1.15));
  const px = x + w * 0.5 + (worldX / 13.5) * (w * 0.44) * scale;
  return { px, py, scale };
}

/**
 * Recreates the stylized arcade freeze-frame directly on a 2D canvas from the compact
 * `HighlightMomentSnapshot` coordinates (Act sky palette, Boss/squadron positions,
 * sweeping laser curtains, bullets/rockets/impacts, and banked Sky-Piercer jet).
 */
export function drawRecreatedMomentScene(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  snap: HighlightMomentSnapshot,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const sectorId = normalizeSectorId(snap.sector ?? DEFAULT_SECTOR_ID);
  const sectorCfg = getSectorConfig(sectorId);

  // 1. Sector + Act-Specific Atmosphere Gradient
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  if (sectorId === 'ORBITAL') {
    if (snap.act === 2) {
      sky.addColorStop(0, '#020513');
      sky.addColorStop(0.36, '#081B3E');
      sky.addColorStop(0.62, '#0891B2');
      sky.addColorStop(1, '#05152D');
    } else if (snap.act === 3) {
      sky.addColorStop(0, '#03020E');
      sky.addColorStop(0.38, '#120C36');
      sky.addColorStop(0.64, '#4F46E5');
      sky.addColorStop(1, '#090924');
    } else {
      sky.addColorStop(0, '#01030A');
      sky.addColorStop(0.45, '#041028');
      sky.addColorStop(0.75, '#0B3B66');
      sky.addColorStop(1, '#04142B');
    }
  } else if (sectorId === 'NEBULA') {
    if (snap.act === 2) {
      sky.addColorStop(0, '#1D0814');
      sky.addColorStop(0.32, '#6D1E2E');
      sky.addColorStop(0.58, '#FF8800');
      sky.addColorStop(1, '#3B111C');
    } else if (snap.act === 3) {
      sky.addColorStop(0, '#10031C');
      sky.addColorStop(0.36, '#3C0A4E');
      sky.addColorStop(0.62, '#EC1C65');
      sky.addColorStop(1, '#1A072E');
    } else {
      sky.addColorStop(0, '#16041F');
      sky.addColorStop(0.38, '#4C0E3E');
      sky.addColorStop(0.68, '#FF318C');
      sky.addColorStop(1, '#3B0D2C');
    }
  } else if (snap.act === 2) {
    sky.addColorStop(0, '#071A2E');
    sky.addColorStop(0.28, '#0F4668');
    sky.addColorStop(0.46, '#D97706');
    sky.addColorStop(0.72, '#12415E');
    sky.addColorStop(1, '#071D33');
  } else if (snap.act === 3) {
    sky.addColorStop(0, '#070B1E');
    sky.addColorStop(0.35, '#1C1447');
    sky.addColorStop(0.55, '#6D288A');
    sky.addColorStop(1, '#0F102A');
  } else {
    sky.addColorStop(0, '#061630');
    sky.addColorStop(0.45, '#11468F');
    sky.addColorStop(0.72, '#287FD6');
    sky.addColorStop(1, '#0D3570');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  // 2. Sector Atmospheric Features (Starfield + Curved Planet vs Cosmic Nebula vs Cumulus)
  if (sectorId === 'ORBITAL') {
    for (let i = 0; i < 42; i += 1) {
      const u = ((Math.sin(i * 91.7 + 0.31) * 43758.5453) % 1 + 1) % 1;
      const v = ((Math.cos(i * 53.9 + 0.17) * 19283.13) % 1 + 1) % 1;
      const r = (i % 3 === 0 ? 1.8 : 1.1) * (w / 560);
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(34, 211, 238, 0.9)'
          : i % 5 === 0
            ? 'rgba(192, 132, 252, 0.85)'
            : 'rgba(224, 242, 254, 0.85)';
      ctx.beginPath();
      ctx.arc(x + u * w, y + v * h * 0.85, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Curved Cyan Planet Horizon Arc Below
    const planetCx = x + w * 0.5;
    const planetCy = y + h * 1.66;
    const planetR = h * 1.24;

    const halo = ctx.createRadialGradient(
      planetCx,
      planetCy,
      planetR * 0.96,
      planetCx,
      planetCy,
      planetR * 1.08,
    );
    halo.addColorStop(0, 'rgba(34, 211, 238, 0)');
    halo.addColorStop(0.55, 'rgba(34, 211, 238, 0.4)');
    halo.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR * 1.08, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineTo(planetCx, planetCy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#030C1E';
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = Math.max(1.8, w * 0.004);
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  } else {
    if (sectorId === 'NEBULA') {
      for (let i = 0; i < 24; i += 1) {
        const u = ((Math.sin(i * 67.3 + 0.19) * 24631.7) % 1 + 1) % 1;
        const v = ((Math.cos(i * 37.1 + 0.41) * 15431.9) % 1 + 1) % 1;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 182, 213, 0.65)';
        ctx.beginPath();
        ctx.arc(x + u * w, y + v * h, 1.2 * (w / 560), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle =
      sectorId === 'NEBULA'
        ? snap.act === 2
          ? 'rgba(253, 186, 116, 0.2)'
          : 'rgba(255, 110, 178, 0.19)'
        : snap.act === 2
          ? 'rgba(254, 243, 199, 0.14)'
          : snap.act === 3
            ? 'rgba(216, 180, 254, 0.11)'
            : 'rgba(224, 242, 254, 0.15)';
    const clouds = [
      [0.22, 0.62, 0.2, 0.055],
      [0.78, 0.46, 0.22, 0.06],
      [0.48, 0.34, 0.16, 0.04],
    ] as const;
    for (const [cx, cy, rx, ry] of clouds) {
      ctx.beginPath();
      ctx.ellipse(x + w * cx, y + h * cy, w * rx, h * ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Perspective High-Speed Slipstream / Star / Cosmic-Dust Streaks
  ctx.strokeStyle =
    sectorId === 'ORBITAL'
      ? 'rgba(34, 211, 238, 0.46)'
      : sectorId === 'NEBULA'
        ? 'rgba(253, 186, 116, 0.42)'
        : snap.act === 2
          ? 'rgba(253, 230, 138, 0.34)'
          : 'rgba(186, 230, 253, 0.36)';
  ctx.lineWidth = Math.max(1.2, w * 0.0028);
  const streaks = [
    [-11, -34, -11, -20],
    [11, -32, 11, -18],
    [-6.5, -24, -6.5, -12],
    [7.2, -18, 7.2, -5],
    [-9.5, -6, -9.5, 5],
    [9.8, -8, 9.8, 4],
  ] as const;
  for (const [sx0, sz0, sx1, sz1] of streaks) {
    const p0 = projectSnapshotPoint(sx0, sz0, x, y, w, h);
    const p1 = projectSnapshotPoint(sx1, sz1, x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(p0.px, p0.py);
    ctx.lineTo(p1.px, p1.py);
    ctx.stroke();
  }

  const unit = w / 560;
  const jetPos = projectSnapshotPoint(snap.playerX, 7.2, x, y, w, h);

  // 4. Active Piercing Refactor Laser Beam (weaponMask bit 5)
  if ((snap.weaponMask & 32) !== 0) {
    const beamTop = projectSnapshotPoint(snap.playerX, -39, x, y, w, h);
    ctx.strokeStyle = 'rgba(217, 70, 239, 0.52)';
    ctx.lineWidth = 18 * unit;
    ctx.beginPath();
    ctx.moveTo(jetPos.px, jetPos.py - 18 * unit);
    ctx.lineTo(beamTop.px, beamTop.py);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5.5 * unit;
    ctx.beginPath();
    ctx.moveTo(jetPos.px, jetPos.py - 18 * unit);
    ctx.lineTo(beamTop.px, beamTop.py);
    ctx.stroke();
  }

  // 5. Boss Dreadnought & Sweeping Coral Laser Curtains
  if (snap.bossMode > 0) {
    const bp = projectSnapshotPoint(snap.bossX, snap.bossZ, x, y, w, h);
    const bs = bp.scale * unit;

    if (snap.bossMode === 2) {
      for (const curX of [snap.leftCurtainX, snap.rightCurtainX]) {
        const cTop = projectSnapshotPoint(curX, snap.bossZ + 2, x, y, w, h);
        const cBot = projectSnapshotPoint(curX, 9, x, y, w, h);
        ctx.strokeStyle =
          sectorId === 'ORBITAL'
            ? 'rgba(0, 240, 255, 0.32)'
            : sectorId === 'NEBULA'
              ? 'rgba(255, 136, 0, 0.34)'
              : 'rgba(255, 49, 140, 0.34)';
        ctx.lineWidth = 22 * unit;
        ctx.beginPath();
        ctx.moveTo(cTop.px, cTop.py);
        ctx.lineTo(cBot.px, cBot.py);
        ctx.stroke();

        ctx.strokeStyle = sectorCfg.boss.edgeHex;
        ctx.lineWidth = 6 * unit;
        ctx.beginPath();
        ctx.moveTo(cTop.px, cTop.py);
        ctx.lineTo(cBot.px, cBot.py);
        ctx.stroke();
      }
    }

    if (snap.bossMode === 4) {
      // Defeated Dreadnought Supernova Blast
      const grad = ctx.createRadialGradient(bp.px, bp.py, 4 * unit, bp.px, bp.py, 92 * unit);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.32, sectorCfg.boss.edgeHex);
      grad.addColorStop(0.68, 'rgba(0, 174, 239, 0.55)');
      grad.addColorStop(1, 'rgba(0, 174, 239, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bp.px, bp.py, 92 * unit, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = sectorCfg.uiAccent;
      ctx.lineWidth = 3 * unit;
      ctx.beginPath();
      ctx.arc(bp.px, bp.py, 68 * unit, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Sector Dreadnought Silhouette
      const span = 128 * bs;
      const depth = 34 * bs;
      ctx.fillStyle = sectorCfg.boss.hullHex;
      ctx.strokeStyle = sectorCfg.boss.edgeHex;
      ctx.lineWidth = 2.4 * unit;
      ctx.beginPath();
      ctx.moveTo(bp.px - span, bp.py - depth * 0.2);
      ctx.lineTo(bp.px - span * 0.35, bp.py - depth);
      ctx.lineTo(bp.px + span * 0.35, bp.py - depth);
      ctx.lineTo(bp.px + span, bp.py - depth * 0.2);
      ctx.lineTo(bp.px + span * 0.68, bp.py + depth * 0.72);
      ctx.lineTo(bp.px + span * 0.24, bp.py + depth * 0.35);
      ctx.lineTo(bp.px, bp.py + depth * 0.92);
      ctx.lineTo(bp.px - span * 0.24, bp.py + depth * 0.35);
      ctx.lineTo(bp.px - span * 0.68, bp.py + depth * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Wing Turret Pylons
      ctx.fillStyle = sectorCfg.boss.podHex;
      ctx.beginPath();
      ctx.arc(bp.px - span * 0.58, bp.py + depth * 0.25, 7.5 * bs, 0, Math.PI * 2);
      ctx.arc(bp.px + span * 0.58, bp.py + depth * 0.25, 7.5 * bs, 0, Math.PI * 2);
      ctx.fill();

      // Reactor Core
      const coreExposed = snap.bossMode === 3;
      ctx.fillStyle = coreExposed ? sectorCfg.boss.coreHex : sectorCfg.boss.coreEmissiveHex;
      ctx.beginPath();
      ctx.arc(bp.px, bp.py + depth * 0.15, (coreExposed ? 14 : 8) * bs, 0, Math.PI * 2);
      ctx.fill();
      if (coreExposed) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bp.px, bp.py + depth * 0.15, 6 * bs, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 6. Enemy Squadron Ships
  for (const enemy of snap.enemies) {
    const ep = projectSnapshotPoint(enemy.x, enemy.z, x, y, w, h);
    const es = ep.scale * unit * 1.15;
    const span = (enemy.t === 2 ? 32 : enemy.t === 1 ? 24 : 20) * es;
    const len = (enemy.t === 2 ? 26 : 22) * es;

    ctx.fillStyle = enemy.t === 1 ? sectorCfg.enemies.darkHullHex : sectorCfg.enemies.hullHex;
    ctx.beginPath();
    ctx.moveTo(ep.px, ep.py + len * 0.65);
    ctx.lineTo(ep.px + span, ep.py - len * 0.35);
    ctx.lineTo(ep.px + span * 0.35, ep.py - len * 0.55);
    ctx.lineTo(ep.px - span * 0.35, ep.py - len * 0.55);
    ctx.lineTo(ep.px - span, ep.py - len * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle =
      enemy.t === 2
        ? sectorCfg.enemies.carrierAccentHex
        : enemy.t === 1
          ? sectorCfg.enemies.secondaryAccentHex
          : sectorCfg.enemies.primaryAccentHex;
    ctx.beginPath();
    ctx.arc(ep.px, ep.py, 4.5 * es, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. Nearby Projectiles & Impact Bursts
  const isOverclocked = (snap.weaponMask & 2) !== 0;
  for (const proj of snap.projectiles) {
    const pp = projectSnapshotPoint(proj.x, proj.z, x, y, w, h);
    const ps = pp.scale * unit;
    if (proj.k === 3) {
      // Impact Shockwave Ring
      ctx.strokeStyle = '#FF8800';
      ctx.lineWidth = 3 * unit;
      ctx.beginPath();
      ctx.arc(pp.px, pp.py, 26 * ps, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.beginPath();
      ctx.arc(pp.px, pp.py, 12 * ps, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.k === 2) {
      // Two-layer Crimson Enemy Threat Orb
      ctx.fillStyle = '#FF1E56';
      ctx.beginPath();
      ctx.arc(pp.px, pp.py, 6.8 * ps, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pp.px, pp.py, 3.1 * ps, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.k === 1) {
      // Finned Orange/White Rocket
      ctx.fillStyle = '#FF8800';
      ctx.fillRect(pp.px - 2.8 * ps, pp.py - 10 * ps, 5.6 * ps, 15 * ps);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(pp.px, pp.py + 7 * ps, 4 * ps, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Player Bolt / Spread Spear
      ctx.fillStyle = isOverclocked ? '#FDE047' : '#00AEEF';
      ctx.fillRect(pp.px - 2.2 * ps, pp.py - 11 * ps, 4.4 * ps, 16 * ps);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(pp.px - 1 * ps, pp.py - 9 * ps, 2 * ps, 12 * ps);
    }
  }

  // Triple-shot muzzle fan preview when active (bit 3)
  if ((snap.weaponMask & 8) !== 0) {
    ctx.strokeStyle = isOverclocked ? '#FDE047' : '#2DD4BF';
    ctx.lineWidth = 3 * unit;
    for (const ang of [-0.36, 0, 0.36]) {
      ctx.beginPath();
      ctx.moveTo(jetPos.px + Math.sin(ang) * 14 * unit, jetPos.py - 22 * unit);
      ctx.lineTo(jetPos.px + Math.sin(ang) * 44 * unit, jetPos.py - 62 * unit);
      ctx.stroke();
    }
  }

  // 8. Banked Sky-Piercer Player Jet + Hot Afterburners + Shield Aura
  ctx.save();
  ctx.translate(jetPos.px, jetPos.py);
  ctx.rotate(snap.playerBank * 0.22);
  const js = unit * 1.08;

  // Firewall Shield Aura (bit 0)
  if ((snap.weaponMask & 1) !== 0) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 2.2 * js;
    ctx.beginPath();
    ctx.ellipse(0, 2 * js, 44 * js, 30 * js, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Hot Twin Afterburner Plumes
  for (const bx of [-7.5 * js, 7.5 * js]) {
    ctx.fillStyle = sectorCfg.jet.burnerOuterHex;
    ctx.beginPath();
    ctx.moveTo(bx - 4.8 * js, 20 * js);
    ctx.lineTo(bx + 4.8 * js, 20 * js);
    ctx.lineTo(bx, 48 * js);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = sectorCfg.jet.burnerMidHex;
    ctx.beginPath();
    ctx.moveTo(bx - 3.1 * js, 20 * js);
    ctx.lineTo(bx + 3.1 * js, 20 * js);
    ctx.lineTo(bx, 36 * js);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(bx - 1.8 * js, 20 * js);
    ctx.lineTo(bx + 1.8 * js, 20 * js);
    ctx.lineTo(bx, 29 * js);
    ctx.closePath();
    ctx.fill();
  }

  // Sector Chine Outline + Hull Delta Wings + Wing-Root Contrast Panels
  ctx.fillStyle = sectorCfg.jet.trimHex;
  ctx.beginPath();
  ctx.moveTo(0, -38 * js);
  ctx.lineTo(35 * js, 14 * js);
  ctx.lineTo(35 * js, 23 * js);
  ctx.lineTo(-35 * js, 23 * js);
  ctx.lineTo(-35 * js, 14 * js);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = sectorCfg.jet.hullHex;
  ctx.beginPath();
  ctx.moveTo(0, -35 * js);
  ctx.lineTo(33 * js, 13 * js);
  ctx.lineTo(33 * js, 20 * js);
  ctx.lineTo(9 * js, 16 * js);
  ctx.lineTo(0, 22 * js);
  ctx.lineTo(-9 * js, 16 * js);
  ctx.lineTo(-33 * js, 20 * js);
  ctx.lineTo(-33 * js, 13 * js);
  ctx.closePath();
  ctx.fill();

  // Sector Wing-Root Contrast Chevrons + Wingtip Strakes
  ctx.fillStyle = sectorCfg.jet.wingPanelHex;
  ctx.beginPath();
  ctx.moveTo(7 * js, -8 * js);
  ctx.lineTo(22 * js, 10 * js);
  ctx.lineTo(18 * js, 14 * js);
  ctx.lineTo(7 * js, 8 * js);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7 * js, -8 * js);
  ctx.lineTo(-22 * js, 10 * js);
  ctx.lineTo(-18 * js, 14 * js);
  ctx.lineTo(-7 * js, 8 * js);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = sectorCfg.jet.accentHex;
  ctx.fillRect(-35 * js, 11 * js, 3.2 * js, 10 * js);
  ctx.fillRect(31.8 * js, 11 * js, 3.2 * js, 10 * js);

  // Cockpit Canopy Frame + Core
  ctx.fillStyle = sectorCfg.jet.canopyHex;
  ctx.beginPath();
  ctx.moveTo(0, -22 * js);
  ctx.lineTo(5.2 * js, 2 * js);
  ctx.lineTo(-5.2 * js, 2 * js);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = sectorCfg.jet.canopyCoreHex;
  ctx.beginPath();
  ctx.moveTo(0, -17 * js);
  ctx.lineTo(2.6 * js, -3 * js);
  ctx.lineTo(-2.6 * js, -3 * js);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

/**
 * Renders a crisp 1200x675 commemorative Cloud9 x JetBrains Pilot Collector Card PNG
 * embedding the captured or code-recreated sortie moment alongside Score, Rank, Boss Status,
 * Max Combo, Callsign, and dynamic hosted QR code.
 */
export function renderPilotCardDataUrl(input: PilotCardRenderInput): string {
  if (typeof document === 'undefined') {
    return '';
  }

  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return '';
  }

  const callsign = sanitizeCallsign(input.callsign);
  const score = Math.max(0, Math.floor(input.score ?? input.summary?.score ?? 0));
  const bossDefeated = Boolean(input.bossDefeated ?? input.summary?.bossDefeated ?? false);
  const bossHpRemainingPct = bossDefeated
    ? 0
    : Math.max(
        1,
        Math.min(100, Math.round(input.bossHpRemainingPct ?? input.summary?.bossHpRemainingPct ?? 100)),
      );
  const maxCombo = Math.max(
    1,
    Math.min(8, Number((input.maxCombo ?? input.summary?.maxCombo ?? 1).toFixed(1))),
  );
  const rank = input.rank ?? input.summary?.rank ?? computePilotRank(score, bossDefeated);
  const sector = normalizeSectorId(
    input.sector ?? input.summary?.sector ?? input.snapshot?.sector ?? DEFAULT_SECTOR_ID,
  );
  const sectorCfg = getSectorConfig(sector);
  const placement = input.placement ?? null;
  const effectiveSnap = input.snapshot
    ? { ...input.snapshot, sector }
    : synthesizeFallbackSnapshot({
        score,
        bossDefeated,
        bossHpRemainingPct,
        maxCombo,
        sector,
      });

  // 1. Sector-Themed Card Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  if (sector === 'ORBITAL') {
    bgGrad.addColorStop(0, '#01040D');
    bgGrad.addColorStop(0.52, '#072242');
    bgGrad.addColorStop(1, '#040F24');
  } else if (sector === 'NEBULA') {
    bgGrad.addColorStop(0, '#180521');
    bgGrad.addColorStop(0.52, '#591340');
    bgGrad.addColorStop(1, '#260824');
  } else {
    bgGrad.addColorStop(0, '#061630');
    bgGrad.addColorStop(0.52, '#103F82');
    bgGrad.addColorStop(1, '#071B3D');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer Frame
  drawChamferRect(ctx, 24, 24, width - 48, height - 48, 24);
  ctx.fillStyle = 'rgba(5, 14, 32, 0.8)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = sectorCfg.uiAccent;
  ctx.stroke();

  // Header: Jetslash Wordmark + Sector Pill + Cloud9 x JetBrains Lockup
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 900 54px "Oxanium", sans-serif';
  ctx.fillText('Jetslash', 58, 94);

  ctx.fillStyle = sectorCfg.uiAccent;
  ctx.font = '800 18px "Orbitron", sans-serif';
  ctx.fillText(`// ${sectorCfg.indexLabel} ${sectorCfg.name}`, 332, 88);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#BAE6FD';
  ctx.font = '700 18px "Rajdhani", sans-serif';
  ctx.fillText('CLOUD9  ×  JETBRAINS', width - 58, 86);
  ctx.textAlign = 'left';

  // Left Column Top: Captured / Code-Recreated 16:9 Sortie Moment (592 x 333)
  const frameX = 58;
  const frameY = 122;
  const frameW = 592;
  const frameH = 333;

  ctx.save();
  drawChamferRect(ctx, frameX, frameY, frameW, frameH, 16);
  ctx.clip();
  let drewMoment = false;
  if (input.momentSource) {
    try {
      ctx.drawImage(input.momentSource, frameX, frameY, frameW, frameH);
      drewMoment = true;
    } catch {
      drewMoment = false;
    }
  }
  if (!drewMoment) {
    drawRecreatedMomentScene(ctx, frameX, frameY, frameW, frameH, effectiveSnap);
  }
  ctx.restore();

  drawChamferRect(ctx, frameX, frameY, frameW, frameH, 16);
  ctx.lineWidth = 2;
  ctx.strokeStyle = sectorCfg.uiAccent;
  ctx.stroke();

  // Left Column Bottom: Pilot Callsign & Placement Plate
  const callsignY = 474;
  const callsignH = 144;
  drawChamferRect(ctx, frameX, callsignY, frameW, callsignH, 16);
  ctx.fillStyle = 'rgba(9, 24, 50, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#7DD3FC';
  ctx.font = '700 17px "Rajdhani", sans-serif';
  ctx.fillText(
    placement !== null ? `CALLSIGN  //  RANKED #${placement}` : 'PILOT CALLSIGN',
    frameX + 24,
    callsignY + 38,
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 58px "Orbitron", sans-serif';
  ctx.fillText(callsign, frameX + 24, callsignY + 110);

  // Right Column Top: Final Score + Rank Badge
  const rightX = 676;
  const rightW = 466;

  drawChamferRect(ctx, rightX, 122, 310, 152, 16);
  ctx.fillStyle = 'rgba(9, 24, 50, 0.92)';
  ctx.fill();
  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(rightX, 140, 4, 116);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '700 17px "Rajdhani", sans-serif';
  ctx.fillText('FINAL SCORE', rightX + 22, 158);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 52px "Oxanium", monospace';
  ctx.fillText(score.toLocaleString('en-US'), rightX + 22, 232);

  const rankX = rightX + 324;
  const rankW = rightW - 324;
  drawChamferRect(ctx, rankX, 122, rankW, 152, 16);
  const rankGrad = ctx.createLinearGradient(rankX, 122, rankX + rankW, 274);
  rankGrad.addColorStop(0, '#00AEEF');
  rankGrad.addColorStop(0.55, '#8B5CF6');
  rankGrad.addColorStop(1, '#FF318C');
  ctx.fillStyle = rankGrad;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#041024';
  ctx.font = '800 16px "Rajdhani", sans-serif';
  ctx.fillText('RANK', rankX + rankW * 0.5, 154);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 68px "Orbitron", sans-serif';
  ctx.fillText(rank, rankX + rankW * 0.5, 238);
  ctx.textAlign = 'left';

  // Right Column Middle: Boss Status + Max Combo
  const statY = 292;
  const statH = 98;
  const halfStatW = (rightW - 14) / 2;

  drawChamferRect(ctx, rightX, statY, halfStatW, statH, 14);
  ctx.fillStyle = 'rgba(9, 24, 50, 0.92)';
  ctx.fill();
  ctx.fillStyle = bossDefeated ? '#FF318C' : '#38BDF8';
  ctx.fillRect(rightX, statY + 14, 4, statH - 28);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '700 16px "Rajdhani", sans-serif';
  ctx.fillText('BOSS STATUS', rightX + 18, statY + 32);

  ctx.fillStyle = bossDefeated ? '#FF4D9B' : '#FFFFFF';
  ctx.font = '800 28px "Oxanium", monospace';
  ctx.fillText(
    bossDefeated ? 'DEFEATED' : `${bossHpRemainingPct}% HP`,
    rightX + 18,
    statY + 74,
  );

  const comboX = rightX + halfStatW + 14;
  drawChamferRect(ctx, comboX, statY, halfStatW, statH, 14);
  ctx.fillStyle = 'rgba(9, 24, 50, 0.92)';
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(comboX, statY + 14, 4, statH - 28);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '700 16px "Rajdhani", sans-serif';
  ctx.fillText('MAX COMBO', comboX + 18, statY + 32);

  ctx.fillStyle = '#FDE047';
  ctx.font = '800 32px "Oxanium", monospace';
  ctx.fillText(`x${maxCombo.toFixed(1)}`, comboX + 18, statY + 74);

  // Right Column Bottom: Hosted QR Code (dynamic window.location.origin/card?...)
  const qrPayload =
    input.shareUrl ??
    buildPilotCardUrl({
      callsign,
      score,
      rank,
      sector,
      bossDefeated,
      bossHpRemainingPct,
      maxCombo,
      placement,
      snapshot: effectiveSnap,
    });
  const qr = encodeQrMatrix(qrPayload);

  const qrBoxY = 408;
  const qrBoxH = 210;
  drawChamferRect(ctx, rightX, qrBoxY, rightW, qrBoxH, 16);
  ctx.fillStyle = 'rgba(9, 24, 50, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const quiet = 3;
  const totalModules = qr.size + quiet * 2;
  const cell = Math.max(3, Math.floor(178 / totalModules));
  const qrDrawSize = cell * totalModules;
  const qrStartX = rightX + 18;
  const qrStartY = qrBoxY + Math.floor((qrBoxH - qrDrawSize) * 0.5);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrStartX, qrStartY, qrDrawSize, qrDrawSize);

  ctx.fillStyle = '#041024';
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r]![c]) {
        ctx.fillRect(
          qrStartX + (c + quiet) * cell,
          qrStartY + (r + quiet) * cell,
          cell,
          cell,
        );
      }
    }
  }

  const copyX = qrStartX + qrDrawSize + 22;
  ctx.fillStyle = '#38BDF8';
  ctx.font = '800 18px "Rajdhani", sans-serif';
  ctx.fillText('MOBILE PILOT CARD', copyX, qrBoxY + 76);

  ctx.fillStyle = '#E0F2FE';
  ctx.font = '600 16px "Rajdhani", sans-serif';
  ctx.fillText('Scan QR to recreate', copyX, qrBoxY + 108);
  ctx.fillText('your sortie moment.', copyX, qrBoxY + 132);

  return canvas.toDataURL('image/png');
}

export function downloadPilotCardPng(input: PilotCardRenderInput): string {
  const dataUrl = renderPilotCardDataUrl(input);
  if (!dataUrl) return '';
  const cleanSign = sanitizeCallsign(input.callsign);
  const cleanScore = Math.max(0, Math.floor(input.score ?? input.summary?.score ?? 0));
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = `jetslash-pilot-${cleanSign}-${cleanScore}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return dataUrl;
}
