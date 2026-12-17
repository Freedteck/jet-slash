import type {
  EngineAudioSink,
  EngineSfxEvent,
  MusicIntensityTier,
} from '../engine/core/JetslashEngine';
import type { OperatorConfig } from '../state/ArcadeStore';

const MIN_SFX_INTERVAL_MS: Partial<Record<EngineSfxEvent, number>> = {
  PRIMARY_SHOT: 68,
  OVERCLOCK_SHOT: 48,
  REFACTOR_PULSE: 95,
  ENEMY_DESTROY: 45,
};

// D-minor / C9 stratosphere synth scale frequencies (Hz)
const BASS_PATTERN_HZ = [73.42, 73.42, 87.31, 98.0, 110.0, 98.0, 87.31, 65.41];
const ARP_PATTERN_HZ = [293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0];
const BOSS_ARP_HZ = [293.66, 311.13, 440.0, 466.16, 587.33, 466.16, 440.0, 311.13];

/**
 * 100% Offline Procedural Web Audio Synthesizer & SFX Engine:
 * - Zero external MP3/WAV fetches.
 * - Pre-bakes crisp filtered white-noise burst buffer for explosions & sonic booms.
 * - Runs an adaptive 3-phase stratosphere synth pulse synced with `/staff` Mute & Master Volume.
 */
export class WebAudioEngine implements EngineAudioSink {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous Refactor Laser Hum nodes
  private beamOscA: OscillatorNode | null = null;
  private beamOscB: OscillatorNode | null = null;
  private beamGain: GainNode | null = null;

  private muted = false;
  private masterVolume = 0.8;
  private musicTier: MusicIntensityTier = 0;

  private pulseTimerId: number | null = null;
  private stepCounter = 0;
  private readonly lastSfxMs = new Map<EngineSfxEvent, number>();
  private disposed = false;

  public applyConfig(config: OperatorConfig): void {
    this.muted = config.muted;
    this.masterVolume = config.masterVolume;
    this.syncMasterGain();
  }

