import type { HudImperativeSink, PowerUpType } from '../state/ArcadeStore';
import { POWERUP_DURATIONS_SEC } from '../engine/weapons/WeaponSystem';

export const HUD_POPUP_POOL_SIZE = 14;

export interface HudDomRefs {
  root: HTMLDivElement | null;
  scoreValue: HTMLElement | null;
  timerValue: HTMLElement | null;
  timerPlate: HTMLElement | null;
  comboValue: HTMLElement | null;
  comboBarFill: HTMLElement | null;
  shieldPips: (HTMLElement | null)[];
  weaponRows: Record<Exclude<PowerUpType, 'FIREWALL'>, HTMLElement | null>;
  weaponTimers: Record<Exclude<PowerUpType, 'FIREWALL'>, HTMLElement | null>;
  weaponBars: Record<Exclude<PowerUpType, 'FIREWALL'>, HTMLElement | null>;
  bossPanel: HTMLElement | null;
  bossNameValue: HTMLElement | null;
  bossPctValue: HTMLElement | null;
  bossBarFill: HTMLElement | null;
  bossCoreBadge: HTMLElement | null;
  bannerBox: HTMLElement | null;
  bannerTitle: HTMLElement | null;
  bannerSub: HTMLElement | null;
  hitFlashOverlay: HTMLElement | null;
  popups: (HTMLDivElement | null)[];
}

interface PopupSlot {
  active: boolean;
  ndcX: number;
  ndcY: number;
  age: number;
  duration: number;
}

const WEAPON_KEYS: readonly Exclude<PowerUpType, 'FIREWALL'>[] = [
  'OVERCLOCK',
  'DOUBLE_SHOT',
  'MULTI_THREAD',
  'PAYLOAD',
  'REFACTOR',
];

/**
 * Zero-React-re-render 60fps imperative DOM bridge.
 * Mutates only textContent / CSS custom properties that actually changed since the last frame.
 */
export class ImperativeHudBridge implements HudImperativeSink {
  private refs: HudDomRefs | null = null;

  private lastScore = -1;
  private lastTimerTenths = -1;
  private lastComboTenths = -1;
  private lastShieldCharges = -1;
  private lastBossVisible = false;
  private lastBossPct = -1;
  private lastBossCore = false;
  private lastBossName = '';
  private lastBossAccent = '';

  private bannerRemainingSec = 0;
  private hitFlashRemainingSec = 0;
  private lastFrameMs = 0;

  private readonly popupSlots: PopupSlot[] = Array.from({ length: HUD_POPUP_POOL_SIZE }, () => ({
    active: false,
    ndcX: 0,
    ndcY: 0,
    age: 0,
    duration: 0.85,
  }));
  private popupCursor = 0;

  public bindRefs(refs: HudDomRefs | null): void {
    this.refs = refs;
    this.lastScore = -1;
    this.lastTimerTenths = -1;
    this.lastComboTenths = -1;
    this.lastShieldCharges = -1;
    this.lastBossVisible = false;
    this.lastBossPct = -1;
    this.lastBossCore = false;
    this.lastBossName = '';
    this.lastBossAccent = '';
    this.bannerRemainingSec = 0;
    this.hitFlashRemainingSec = 0;

    if (refs) {
      if (refs.hitFlashOverlay) {
        refs.hitFlashOverlay.dataset.flash = 'none';
      }
      for (let i = 0; i < this.popupSlots.length; i += 1) {
        this.popupSlots[i]!.active = false;
        const el = refs.popups[i];
        if (el) {
          el.style.opacity = '0';
        }
      }
    }
  }

