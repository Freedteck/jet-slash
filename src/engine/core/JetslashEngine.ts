import * as THREE from 'three';
import {
  ATTRACT_SECTOR_CYCLE_SEC,
  DEFAULT_OPERATOR_CONFIG,
  DEFAULT_SECTOR_ID,
  getNextSectorId,
  getSectorConfig,
  normalizeSectorId,
  type GamePhase,
  type HudImperativeSink,
  type OperatorConfig,
  type PowerUpType,
  type RunSummary,
  type SectorConfig,
  type SectorId,
} from '../../state/ArcadeStore';
import { ATTRACT_MANUAL_HOLD_SEC } from './SectorConfig';
import { AIPilot } from '../director/AIPilot';
import { ScoreSystem } from '../director/ScoreSystem';
import { WaveDirector } from '../director/WaveDirector';
import { EnemyFleet } from '../entities/EnemyFleet';
import { NullPointerBoss } from '../entities/NullPointerBoss';
import { POWERUP_META, PowerUpCanisters } from '../entities/PowerUpCanisters';
import {
  ProjectileField,
  REFACTOR_BEAM_HALF_WIDTH,
  REFACTOR_TICK_DAMAGE,
} from '../entities/ProjectileField';
import { PLAYER_CORE_HIT_RADIUS, SkyPiercerJet } from '../entities/SkyPiercerJet';
import { ExplosionPool } from '../vfx/ExplosionPool';
import { StratosphereScene } from '../vfx/StratosphereScene';
import {
  TITLE_WORDMARK_END_X,
  TITLE_WORDMARK_START_X,
  TITLE_Y,
  TITLE_Z,
  TitleSlashRig,
} from '../vfx/TitleSlashRig';
import { WeaponSystem } from '../weapons/WeaponSystem';
import { CameraRig } from './CameraRig';
import { InputManager } from './InputManager';
import {
  clamp,
  CORRIDOR_HALF_WIDTH,
  FIXED_DT,
  FixedStepAccumulator,
  LAUNCH_SWOOP_DURATION,
  PLAYER_Z,
} from './MathScratch';
import type {
  HighlightMomentSnapshot,
  SnapshotBossMode,
  SnapshotEnemyType,
} from '../../ui/card/pilotCardUrl';

export type EngineSfxEvent =
  | 'TITLE_SLASH'
  | 'LAUNCH_SWOOP'
  | 'PRIMARY_SHOT'
  | 'OVERCLOCK_SHOT'
  | 'PAYLOAD_LAUNCH'
  | 'PAYLOAD_BLAST'
  | 'REFACTOR_PULSE'
  | 'POWERUP_PICKUP'
  | 'SHIELD_DEFLECT'
  | 'PLAYER_HIT'
  | 'ENEMY_DESTROY'
  | 'SQUADRON_WIPE'
  | 'BOSS_ALERT'
  | 'BOSS_LASER'
  | 'BOSS_PYLON_SHATTER'
  | 'BOSS_DEFEATED'
  | 'RUN_COMPLETE';

export type MusicIntensityTier = 0 | 1 | 2 | 3; // 0 = Attract, 1 = Wave 1, 2 = Wave 2, 3 = Boss

export interface EngineAudioSink {
  playSfx(event: EngineSfxEvent): void;
  setMusicIntensity(tier: MusicIntensityTier): void;
  setRefactorBeamHum(active: boolean): void;
}

export interface JetslashEngineCallbacks {
  onPhaseChange?: (phase: GamePhase, summary?: RunSummary) => void;
  onSectorChange?: (sector: SectorId) => void;
  onFirstUserGesture?: () => void;
}

export interface JetslashEngineOptions {
  canvas?: HTMLCanvasElement | null;
  headless?: boolean;
  initialConfig?: OperatorConfig;
  initialSector?: SectorId;
  hudSink?: HudImperativeSink | null;
  audioSink?: EngineAudioSink | null;
  callbacks?: JetslashEngineCallbacks;
}

export const PLAYER_IFRAME_DURATION = 1.2;
const BOSS_VICTORY_CELEBRATION_SEC = 1.1;

export class JetslashEngine {
  public readonly scene: THREE.Scene;
  public readonly cameraRig: CameraRig;
  public readonly input: InputManager;
  public readonly clock = new FixedStepAccumulator();

  public readonly stratosphere: StratosphereScene;
  public readonly heroJet: SkyPiercerJet;
  public readonly demoJet: SkyPiercerJet;
  public readonly titleSlashRig: TitleSlashRig;

  // Pooled Combat & Director Subsystems
  public readonly weapons = new WeaponSystem();
  public readonly demoWeapons = new WeaponSystem();
  public readonly scoreSystem = new ScoreSystem();
  public readonly waveDirector = new WaveDirector();
  public readonly aiPilot = new AIPilot();
  public readonly projectiles: ProjectileField;
  public readonly canisters: PowerUpCanisters;
  public readonly enemyFleet: EnemyFleet;
  public readonly boss: NullPointerBoss;
  public readonly explosions: ExplosionPool;

  private renderer: THREE.WebGLRenderer | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private lastRafMs: number | null = null;

  private phase: GamePhase = 'ATTRACT';
  private currentSectorId: SectorId = DEFAULT_SECTOR_ID;
  private attractSectorTimerSec = 0;
  private attractManualHoldSec = 0;
  private config: OperatorConfig;
  private hudSink: HudImperativeSink | null;
  private audioSink: EngineAudioSink | null;
  private titleOverlayEl: HTMLElement | null = null;
  private titleUncutRect: SVGRectElement | null = null;
  private titleUpperRect: SVGRectElement | null = null;
  private titleLowerRect: SVGRectElement | null = null;
  private titleSeamRect: SVGRectElement | null = null;
  private readonly callbacks: JetslashEngineCallbacks;
  private readonly scratchProj = new THREE.Vector3();

  private launchElapsedSec = 0;
  private runElapsedSec = 0;
  private bossVictoryCountdownSec = -1;
  private attractDemoClock = 0;
  private playerVelXNorm = 0;
  private disposed = false;

  // Local offscreen 16:9 action frame capture & compact QR highlight snapshot
  private momentCanvas: HTMLCanvasElement | null = null;
  private momentCtx: CanvasRenderingContext2D | null = null;
  private hasCapturedRunMoment = false;
  private momentPriority = 0;
  private pendingCapturePriority = 0;
  private lastHighlightSnapshot: HighlightMomentSnapshot | null = null;

  // Reusable scratch projection point & HUD frame snapshot (zero per-frame GC)
  private readonly scratchNdc = { x: 0, y: 0 };
  private readonly hudSnapshot = {
    score: 0,
    timeRemainingSec: 75,
    combo: 1,
    comboProgress01: 0,
    shieldCharges: 0,
    activeTimers: {} as Partial<Record<Exclude<PowerUpType, 'FIREWALL'>, number>>,
    bossActive: false,
    bossHp01: 1,
    bossCoreExposed: false,
    bossName: '0x00 NULL-POINTER',
    bossAccentHex: '#FF318C',
  };