  public unlock(): void {
    if (this.disposed || typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.masterVolume * 0.55;
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.1);
        this.initRefactorHumNodes(this.ctx, this.masterGain);
        this.startMusicPulseScheduler();
      } catch {
        this.ctx = null;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncMasterGain();
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 987654321;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      const decay = Math.pow(1 - i / length, 1.4);
      data[i] = white * decay;
    }
    return buffer;
  }

  private initRefactorHumNodes(ctx: AudioContext, dest: AudioNode): void {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(dest);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 146.83;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 295.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 680;
    filter.Q.value = 2.5;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);

    oscA.start();
    oscB.start();

    this.beamOscA = oscA;
    this.beamOscB = oscB;
    this.beamGain = gain;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : Math.max(0, Math.min(1, this.masterVolume)) * 0.55;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  public setMusicIntensity(tier: MusicIntensityTier): void {
    this.musicTier = tier;
  }

  public setRefactorBeamHum(active: boolean): void {
    if (!this.ctx || !this.beamGain) return;
    const target = active && !this.muted ? 0.16 : 0;
    this.beamGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.025);
  }

  public playSfx(event: EngineSfxEvent): void {
    if (this.disposed || this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return;
    }

    const nowMs = performance.now();
    const minGap = MIN_SFX_INTERVAL_MS[event];
    if (minGap !== undefined) {
      const prev = this.lastSfxMs.get(event) ?? -1000;
      if (nowMs - prev < minGap) return;
      this.lastSfxMs.set(event, nowMs);
    }

    const t = this.ctx.currentTime;

    switch (event) {
      case 'TITLE_SLASH':
        this.triggerNoiseSweep(t, 0.55, 2200, 260, 0.34);
        this.triggerTone(t + 0.04, 'sawtooth', 520, 1480, 0.32, 0.2);
        break;
      case 'LAUNCH_SWOOP':
        this.triggerNoiseSweep(t, 0.65, 320, 1800, 0.3);
        this.triggerTone(t, 'sawtooth', 110, 440, 0.58, 0.24);
        break;
      case 'PRIMARY_SHOT':
        this.triggerTone(t, 'triangle', 920, 260, 0.075, 0.13);
        break;
      case 'OVERCLOCK_SHOT':
        this.triggerTone(t, 'sawtooth', 1320, 360, 0.062, 0.12);
        break;
      case 'PAYLOAD_LAUNCH':
        this.triggerNoiseSweep(t, 0.18, 1600, 480, 0.16);
        this.triggerTone(t, 'square', 240, 120, 0.14, 0.12);
        break;
      case 'PAYLOAD_BLAST':
        this.triggerNoiseSweep(t, 0.36, 520, 75, 0.38);
        this.triggerTone(t, 'sine', 135, 36, 0.32, 0.34);
        break;
      case 'REFACTOR_PULSE':
        this.triggerTone(t, 'sine', 880, 1174, 0.05, 0.06);
        break;
      case 'POWERUP_PICKUP':
        this.triggerTone(t, 'triangle', 523.25, 523.25, 0.09, 0.2);
        this.triggerTone(t + 0.07, 'triangle', 659.25, 659.25, 0.09, 0.2);
        this.triggerTone(t + 0.14, 'triangle', 1046.5, 1046.5, 0.18, 0.24);
        break;
      case 'SHIELD_DEFLECT':
        this.triggerTone(t, 'sine', 1240, 620, 0.22, 0.28);
        this.triggerTone(t + 0.03, 'triangle', 1760, 880, 0.2, 0.2);
        break;
      case 'PLAYER_HIT':
        this.triggerNoiseSweep(t, 0.32, 950, 110, 0.38);
        this.triggerTone(t, 'sawtooth', 190, 58, 0.28, 0.3);
        break;
      case 'ENEMY_DESTROY':
        this.triggerNoiseSweep(t, 0.19, 1100, 180, 0.2);
        this.triggerTone(t, 'square', 210, 72, 0.15, 0.16);
        break;
      case 'SQUADRON_WIPE':
        this.triggerTone(t, 'sawtooth', 440, 440, 0.11, 0.2);
        this.triggerTone(t + 0.08, 'sawtooth', 587.33, 587.33, 0.12, 0.22);
        this.triggerTone(t + 0.16, 'sawtooth', 880, 880, 0.24, 0.25);
        break;
      case 'BOSS_ALERT':
        this.triggerTone(t, 'sawtooth', 146.83, 138.59, 0.42, 0.32);
        this.triggerTone(t + 0.48, 'sawtooth', 146.83, 110.0, 0.52, 0.34);
        break;
      case 'BOSS_LASER':
        this.triggerTone(t, 'sawtooth', 240, 980, 0.45, 0.2);
        break;
      case 'BOSS_PYLON_SHATTER':
        this.triggerNoiseSweep(t, 0.55, 840, 60, 0.48);
        this.triggerTone(t, 'sawtooth', 165, 42, 0.48, 0.36);
        break;
      case 'BOSS_DEFEATED':
        this.triggerNoiseSweep(t, 0.95, 1200, 48, 0.55);
        this.triggerTone(t + 0.12, 'triangle', 440, 440, 0.18, 0.26);
        this.triggerTone(t + 0.28, 'triangle', 587.33, 587.33, 0.18, 0.26);
        this.triggerTone(t + 0.44, 'triangle', 880, 880, 0.45, 0.3);
        break;
      case 'RUN_COMPLETE':
        this.triggerTone(t, 'triangle', 587.33, 587.33, 0.14, 0.22);
        this.triggerTone(t + 0.12, 'triangle', 880, 880, 0.32, 0.24);
        break;
    }
  }

  private triggerTone(
    startTime: number,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    durationSec: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startHz, startTime);
    if (startHz !== endHz) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), startTime + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  private triggerNoiseSweep(
    startTime: number,
    durationSec: number,
    startCutoffHz: number,
    endCutoffHz: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(startCutoffHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endCutoffHz), startTime + durationSec);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
  }

  private startMusicPulseScheduler(): void {
    if (this.pulseTimerId !== null || typeof window === 'undefined') return;
    // 135 BPM sixteenth-note arcade pulse (~111ms per step)
    const stepMs = 112;
    this.pulseTimerId = window.setInterval(() => {
      if (this.disposed || this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
        return;
      }
      const step = this.stepCounter++;
      const t = this.ctx.currentTime + 0.015;

      if (this.musicTier === 0) {
        // Subtle ambient stratosphere shimmer in Attract / Score Card
        if (step % 8 === 0) {
          this.triggerTone(t, 'sine', 146.83, 146.83, 0.35, 0.045);
        }
        return;
      }

      // Driving bassline across Wave 1, Wave 2, and Boss
      const bassHz = BASS_PATTERN_HZ[step % BASS_PATTERN_HZ.length]!;
      const bassWaveform: OscillatorType = this.musicTier === 3 ? 'sawtooth' : 'triangle';
      if (step % 2 === 0 || this.musicTier >= 2) {
        this.triggerTone(t, bassWaveform, bassHz, bassHz * 0.99, 0.095, this.musicTier === 3 ? 0.11 : 0.085);
      }

      // Crisp four-on-the-floor sub kick on beats
      if (step % 4 === 0) {
        this.triggerTone(t, 'sine', 120, 38, 0.09, 0.13);
      }

      // Wave 2 & Boss Arpeggio Lead
      if (this.musicTier >= 2) {
        const arpPool = this.musicTier === 3 ? BOSS_ARP_HZ : ARP_PATTERN_HZ;
        const arpHz = arpPool[step % arpPool.length]!;
        this.triggerTone(t, 'square', arpHz, arpHz, 0.065, this.musicTier === 3 ? 0.055 : 0.04);
      }
    }, stepMs);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.pulseTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.pulseTimerId);
      this.pulseTimerId = null;
    }
    try {
      this.beamOscA?.stop();
      this.beamOscB?.stop();
      this.ctx?.close().catch(() => {});
    } catch {
      // Ignore audio teardown errors
    }
    this.ctx = null;
    this.masterGain = null;
  }
}