  public updateFrame(snapshot: {
    score: number;
    timeRemainingSec: number;
    combo: number;
    comboProgress01: number;
    shieldCharges: number;
    activeTimers: Partial<Record<Exclude<PowerUpType, 'FIREWALL'>, number>>;
    bossActive: boolean;
    bossHp01: number;
    bossCoreExposed: boolean;
    bossName?: string;
    bossAccentHex?: string;
  }): void {
    const r = this.refs;
    if (!r || !r.root) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dt =
      this.lastFrameMs > 0 ? Math.min(0.1, Math.max(0.001, (nowMs - this.lastFrameMs) * 0.001)) : 1 / 60;
    this.lastFrameMs = nowMs;

    // 1. Score readout
    if (snapshot.score !== this.lastScore && r.scoreValue) {
      this.lastScore = snapshot.score;
      r.scoreValue.textContent = snapshot.score.toLocaleString('en-US').padStart(7, '0');
    }

    // 2. Countdown timer
    const timerTenths = Math.max(0, Math.ceil(snapshot.timeRemainingSec * 10));
    if (timerTenths !== this.lastTimerTenths && r.timerValue) {
      this.lastTimerTenths = timerTenths;
      const whole = Math.floor(timerTenths / 10);
      const frac = timerTenths % 10;
      r.timerValue.textContent = `${String(whole).padStart(2, '0')}.${frac}`;
      if (r.timerPlate) {
        r.timerPlate.dataset.urgent = snapshot.timeRemainingSec <= 10 ? 'true' : 'false';
      }
    }

    // 3. Combo multiplier & gauge
    const comboTenths = Math.round(snapshot.combo * 10);
    if (comboTenths !== this.lastComboTenths && r.comboValue) {
      this.lastComboTenths = comboTenths;
      r.comboValue.textContent = `x${(comboTenths / 10).toFixed(1)}`;
      r.comboValue.dataset.high = snapshot.combo >= 4 ? 'true' : 'false';
    }
    if (r.comboBarFill) {
      r.comboBarFill.style.transform = `scaleX(${snapshot.comboProgress01.toFixed(3)})`;
    }

    // 4. Firewall shield pips (0..2)
    if (snapshot.shieldCharges !== this.lastShieldCharges) {
      this.lastShieldCharges = snapshot.shieldCharges;
      for (let i = 0; i < r.shieldPips.length; i += 1) {
        const pip = r.shieldPips[i];
        if (pip) {
          pip.dataset.charged = i < snapshot.shieldCharges ? 'true' : 'false';
        }
      }
    }

    // 5. Active weapon timers
    for (let i = 0; i < WEAPON_KEYS.length; i += 1) {
      const key = WEAPON_KEYS[i]!;
      const row = r.weaponRows[key];
      if (!row) continue;
      const rem = snapshot.activeTimers[key] ?? 0;
      if (rem > 0.02) {
        row.style.display = 'grid';
        const timerEl = r.weaponTimers[key];
        if (timerEl) {
          timerEl.textContent = `${rem.toFixed(1)}s`;
        }
        const barEl = r.weaponBars[key];
        if (barEl) {
          const frac = Math.max(0, Math.min(1, rem / POWERUP_DURATIONS_SEC[key]));
          barEl.style.transform = `scaleX(${frac.toFixed(3)})`;
        }
      } else {
        row.style.display = 'none';
      }
    }

    // 6. Segmented 0x00 NULL-POINTER Boss HP Bar
    if (r.bossPanel) {
      if (snapshot.bossActive !== this.lastBossVisible) {
        this.lastBossVisible = snapshot.bossActive;
        r.bossPanel.style.opacity = snapshot.bossActive ? '1' : '0';
        r.bossPanel.style.transform = snapshot.bossActive ? 'translateY(0)' : 'translateY(-14px)';
      }
      if (snapshot.bossActive) {
        if (snapshot.bossName && snapshot.bossName !== this.lastBossName && r.bossNameValue) {
          this.lastBossName = snapshot.bossName;
          r.bossNameValue.textContent = snapshot.bossName;
        }
        if (snapshot.bossAccentHex && snapshot.bossAccentHex !== this.lastBossAccent && r.bossBarFill) {
          this.lastBossAccent = snapshot.bossAccentHex;
          r.bossBarFill.style.background = snapshot.bossAccentHex;
        }
        const pct = Math.max(0, Math.ceil(snapshot.bossHp01 * 100));
        if (pct !== this.lastBossPct && r.bossPctValue) {
          this.lastBossPct = pct;
          r.bossPctValue.textContent = `${pct}%`;
        }
        if (r.bossBarFill) {
          r.bossBarFill.style.transform = `scaleX(${snapshot.bossHp01.toFixed(3)})`;
        }
        if (snapshot.bossCoreExposed !== this.lastBossCore && r.bossCoreBadge) {
          this.lastBossCore = snapshot.bossCoreExposed;
          r.bossCoreBadge.dataset.exposed = snapshot.bossCoreExposed ? 'true' : 'false';
          r.bossCoreBadge.textContent = snapshot.bossCoreExposed
            ? 'CORE EXPOSED — 2X DAMAGE'
            : 'DESTROY WING PYLONS';
        }
      }
    }

    // 7. Wave / Boss Callout Banner & Hit/Shield Screen Flash decay
    if (this.bannerRemainingSec > 0 && r.bannerBox) {
      this.bannerRemainingSec -= dt;
      if (this.bannerRemainingSec <= 0) {
        r.bannerBox.dataset.visible = 'false';
      }
    }
    if (this.hitFlashRemainingSec > 0 && r.hitFlashOverlay) {
      this.hitFlashRemainingSec -= dt;
      if (this.hitFlashRemainingSec <= 0) {
        r.hitFlashOverlay.dataset.flash = 'none';
      }
    }

    // 8. Pooled 3D-projected floating score popups
    const width = r.root.clientWidth || 1280;
    const height = r.root.clientHeight || 720;
    for (let i = 0; i < HUD_POPUP_POOL_SIZE; i += 1) {
      const slot = this.popupSlots[i]!;
      if (!slot.active) continue;
      const el = r.popups[i];
      slot.age += dt;
      if (slot.age >= slot.duration || !el) {
        slot.active = false;
        if (el) el.style.opacity = '0';
        continue;
      }
      const progress = slot.age / slot.duration;
      const px = (slot.ndcX * 0.5 + 0.5) * width;
      const py = (-slot.ndcY * 0.5 + 0.5) * height - progress * 44;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = (1 - progress * progress).toFixed(2);
    }
  }