  constructor(options: JetslashEngineOptions = {}) {
    this.config = options.initialConfig ? { ...options.initialConfig } : { ...DEFAULT_OPERATOR_CONFIG };
    this.currentSectorId = normalizeSectorId(options.initialSector ?? DEFAULT_SECTOR_ID);
    this.hudSink = options.hudSink ?? null;
    this.audioSink = options.audioSink ?? null;
    this.callbacks = options.callbacks ?? {};

    this.scene = new THREE.Scene();
    this.cameraRig = new CameraRig(16 / 9);
    this.input = new InputManager({
      corridorHalfWidth: CORRIDOR_HALF_WIDTH,
      onFirstUserGesture: () => {
        this.callbacks.onFirstUserGesture?.();
      },
    });

    this.stratosphere = new StratosphereScene(this.scene, this.currentSectorId);
    this.projectiles = new ProjectileField(this.scene);
    this.canisters = new PowerUpCanisters(this.scene);
    this.enemyFleet = new EnemyFleet(this.scene);
    this.boss = new NullPointerBoss(this.scene);
    this.explosions = new ExplosionPool(this.scene);

    this.heroJet = new SkyPiercerJet();
    this.demoJet = new SkyPiercerJet();
    this.scene.add(this.heroJet.root);
    this.scene.add(this.demoJet.root);

    this.titleSlashRig = new TitleSlashRig(this.scene);
    this.applySectorToEntities(getSectorConfig(this.currentSectorId), true);

    if (!options.headless && options.canvas) {
      this.initRenderer(options.canvas);
      this.input.attach(options.canvas);
    }

    this.enterAttractState();
    this.renderImmediateFrame();
  }

  private initRenderer(canvas: HTMLCanvasElement): void {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.syncViewportSize(canvas);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => {
          this.syncViewportSize(canvas);
        });
        this.resizeObserver.observe(canvas);
      }
    } catch {
      this.renderer = null;
    }
  }

  public syncViewportSize(canvas: HTMLCanvasElement): void {
    if (!this.renderer) return;
    const width = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.cameraRig.setAspect(width, height);
    this.titleSlashRig.setViewportAspect(width / height);
  }

  public setHudSink(sink: HudImperativeSink | null): void {
    this.hudSink = sink;
  }

  public setTitleOverlayElement(el: HTMLElement | null): void {
    this.titleOverlayEl = el;
    this.titleUncutRect = el?.querySelector<SVGRectElement>('rect[data-slash-part="uncut"]') ?? null;
    this.titleUpperRect = el?.querySelector<SVGRectElement>('rect[data-slash-part="upper"]') ?? null;
    this.titleLowerRect = el?.querySelector<SVGRectElement>('rect[data-slash-part="lower"]') ?? null;
    this.titleSeamRect = el?.querySelector<SVGRectElement>('rect[data-slash-part="seam"]') ?? null;
    this.renderImmediateFrame();
  }

  private renderImmediateFrame(): void {
    const launchProgress01 =
      this.phase === 'LAUNCHING' ? clamp(this.launchElapsedSec / LAUNCH_SWOOP_DURATION, 0, 1) : 0;
    this.cameraRig.update({
      dt: 0,
      phase: this.phase,
      launchProgress01,
      playerX: this.heroJet.x,
      playerVelXNorm: this.playerVelXNorm,
      bossActive: this.phase === 'PLAYING' && this.boss.isActive(),
    });
    this.syncTitleOverlayProjection(launchProgress01);
    if (this.renderer) {
      this.renderer.render(this.scene, this.cameraRig.camera);
    }
  }

  public setAudioSink(sink: EngineAudioSink | null): void {
    this.audioSink = sink;
  }

  public setConfig(config: OperatorConfig): void {
    this.config = { ...config };
  }

  public getSector(): SectorId {
    return this.currentSectorId;
  }

  public getSectorConfig(): SectorConfig {
    return getSectorConfig(this.currentSectorId);
  }

  public getAttractCycleProgress01(): number {
    if (this.attractManualHoldSec > 0) {
      return 0;
    }
    return clamp(this.attractSectorTimerSec / ATTRACT_SECTOR_CYCLE_SEC, 0, 1);
  }

  private applySectorToEntities(cfg: SectorConfig, immediateSky: boolean): void {
    this.stratosphere.setSector(cfg, immediateSky);
    this.heroJet.setSector(cfg);
    this.demoJet.setSector(cfg);
    this.titleSlashRig.setSector(cfg);
    this.enemyFleet.setSector(cfg);
    this.canisters.setSector(cfg.id);
    this.boss.setSector(cfg);
    this.waveDirector.setSector(cfg);
  }

  public setSector(
    sectorId: SectorId,
    options?: { lockSelection?: boolean; immediate?: boolean },
  ): void {
    const normalized = normalizeSectorId(sectorId);
    const changed = normalized !== this.currentSectorId;
    this.currentSectorId = normalized;
    this.attractSectorTimerSec = 0;
    if (options?.lockSelection) {
      this.attractManualHoldSec = ATTRACT_MANUAL_HOLD_SEC;
    }
    const immediate = options?.immediate ?? true;
    this.applySectorToEntities(getSectorConfig(normalized), immediate);
    if (immediate) {
      this.renderImmediateFrame();
    }
    if (changed) {
      this.callbacks.onSectorChange?.(normalized);
    }
  }

  public selectSector(sectorId: SectorId): void {
    this.setSector(sectorId, { lockSelection: true, immediate: true });
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getRunElapsedSec(): number {
    return this.runElapsedSec;
  }

  public getTimeRemainingSec(): number {
    return Math.max(0, this.config.runDurationSec - this.runElapsedSec);
  }

  public getTotalPooledActiveCount(): number {
    return (
      this.projectiles.activeCount +
      this.canisters.activeCount +
      this.enemyFleet.activeCount +
      this.explosions.activeCount +
      (this.boss.isActive() ? 1 : 0)
    );
  }

  public triggerHitStop(durationSec = 0.045): void {
    this.clock.triggerHitStop(durationSec);
  }

  public start(): void {
    if (this.disposed || this.rafId !== null || typeof requestAnimationFrame === 'undefined') {
      return;
    }
    this.lastRafMs = null;
    const loop = (nowMs: number) => {
      if (this.disposed) return;
      const rawDt = this.lastRafMs === null ? FIXED_DT : (nowMs - this.lastRafMs) * 0.001;
      this.lastRafMs = nowMs;
      this.tick(rawDt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastRafMs = null;
  }

  public startLaunch(): void {
    if (this.phase !== 'ATTRACT' && this.phase !== 'SCORE_CARD') {
      return;
    }
    this.resetRun();
    this.input.clearLaunchQueue();
    this.launchElapsedSec = 0;
    this.demoJet.root.visible = false;
    this.heroJet.root.visible = true;
    this.stratosphere.setWaveActTarget(1);
    this.cameraRig.addTrauma(0.32);
    this.audioSink?.playSfx('LAUNCH_SWOOP');
    this.audioSink?.setMusicIntensity(1);
    this.setPhase('LAUNCHING');
  }

  public returnToAttract(): void {
    this.enterAttractState();
  }

  /**
   * Releases 100% of pooled combat entities, resets timers/weapons/score/boss cleanly with zero drift.
   */
  public resetRun(): void {
    this.clock.reset();
    this.runElapsedSec = 0;
    this.bossVictoryCountdownSec = -1;
    this.playerVelXNorm = 0;

    this.weapons.reset();
    this.demoWeapons.reset();
    this.scoreSystem.reset();
    this.waveDirector.reset();
    this.aiPilot.reset();

    this.projectiles.resetAll();
    this.canisters.resetAll();
    this.enemyFleet.resetAll();
    this.boss.reset();
    this.explosions.resetAll();

    this.heroJet.invulnerableTimer = 0;
    this.heroJet.setLogicalPosition(0, PLAYER_Z);
    this.heroJet.setThrustBoost(1.12);
    this.heroJet.updateVisuals(0, 0, this.weapons.getJetVisualState());

    this.demoJet.invulnerableTimer = 0;
    this.demoJet.setLogicalPosition(0, PLAYER_Z - 3.3);
    this.demoJet.updateVisuals(0, 0, this.demoWeapons.getJetVisualState());

    this.input.syncPlayerAnchor(0);
    this.stratosphere.setWaveActTarget(1);
    this.audioSink?.setRefactorBeamHum(false);
  }

  private enterAttractState(): void {
    this.resetRun();
    this.attractDemoClock = 0;
    this.attractSectorTimerSec = 0;
    this.attractManualHoldSec = 0;
    this.launchElapsedSec = 0;
    this.input.clearLaunchQueue();
    this.titleSlashRig.resetSlashSequence();
    this.heroJet.root.visible = true;
    this.demoJet.root.visible = true;

    // Immediately populate True Attract Mode with live AI demo flight, Shield Aura & Twin Shot
    this.demoWeapons.activatePowerUp('DOUBLE_SHOT');
    this.demoWeapons.activatePowerUp('FIREWALL');
    this.waveDirector.seedInitialAttractAction(this.enemyFleet, this.canisters);

    this.cameraRig.resetToAttract();
    this.stepAttractSimulation(FIXED_DT);
    this.audioSink?.setMusicIntensity(0);
    this.setPhase('ATTRACT');
    this.renderImmediateFrame();
  }

  private beginActivePlay(): void {
    this.resetRun();
    this.heroJet.root.scale.setScalar(1);
    this.hasCapturedRunMoment = false;
    this.momentPriority = 0;
    this.pendingCapturePriority = 0;
    this.lastHighlightSnapshot = null;
    this.demoJet.root.visible = false;
    this.heroJet.root.visible = true;
    this.audioSink?.setMusicIntensity(1);
    this.setPhase('PLAYING');
    const secCfg = this.getSectorConfig();
    this.hudSink?.triggerBanner('WAVE 1', secCfg.boss.wave1Subtitle, 'c9');
    this.pushHudFrame();
  }

  private finishRun(): void {
    if (!this.lastHighlightSnapshot) {
      this.captureHighlightSnapshot();
    }
    if (!this.hasCapturedRunMoment && this.renderer) {
      this.renderer.render(this.scene, this.cameraRig.camera);
      this.captureRendererToMomentCanvas(1);
    }
    this.audioSink?.setRefactorBeamHum(false);
    this.audioSink?.playSfx('RUN_COMPLETE');
    this.audioSink?.setMusicIntensity(0);
    this.projectiles.updateRefactorBeamVisual(false, 0, 0, 0);

    const summary = this.scoreSystem.buildRunSummary({
      bossHp01: this.boss.getHp01(),
      durationPlayedSec: Math.min(this.runElapsedSec, this.config.runDurationSec),
      configuredDurationSec: this.config.runDurationSec,
      sector: this.currentSectorId,
    });
    this.setPhase('SCORE_CARD', summary);
  }

  private requestMomentCapture(priority: number, burstPos?: { x: number; z: number }): void {
    if (priority > this.momentPriority) {
      this.captureHighlightSnapshot(burstPos);
      if (!this.renderer) {
        this.momentPriority = priority;
      } else if (priority > this.pendingCapturePriority) {
        this.pendingCapturePriority = priority;
      }
    }
  }

  private captureHighlightSnapshot(burstPos?: { x: number; z: number }): void {
    const vis = this.weapons.getJetVisualState();
    let weaponMask = 0;
    if (vis.shieldCharges > 0) weaponMask |= 1;
    if (vis.overclock01 > 0) weaponMask |= 2;
    if (vis.spreadTier === 1) weaponMask |= 4;
    if (vis.spreadTier === 2) weaponMask |= 8;
    if (vis.payload01 > 0) weaponMask |= 16;
    if (vis.refactor01 > 0) weaponMask |= 32;

    let bossMode: SnapshotBossMode = 0;
    if (this.boss.state === 'DEFEATED') {
      bossMode = 4;
    } else if (this.boss.isActive()) {
      if (this.boss.isCoreExposed()) bossMode = 3;
      else if (this.boss.isLaserLethal() || this.boss.isLaserTelegraphing()) bossMode = 2;
      else bossMode = 1;
    }

    const enemies: HighlightMomentSnapshot['enemies'] = [];
    const activeEnemies = this.enemyFleet.pool.active;
    for (let i = 0; i < activeEnemies.length && enemies.length < 5; i += 1) {
      const e = activeEnemies[i]!;
      if (e.z < -40 || e.z > 10) continue;
      const t: SnapshotEnemyType =
        e.archetype === 'COMPILER_CARRIER'
          ? 2
          : e.archetype === 'GLITCH_INTERCEPTOR'
            ? 1
            : 0;
      enemies.push({ t, x: e.x, z: e.z });
    }

    const projectiles: HighlightMomentSnapshot['projectiles'] = [];
    if (burstPos) {
      projectiles.push({ k: 3, x: burstPos.x, z: burstPos.z });
    }
    const rockets = this.projectiles.playerRockets.active;
    for (let i = 0; i < rockets.length && projectiles.length < 3; i += 1) {
      const r = rockets[i]!;
      projectiles.push({ k: 1, x: r.x, z: r.z });
    }
    const eShots = this.projectiles.enemyShots.active;
    for (let i = 0; i < eShots.length && projectiles.length < 6; i += 1) {
      const s = eShots[i]!;
      projectiles.push({ k: 2, x: s.x, z: s.z });
    }
    const pBolts = this.projectiles.playerBolts.active;
    for (let i = 0; i < pBolts.length && projectiles.length < 7; i += 1) {
      const b = pBolts[i]!;
      projectiles.push({ k: 0, x: b.x, z: b.z });
    }

    this.lastHighlightSnapshot = {
      sector: this.currentSectorId,
      act: this.waveDirector.getCurrentAct(),
      playerX: this.heroJet.x,
      playerBank: clamp(this.playerVelXNorm, -1, 1),
      weaponMask,
      bossMode,
      bossX: this.boss.x,
      bossZ: this.boss.z,
      bossHpPct: Math.round(this.boss.getHp01() * 100),
      leftCurtainX: this.boss.leftCurtainX,
      rightCurtainX: this.boss.rightCurtainX,
      enemies,
      projectiles,
    };
  }

  public getCapturedHighlightSnapshot(): HighlightMomentSnapshot | null {
    return this.lastHighlightSnapshot;
  }

  private captureRendererToMomentCanvas(priority: number): void {
    if (!this.renderer || typeof document === 'undefined') return;
    try {
      if (!this.momentCanvas) {
        this.momentCanvas = document.createElement('canvas');
        this.momentCanvas.width = 640;
        this.momentCanvas.height = 360;
        this.momentCtx = this.momentCanvas.getContext('2d');
      }
      if (!this.momentCtx) return;
      this.momentCtx.drawImage(this.renderer.domElement, 0, 0, 640, 360);
      this.hasCapturedRunMoment = true;
      this.momentPriority = priority;
      this.pendingCapturePriority = 0;
    } catch {
      this.pendingCapturePriority = 0;
    }
  }

  public getCapturedMomentCanvas(): HTMLCanvasElement | null {
    return this.hasCapturedRunMoment ? this.momentCanvas : null;
  }

  public getCapturedMomentDataUrl(): string | null {
    if (!this.hasCapturedRunMoment || !this.momentCanvas) {
      return null;
    }
    try {
      return this.momentCanvas.toDataURL('image/jpeg', 0.88);
    } catch {
      return null;
    }
  }

  private setPhase(next: GamePhase, summary?: RunSummary): void {
    if (this.phase === next && !summary) {
      return;
    }
    this.phase = next;
    this.callbacks.onPhaseChange?.(next, summary);
  }

  public tick(rawDtSec: number): void {
    if (this.disposed) return;

    const { steps, clampedDt } = this.clock.consume(rawDtSec);

    for (let s = 0; s < steps; s += 1) {
      this.stepSimulation(FIXED_DT);
    }

    const launchProgress01 =
      this.phase === 'LAUNCHING' ? clamp(this.launchElapsedSec / LAUNCH_SWOOP_DURATION, 0, 1) : 0;

    this.cameraRig.update({
      dt: clampedDt,
      phase: this.phase,
      launchProgress01,
      playerX: this.heroJet.x,
      playerVelXNorm: this.playerVelXNorm,
      bossActive: this.phase === 'PLAYING' && this.boss.isActive(),
    });

    this.syncTitleOverlayProjection(launchProgress01);

    if (this.renderer) {
      this.renderer.render(this.scene, this.cameraRig.camera);
      if (this.phase === 'PLAYING' && this.pendingCapturePriority > 0) {
        this.captureRendererToMomentCanvas(this.pendingCapturePriority);
      }
    }
  }

  private syncTitleOverlayProjection(launchProgress01: number): void {
    const el = this.titleOverlayEl;
    if (!el || (this.phase !== 'ATTRACT' && this.phase !== 'LAUNCHING')) {
      return;
    }
    const parent = el.parentElement;
    const width = parent?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
    const height = parent?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720;

    this.cameraRig.camera.updateMatrixWorld();

    const titleXScale = this.titleSlashRig.getTitleXScale();
    this.scratchProj
      .set(TITLE_WORDMARK_START_X * titleXScale, TITLE_Y, TITLE_Z)
      .project(this.cameraRig.camera);
    const leftPx = (this.scratchProj.x * 0.5 + 0.5) * width;
    const centerYPx = (-this.scratchProj.y * 0.5 + 0.5) * height;

    this.scratchProj
      .set(TITLE_WORDMARK_END_X * titleXScale, TITLE_Y, TITLE_Z)
      .project(this.cameraRig.camera);
    const rightPx = (this.scratchProj.x * 0.5 + 0.5) * width;

    const spanPx = Math.max(160, rightPx - leftPx);
    const slashCut = this.titleSlashRig.getSlashCut01();
    el.style.setProperty('--title-left', `${leftPx.toFixed(1)}px`);
    el.style.setProperty('--title-width', `${spanPx.toFixed(1)}px`);
    el.style.setProperty('--title-cy', `${centerYPx.toFixed(1)}px`);
    el.style.setProperty('--launch-fade', Math.max(0, 1 - launchProgress01 * 1.35).toFixed(3));

    const svgSpan = 720;
    const cutX = slashCut * svgSpan;
    if (this.titleUncutRect) {
      this.titleUncutRect.setAttribute('x', cutX.toFixed(1));
      this.titleUncutRect.setAttribute('width', Math.max(0, svgSpan + 30 - cutX).toFixed(1));
    }
    if (this.titleUpperRect) {
      this.titleUpperRect.setAttribute('width', (cutX + 20).toFixed(1));
    }
    if (this.titleLowerRect) {
      this.titleLowerRect.setAttribute('width', (cutX + 20).toFixed(1));
    }
    if (this.titleSeamRect) {
      this.titleSeamRect.setAttribute('width', Math.max(0, cutX - 10).toFixed(1));
    }
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'ATTRACT') {
      this.stepAttractSimulation(dt);
      return;
    }

    if (this.phase === 'LAUNCHING') {
      this.launchElapsedSec += dt;
      const progress01 = clamp(this.launchElapsedSec / LAUNCH_SWOOP_DURATION, 0, 1);
      this.stratosphere.update(dt, 1.5);
      this.explosions.update(dt);
      this.titleSlashRig.update({
        dt,
        phase: 'LAUNCHING',
        launchProgress01: progress01,
        heroJet: this.heroJet,
      });

      if (progress01 >= 1) {
        this.beginActivePlay();
      }
      return;
    }

    if (this.phase === 'PLAYING') {
      this.stepPlayingSimulation(dt);
      return;
    }

    // SCORE_CARD flyby
    this.stratosphere.update(dt, 0.78);
    this.explosions.update(dt);
    this.attractDemoClock += dt;
    this.playerVelXNorm = Math.sin(this.attractDemoClock * 1.2) * 0.25;
    this.heroJet.updateVisuals(dt, this.playerVelXNorm, this.weapons.getJetVisualState());
  }

  private stepAttractSimulation(dt: number): void {
    this.attractDemoClock += dt;
    if (this.attractManualHoldSec > 0) {
      this.attractManualHoldSec = Math.max(0, this.attractManualHoldSec - dt);
    } else {
      this.attractSectorTimerSec += dt;
      if (this.attractSectorTimerSec >= ATTRACT_SECTOR_CYCLE_SEC) {
        this.attractSectorTimerSec = 0;
        this.setSector(getNextSectorId(this.currentSectorId), {
          lockSelection: false,
          immediate: false,
        });
      }
    }
    this.stratosphere.update(dt, 1.12);

    this.titleSlashRig.update({
      dt,
      phase: 'ATTRACT',
      launchProgress01: 0,
      heroJet: this.heroJet,
    });
    this.heroJet.updateBurnerFlicker(dt);

    if (this.titleSlashRig.consumeSlashTriggerFlag()) {
      this.audioSink?.playSfx('TITLE_SLASH');
    }

    // True Attract Mode: Active AI Demo Pilot weaving, banking, and fighting incoming drones
    // Positioned at PLAYER_Z - 3.3 so the jet and dogfights sit cleanly above the Launch CTA,
    // while ordnance range is capped at z >= -24 so newly spawned squadrons fly visibly along their upper paths!
    const demoZ = PLAYER_Z - 3.3;
    const attractEngageMinZ = -24.0;
    this.waveDirector.stepAttractDemo(dt, this.enemyFleet, this.canisters);

    const steer = this.aiPilot.step({
      dt,
      currentX: this.demoJet.x,
      pilotZ: demoZ,
      fleet: this.enemyFleet,
      projectiles: this.projectiles,
      canisters: this.canisters,
      boss: this.boss,
    });
    this.demoJet.setLogicalPosition(steer.x, demoZ);
    this.demoJet.updateVisuals(dt, steer.velXNorm, this.demoWeapons.getJetVisualState());

    const demoBeam = this.fireWeaponsForJet(dt, this.demoJet, this.demoWeapons, true, false);
    if (!demoBeam) {
      this.projectiles.updateRefactorBeamVisual(false, 0, 0, 0);
    }
    const nearestX = this.enemyFleet.findNearestEnemyX(this.demoJet.x);
    this.projectiles.stepProjectiles(dt, nearestX, attractEngageMinZ);
    this.enemyFleet.step(dt, this.demoJet.x, demoZ, this.projectiles, false);
    this.canisters.step(dt, this.demoJet.x, demoZ, (canister) => {
      this.demoWeapons.activatePowerUp(canister.type);
      this.explosions.spawnBurst({
        x: canister.x,
        z: canister.z,
        colorHex: POWERUP_META[canister.type].colorHex,
        count: 8,
        ringEndRadius: 2.6,
      });
    });

    this.resolveOrdnanceVsEnemies(false);

    // Clear enemy shots or drones clashing with demo wingman shield/hull with crisp bursts
    const eShots = this.projectiles.enemyShots.active;
    for (let i = eShots.length - 1; i >= 0; i -= 1) {
      const s = eShots[i]!;
      if (Math.hypot(s.x - this.demoJet.x, s.z - demoZ) <= PLAYER_CORE_HIT_RADIUS + s.radius) {
        this.projectiles.enemyShots.release(s);
        const res = this.demoWeapons.resolveIncomingHit();
        if (res === 'SHIELD_ABSORBED') {
          this.demoJet.triggerShieldImpactFlash();
        }
        this.explosions.spawnBurst({
          x: s.x,
          z: s.z,
          colorHex: res === 'SHIELD_ABSORBED' ? 0x38bdf8 : 0xff1e56,
          count: 8,
          ringEndRadius: 2.8,
        });
      }
    }

    const activeDrones = this.enemyFleet.pool.active;
    for (let i = activeDrones.length - 1; i >= 0; i -= 1) {
      const d = activeDrones[i]!;
      if (Math.hypot(d.x - this.demoJet.x, d.z - demoZ) <= PLAYER_CORE_HIT_RADIUS + d.hitRadius * 0.85) {
        const cx = d.x;
        const cz = d.z;
        this.enemyFleet.pool.release(d);
        const res = this.demoWeapons.resolveIncomingHit();
        if (res === 'SHIELD_ABSORBED') {
          this.demoJet.triggerShieldImpactFlash();
        }
        this.explosions.spawnBurst({
          x: cx,
          z: cz,
          colorHex: 0xff8800,
          count: 14,
          ringEndRadius: 3.6,
        });
      }
    }

    this.explosions.update(dt);

    if (this.input.consumeLaunchTrigger()) {
      this.startLaunch();
    }
  }

  private stepPlayingSimulation(dt: number): void {
    this.runElapsedSec += dt;

    // 1. Timeline Cues (Wave 1 -> Wave 2 -> 0x00 NULL-POINTER Boss)
    const waveEvents = this.waveDirector.stepRunTimeline({
      elapsedSec: this.runElapsedSec,
      runDurationSec: this.config.runDurationSec,
      fleet: this.enemyFleet,
      canisters: this.canisters,
      boss: this.boss,
    });

    const secCfg = this.getSectorConfig();
    if (waveEvents.enteredAct2) {
      this.stratosphere.setWaveActTarget(2);
      this.audioSink?.setMusicIntensity(2);
      this.hudSink?.triggerBanner('WAVE 2', secCfg.boss.wave2Subtitle, 'jb');
    }
    if (waveEvents.enteredBossAct3) {
      this.stratosphere.setWaveActTarget(3);
      this.audioSink?.setMusicIntensity(3);
      this.audioSink?.playSfx('BOSS_ALERT');
      this.cameraRig.addTrauma(0.38);
      this.hudSink?.triggerBanner(secCfg.boss.warningTitle, 'TARGET PYLONS & CORE', 'boss');
    }

    const act = this.waveDirector.getCurrentAct();
    this.stratosphere.update(dt, act === 3 ? 1.34 : act === 2 ? 1.2 : 1.08);

    // 2. Player Movement & Diegetic Jet Visuals
    const move = this.input.stepPlayerX(this.heroJet.x, dt);
    this.playerVelXNorm = move.velXNorm;
    this.heroJet.setLogicalPosition(move.x, PLAYER_Z);

    // 3. Player Auto-Fire & 6-Power-Up Ordnance
    const firingAllowed = this.bossVictoryCountdownSec < 0;
    const beamActive = this.fireWeaponsForJet(dt, this.heroJet, this.weapons, !firingAllowed ? false : true, true);
    this.audioSink?.setRefactorBeamHum(beamActive);
    this.heroJet.updateVisuals(dt, move.velXNorm, this.weapons.getJetVisualState());

    // 4. Advance Projectiles, Enemies, Boss, and Power-Up Canisters
    const targetX = this.boss.isActive()
      ? this.boss.x
      : this.enemyFleet.findNearestEnemyX(this.heroJet.x);

    this.projectiles.stepProjectiles(dt, targetX);
    this.enemyFleet.step(
      dt,
      this.heroJet.x,
      PLAYER_Z,
      this.projectiles,
      act === 3, // Stragglers retreat cleanly when Boss enters
    );

    const bossStep = this.boss.step(dt, this.heroJet.x, this.projectiles);
    if (bossStep.enteredLaserTelegraph) {
      this.audioSink?.playSfx('BOSS_LASER');
    }
    if (bossStep.enteredCoreWindow) {
      this.hudSink?.triggerBanner('CORE EXPOSED', '2X DAMAGE', 'jb');
      this.requestMomentCapture(3);
    }

    if (!this.hasCapturedRunMoment && this.runElapsedSec >= 3.2 && this.enemyFleet.activeCount >= 2) {
      this.requestMomentCapture(1);
    } else if (
      this.momentPriority < 2 &&
      act === 2 &&
      this.enemyFleet.activeCount >= 4 &&
      this.explosions.activeCount > 0
    ) {
      this.requestMomentCapture(2);
    }

    this.canisters.step(dt, this.heroJet.x, PLAYER_Z, (canister) => {
      const { wasAlreadyActive } = this.weapons.activatePowerUp(canister.type);
      const pts = this.scoreSystem.awardPowerUpPickup(wasAlreadyActive);
      const meta = POWERUP_META[canister.type];
      this.audioSink?.playSfx('POWERUP_PICKUP');
      this.explosions.spawnBurst({
        x: canister.x,
        z: canister.z,
        colorHex: meta.colorHex,
        count: 10,
        ringEndRadius: 3.2,
      });
      this.spawnWorldPopup(
        canister.x,
        canister.z,
        wasAlreadyActive ? `OVERLOAD +${pts}` : `${meta.label.split(' // ')[0]} +${pts}`,
        meta.cssColor,
      );
    });

    // 5. Combat Hit Resolution (Ordnance -> Enemies & Boss, Hazards -> Player)
    this.resolveOrdnanceVsEnemies(true);
    if (this.boss.isActive()) {
      this.resolveOrdnanceVsBoss();
    }
    if (this.bossVictoryCountdownSec < 0) {
      this.resolveHazardsVsPlayer();
    }

    this.explosions.update(dt);

    // 6.Imperative 60fps HUD Push
    this.pushHudFrame();

    // 7. End-of-Run Completion (Boss Slain Victory Window OR Timer Expiration)
    if (this.bossVictoryCountdownSec >= 0) {
      this.bossVictoryCountdownSec -= dt;
      if (this.bossVictoryCountdownSec <= 0) {
        this.finishRun();
      }
    } else if (this.runElapsedSec >= this.config.runDurationSec) {
      this.finishRun();
    }
  }

  private fireWeaponsForJet(
    dt: number,
    jet: SkyPiercerJet,
    weaponSys: WeaponSystem,
    firingEnabled: boolean,
    emitAudio = false,
  ): boolean {
    const out = weaponSys.step(dt, firingEnabled);

    if (out.primaryShotsCount > 0) {
      let overclockedAny = false;
      for (let i = 0; i < out.primaryShotsCount; i += 1) {
        const spec = out.primaryShots[i]!;
        overclockedAny = overclockedAny || spec.overclocked;
        this.projectiles.spawnPlayerBolt({
          x: jet.x + spec.offsetX,
          z: jet.z + spec.offsetZ,
          vx: spec.dirX * spec.speed,
          vz: spec.dirZ * spec.speed,
          damage: spec.damage,
          overclocked: spec.overclocked,
          mode: spec.mode,
        });
      }
      if (emitAudio) {
        this.audioSink?.playSfx(overclockedAny ? 'OVERCLOCK_SHOT' : 'PRIMARY_SHOT');
      }
    }

    if (out.firePayloadPair) {
      this.projectiles.spawnPayloadPair(jet.x, jet.z);
      if (emitAudio) {
        this.audioSink?.playSfx('PAYLOAD_LAUNCH');
      }
    }

    this.projectiles.updateRefactorBeamVisual(out.refactorBeamActive, jet.x, jet.z, dt);

    if (out.fireRefactorTick) {
      if (emitAudio) {
        this.audioSink?.playSfx('REFACTOR_PULSE');
      }
      this.applyRefactorBeamTick(jet.x, jet.z, emitAudio);
    }

    return out.refactorBeamActive;
  }

  private applyRefactorBeamTick(beamX: number, beamOriginZ: number, awardScore: boolean): void {
    // Continuous piercing ray slices through every enemy in the column (gated in Attract so upper paths stay visible)
    const minHitZ = awardScore ? -Infinity : -24.0;
    const enemies = this.enemyFleet.pool.active;
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i]!;
      if (
        e.z >= minHitZ &&
        e.z < beamOriginZ - 1.2 &&
        Math.abs(e.x - beamX) <= REFACTOR_BEAM_HALF_WIDTH + e.hitRadius
      ) {
        this.damageEnemyAndHandleKill(e, REFACTOR_TICK_DAMAGE, awardScore);
      }
    }

    if (awardScore && this.boss.isActive()) {
      const hitRes = this.boss.applyDamageAt(
        beamX,
        this.boss.z + 1.1,
        REFACTOR_BEAM_HALF_WIDTH,
        REFACTOR_TICK_DAMAGE,
      );
      if (hitRes.hit) {
        this.handleBossHitFeedback(hitRes);
      }
    }
  }

  private resolveOrdnanceVsEnemies(awardScore: boolean): void {
    const enemies = this.enemyFleet.pool.active;
    if (enemies.length === 0) return;
    const minHitZ = awardScore ? -Infinity : -24.0;

    // Primary bolts
    const bolts = this.projectiles.playerBolts.active;
    for (let bIdx = bolts.length - 1; bIdx >= 0; bIdx -= 1) {
      const b = bolts[bIdx]!;
      let consumed = false;
      for (let eIdx = enemies.length - 1; eIdx >= 0; eIdx -= 1) {
        const e = enemies[eIdx]!;
        if (e.z < minHitZ) continue;
        const r = b.radius + e.hitRadius;
        const dx = b.x - e.x;
        const dz = b.z - e.z;
        if (dx * dx + dz * dz <= r * r) {
          this.damageEnemyAndHandleKill(e, b.damage, awardScore);
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.projectiles.playerBolts.release(b);
      }
    }

    // Payload AoE Rockets
    const rockets = this.projectiles.playerRockets.active;
    for (let rIdx = rockets.length - 1; rIdx >= 0; rIdx -= 1) {
      const r = rockets[rIdx]!;
      let impact = false;
      for (let eIdx = enemies.length - 1; eIdx >= 0; eIdx -= 1) {
        const e = enemies[eIdx]!;
        if (e.z < minHitZ) continue;
        const hitR = 0.55 + e.hitRadius;
        const dx = r.x - e.x;
        const dz = r.z - e.z;
        if (dx * dx + dz * dz <= hitR * hitR) {
          impact = true;
          break;
        }
      }
      if (impact) {
        this.detonatePayloadRocket(r.x, r.z, r.damage, r.aoeRadius, awardScore);
        this.projectiles.playerRockets.release(r);
      }
    }
  }

  private detonatePayloadRocket(
    blastX: number,
    blastZ: number,
    damage: number,
    aoeRadius: number,
    awardScore: boolean,
  ): void {
    this.explosions.spawnBurst({
      x: blastX,
      z: blastZ,
      colorHex: 0xff8800,
      count: 14,
      speed: 17,
      scale: 1.25,
      ringEndRadius: aoeRadius,
    });
    if (awardScore) {
      this.cameraRig.addTrauma(0.18);
      this.audioSink?.playSfx('PAYLOAD_BLAST');
    }

    const rSq = aoeRadius * aoeRadius;
    const enemies = this.enemyFleet.pool.active;
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i]!;
      const dx = e.x - blastX;
      const dz = e.z - blastZ;
      if (dx * dx + dz * dz <= rSq) {
        this.damageEnemyAndHandleKill(e, damage, awardScore);
      }
    }

    if (awardScore && this.boss.isActive()) {
      const bossHit = this.boss.applyDamageAt(blastX, blastZ, aoeRadius * 0.65, damage);
      if (bossHit.hit) {
        this.handleBossHitFeedback(bossHit);
      }
    }
  }

  private damageEnemyAndHandleKill(
    enemy: import('../entities/EnemyFleet').EnemyUnit,
    damage: number,
    awardScore: boolean,
  ): void {
    const ex = enemy.x;
    const ez = enemy.z;
    const arch = enemy.archetype;
    const drop = enemy.dropPowerUp;

    const { killed, squadronWiped } = this.enemyFleet.damageEnemy(enemy, damage);
    if (!killed) {
      this.explosions.spawnBurst({
        x: ex,
        z: ez + 0.4,
        colorHex: 0xffffff,
        count: 4,
        speed: 10,
        scale: 0.5,
        ringEndRadius: 0.95,
      });
      return;
    }

    const ep = this.getSectorConfig().enemies;
    const burstColor =
      arch === 'COMPILER_CARRIER'
        ? ep.killBurstCarrierHex
        : arch === 'GLITCH_INTERCEPTOR'
          ? ep.killBurstInterceptorHex
          : ep.killBurstDroneHex;

    this.explosions.spawnBurst({
      x: ex,
      z: ez,
      colorHex: burstColor,
      count: arch === 'COMPILER_CARRIER' ? 16 : 9,
      scale: arch === 'COMPILER_CARRIER' ? 1.35 : 0.95,
      ringEndRadius: arch === 'COMPILER_CARRIER' ? 3.8 : 2.2,
    });

    if (drop) {
      this.canisters.spawn(drop, ex, ez);
    }

    if (!awardScore) {
      return;
    }

    this.audioSink?.playSfx('ENEMY_DESTROY');
    const pts = this.scoreSystem.awardEnemyKill(arch);
    this.spawnWorldPopup(ex, ez, `+${pts}`, arch === 'COMPILER_CARRIER' ? '#C4B5FD' : '#FF318C');

    if (squadronWiped) {
      const wipePts = this.scoreSystem.awardSquadronWipe();
      this.audioSink?.playSfx('SQUADRON_WIPE');
      this.cameraRig.addTrauma(0.14);
      this.spawnWorldPopup(ex, ez - 1.5, `SQUADRON WIPED +${wipePts}`, '#00AEEF');
      this.requestMomentCapture(2, { x: ex, z: ez });
    }
  }

  private resolveOrdnanceVsBoss(): void {
    const bolts = this.projectiles.playerBolts.active;
    for (let i = bolts.length - 1; i >= 0; i -= 1) {
      const b = bolts[i]!;
      const res = this.boss.applyDamageAt(b.x, b.z, b.radius, b.damage);
      if (res.hit) {
        this.projectiles.playerBolts.release(b);
        this.handleBossHitFeedback(res);
        if (!this.boss.isActive()) return;
      }
    }

    const rockets = this.projectiles.playerRockets.active;
    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const r = rockets[i]!;
      const res = this.boss.applyDamageAt(r.x, r.z, 0.85, r.damage);
      if (res.hit) {
        this.projectiles.playerRockets.release(r);
        this.explosions.spawnBurst({
          x: res.worldX,
          z: res.worldZ,
          colorHex: 0xff8800,
          count: 14,
          ringEndRadius: r.aoeRadius,
        });
        this.audioSink?.playSfx('PAYLOAD_BLAST');
        this.handleBossHitFeedback(res);
        if (!this.boss.isActive()) return;
      }
    }
  }

  private handleBossHitFeedback(res: import('../entities/NullPointerBoss').BossDamageResult): void {
    const hitPts = this.scoreSystem.awardBossHit(res.coreExposedHit);
    this.explosions.spawnBurst({
      x: res.worldX,
      z: res.worldZ,
      colorHex: res.coreExposedHit ? 0xe879f9 : 0x38bdf8,
      count: 4,
      speed: 11,
      scale: 0.55,
      ringEndRadius: res.coreExposedHit ? 1.4 : 0.95,
    });
    if (res.coreExposedHit && Math.random() < 0.35) {
      this.spawnWorldPopup(res.worldX, res.worldZ, `CORE CRIT +${hitPts}`, '#C4B5FD');
    }

    if (res.pylonDestroyed) {
      const pylonBonus = this.scoreSystem.awardBossPylonDestroyed();
      this.triggerHitStop(0.045);
      this.cameraRig.addTrauma(0.62);
      this.audioSink?.playSfx('BOSS_PYLON_SHATTER');
      this.explosions.spawnBurst({
        x: res.worldX,
        z: res.worldZ,
        colorHex: 0xff8800,
        count: 26,
        speed: 20,
        scale: 1.5,
        ringEndRadius: 5.8,
      });
      this.spawnWorldPopup(res.worldX, res.worldZ, `PYLON SHATTERED +${pylonBonus}`, '#FF8800');
      this.hudSink?.triggerBanner('TURRET PYLON DESTROYED!', `+${pylonBonus.toLocaleString('en-US')} PTS`, 'c9');
      this.requestMomentCapture(3, { x: res.worldX, z: res.worldZ });
    }

    if (res.bossDefeatedNow) {
      this.requestMomentCapture(4, { x: this.boss.x, z: this.boss.z });
      const remainingSec = this.getTimeRemainingSec();
      const climaxBonus = this.scoreSystem.awardBossDefeated(remainingSec);
      this.bossVictoryCountdownSec = BOSS_VICTORY_CELEBRATION_SEC;
      this.projectiles.enemyShots.releaseAll();
      this.triggerHitStop(0.075);
      this.cameraRig.addTrauma(0.95);
      this.audioSink?.playSfx('BOSS_DEFEATED');

      this.explosions.spawnBurst({
        x: this.boss.x,
        z: this.boss.z,
        colorHex: 0xff318c,
        count: 42,
        speed: 24,
        scale: 1.8,
        ringEndRadius: 11.0,
      });
      this.explosions.spawnBurst({
        x: this.boss.x,
        z: this.boss.z + 1,
        colorHex: 0x00aeef,
        count: 28,
        speed: 18,
        scale: 1.5,
        ringEndRadius: 8.5,
      });
      this.hudSink?.triggerBanner(
        'BOSS DEFEATED!',
        `BONUS +${climaxBonus.toLocaleString('en-US')}`,
        'c9',
      );
    }
  }

  private resolveHazardsVsPlayer(): void {
    const px = this.heroJet.x;
    const pz = PLAYER_Z;

    // 1. Enemy & Boss Projectiles
    const shots = this.projectiles.enemyShots.active;
    for (let i = shots.length - 1; i >= 0; i -= 1) {
      const s = shots[i]!;
      const r = PLAYER_CORE_HIT_RADIUS + s.radius;
      const dx = s.x - px;
      const dz = s.z - pz;
      if (dx * dx + dz * dz <= r * r) {
        this.projectiles.enemyShots.release(s);
        if (this.heroJet.invulnerableTimer <= 0) {
          this.applyPlayerHit(px, pz);
          return;
        }
      }
    }

    if (this.heroJet.invulnerableTimer > 0) {
      return;
    }

    // 2. Sweeping Boss Coral Laser Curtains
    if (this.boss.checkPlayerHitByLaserCurtain(px, PLAYER_CORE_HIT_RADIUS)) {
      this.applyPlayerHit(px, pz, 'LASER');
      return;
    }

    // 3. Direct Jet-to-Jet Enemy Hull Clashes
    const enemies = this.enemyFleet.pool.active;
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i]!;
      const r = PLAYER_CORE_HIT_RADIUS + e.hitRadius * 0.85;
      const dx = e.x - px;
      const dz = e.z - pz;
      if (dx * dx + dz * dz <= r * r) {
        const clashX = e.x;
        const clashZ = e.z;
        this.enemyFleet.pool.release(e);
        this.audioSink?.playSfx('ENEMY_DESTROY');
        this.explosions.spawnBurst({
          x: clashX,
          z: clashZ,
          colorHex: 0xff8800,
          count: 18,
          speed: 19,
          scale: 1.35,
          ringEndRadius: 4.8,
        });
        this.applyPlayerHit(px, pz, 'CLASH');
        return;
      }
    }
  }

  public applyPlayerHit(
    hitX = this.heroJet.x,
    hitZ = PLAYER_Z,
    source: 'PROJECTILE' | 'CLASH' | 'LASER' = 'PROJECTILE',
  ): 'SHIELD_ABSORBED' | 'HULL_DAMAGED' {
    const outcome = this.weapons.resolveIncomingHit();

    if (outcome === 'SHIELD_ABSORBED') {
      // Shield absorbs hit/clash, triggers expanding cyan shockwave clearing nearby bullets, & preserves combo!
      this.heroJet.invulnerableTimer = 0.55;
      this.heroJet.triggerShieldImpactFlash();
      this.triggerHitStop(0.035);
      this.cameraRig.addTrauma(0.32);
      this.audioSink?.playSfx('SHIELD_DEFLECT');
      this.hudSink?.triggerHitFlash?.('shield');
      this.explosions.spawnBurst({
        x: hitX,
        z: hitZ,
        colorHex: 0x38bdf8,
        count: 16,
        speed: 19,
        ringEndRadius: 6.8,
      });

      const shots = this.projectiles.enemyShots.active;
      for (let i = shots.length - 1; i >= 0; i -= 1) {
        const s = shots[i]!;
        if (Math.hypot(s.x - hitX, s.z - hitZ) <= 6.2) {
          this.projectiles.enemyShots.release(s);
        }
      }
      const shieldMsg =
        source === 'CLASH' ? 'CLASH BLOCKED! SHIELD -1' : 'SHIELD BLOCKED! COMBO SAVED';
      this.spawnWorldPopup(hitX, hitZ - 1.3, shieldMsg, '#7DD3FC');
      return 'SHIELD_ABSORBED';
    }

    // Unshielded hit/clash: resets Combo to x1.0, grants 1.2s i-frames, crisp hit-stop & crimson flash
    this.scoreSystem.resetComboOnUnshieldedHit();
    this.heroJet.invulnerableTimer = PLAYER_IFRAME_DURATION;
    this.triggerHitStop(0.055);
    this.cameraRig.addTrauma(0.6);
    this.audioSink?.playSfx('PLAYER_HIT');
    this.hudSink?.triggerHitFlash?.('damage');
    this.explosions.spawnBurst({
      x: hitX,
      z: hitZ,
      colorHex: 0xff1e56,
      count: 20,
      speed: 17,
      scale: 1.2,
      ringEndRadius: 4.8,
    });
    const hitMsg =
      source === 'CLASH'
        ? 'JET CLASH! COMBO RESET'
        : source === 'LASER'
          ? 'LASER HIT! COMBO RESET'
          : 'DIRECT HIT! COMBO RESET';
    this.spawnWorldPopup(hitX, hitZ - 1.3, hitMsg, '#FF318C');
    return 'HULL_DAMAGED';
  }

  private spawnWorldPopup(worldX: number, worldZ: number, label: string, accent: string): void {
    if (!this.hudSink) return;
    this.cameraRig.projectWorldToNdc(worldX, 0.5, worldZ, this.scratchNdc);
    this.hudSink.spawnScorePopup(this.scratchNdc.x, this.scratchNdc.y, label, accent);
  }

  private pushHudFrame(): void {
    if (!this.hudSink) return;
    this.hudSnapshot.score = this.scoreSystem.score;
    this.hudSnapshot.timeRemainingSec = this.getTimeRemainingSec();
    this.hudSnapshot.combo = this.scoreSystem.combo;
    this.hudSnapshot.comboProgress01 = this.scoreSystem.getComboProgress01();
    this.hudSnapshot.shieldCharges = this.weapons.getShieldCharges();
    this.hudSnapshot.activeTimers = this.weapons.getActiveHudTimers();
    const bossCfg = this.getSectorConfig().boss;
    this.hudSnapshot.bossActive = this.boss.isActive();
    this.hudSnapshot.bossHp01 = this.boss.getHp01();
    this.hudSnapshot.bossCoreExposed = this.boss.isCoreExposed();
    this.hudSnapshot.bossName = bossCfg.hudName;
    this.hudSnapshot.bossAccentHex = bossCfg.edgeHex;
    this.hudSink.updateFrame(this.hudSnapshot);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.input.detach();
    this.audioSink?.setRefactorBeamHum(false);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.stratosphere.dispose();
    this.projectiles.dispose();
    this.canisters.dispose();
    this.enemyFleet.dispose();
    this.boss.dispose();
    this.explosions.dispose();
    this.heroJet.dispose();
    this.demoJet.dispose();
    this.titleSlashRig.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