  public triggerBanner(
    title: string,
    subtitle = '',
    tone: 'c9' | 'jb' | 'boss' = 'c9',
  ): void {
    const r = this.refs;
    if (!r || !r.bannerBox) return;
    if (r.bannerTitle) r.bannerTitle.textContent = title;
    if (r.bannerSub) r.bannerSub.textContent = subtitle;
    r.bannerBox.dataset.tone = tone;
    r.bannerBox.dataset.visible = 'true';
    this.bannerRemainingSec = 2.35;
  }

  public triggerHitFlash(kind: 'shield' | 'damage'): void {
    const r = this.refs;
    if (!r || !r.hitFlashOverlay) return;
    r.hitFlashOverlay.dataset.flash = kind;
    this.hitFlashRemainingSec = kind === 'damage' ? 0.34 : 0.24;
  }

  public spawnScorePopup(ndcX: number, ndcY: number, label: string, accent: string): void {
    const r = this.refs;
    if (!r) return;

    const idx = this.popupCursor;
    this.popupCursor = (this.popupCursor + 1) % HUD_POPUP_POOL_SIZE;

    const slot = this.popupSlots[idx]!;
    slot.active = true;
    slot.ndcX = ndcX;
    slot.ndcY = ndcY;
    slot.age = 0;
    slot.duration = 0.82;

    const el = r.popups[idx];
    if (el) {
      el.textContent = label;
      el.style.color = accent;
      el.style.opacity = '1';
    }
  }
}
