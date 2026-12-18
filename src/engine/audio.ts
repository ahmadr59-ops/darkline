import type { GrazeTier } from '../core/types';

/**
 * Zero-asset procedural Web Audio synthesizer for crisp arcade feedback + soft ambient drone.
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private musicEnabled = true;
  private backgroundSuspended = false;
  private lastDrawTickMs = 0;

  private ambientOsc1: OscillatorNode | null = null;
  private ambientOsc2: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncAudioPowerState();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncAmbientMusic();
  }

  public setSuspendedForBackground(suspended: boolean): void {
    this.backgroundSuspended = suspended;
    this.syncAudioPowerState();
  }

  public unlock(): void {
    if (!this.enabled && !this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended' && !this.backgroundSuspended) {
      void ctx.resume();
    }
    this.syncAmbientMusic();
  }

  public playBlackoutOff(): void {
    this.sweepTone(260, 75, 0.11, 'triangle', 0.14);
  }

  public playLightsOn(): void {
    this.sweepTone(140, 440, 0.09, 'sine', 0.1);
  }

  public playPeekFlash(): void {
    this.sweepTone(520, 880, 0.08, 'sine', 0.11);
    this.sweepTone(780, 390, 0.18, 'triangle', 0.07, 0.05);
  }

  public playDrawTick(): void {
    const now = performance.now();
    if (now - this.lastDrawTickMs < 48) return;
    this.lastDrawTickMs = now;
    this.sweepTone(320, 360, 0.02, 'sine', 0.02);
  }

  public playDiamond(comboIndex: number): void {
    const pitch = 660 * Math.pow(1.122, Math.min(comboIndex, 6));
    this.sweepTone(pitch, pitch * 1.5, 0.12, 'sine', 0.14);
  }

  public playGraze(tier: GrazeTier, comboCount: number): void {
    const base = tier === 'PHANTOM' ? 880 : tier === 'RAZOR' ? 660 : 520;
    const pitch = base * Math.pow(1.08, Math.min(comboCount, 6));
    this.sweepTone(pitch, pitch * 1.25, 0.09, 'sawtooth', tier === 'PHANTOM' ? 0.12 : 0.08);
  }

  public playFailZap(): void {
    this.sweepTone(190, 55, 0.24, 'sawtooth', 0.18);
    this.sweepTone(120, 42, 0.28, 'square', 0.1, 0.04);
  }

  public playRoomClear(): void {
    this.sweepTone(523.25, 523.25, 0.09, 'triangle', 0.12, 0);
    this.sweepTone(659.25, 659.25, 0.1, 'triangle', 0.12, 0.07);
    this.sweepTone(783.99, 1046.5, 0.18, 'sine', 0.15, 0.14);
  }

  public playUiClick(): void {
    this.sweepTone(420, 540, 0.035, 'sine', 0.06);
  }

  public playSwitchUnlock(): void {
    this.sweepTone(440, 880, 0.12, 'triangle', 0.12);
  }

  public playPortalWarp(): void {
    this.sweepTone(980, 320, 0.14, 'sine', 0.11);
    this.sweepTone(360, 1120, 0.14, 'triangle', 0.08, 0.04);
  }

  public dispose(): void {
    this.stopAmbientNodes();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private syncAudioPowerState(): void {
    if (!this.ctx) return;
    const shouldRun = !this.backgroundSuspended && (this.enabled || this.musicEnabled);
    if (!shouldRun && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (shouldRun && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncAmbientMusic();
  }

  private syncAmbientMusic(): void {
    if (!this.ctx || !this.musicEnabled || this.backgroundSuspended) {
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }

    if (!this.ambientOsc1 || !this.ambientGain) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 55; // A1 sub-drone

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 82.41; // E2 stealth fifth

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc1.start();
      osc2.start();
      this.ambientOsc1 = osc1;
      this.ambientOsc2 = osc2;
      this.ambientGain = gain;
    }

    this.ambientGain.gain.setTargetAtTime(0.025, this.ctx.currentTime, 0.25);
  }

  private stopAmbientNodes(): void {
    try {
      this.ambientOsc1?.stop();
      this.ambientOsc2?.stop();
    } catch {
      // Ignore already stopped oscillators
    }
    this.ambientOsc1 = null;
    this.ambientOsc2 = null;
    this.ambientGain = null;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    return this.ctx;
  }

  private sweepTone(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    if (!this.enabled || this.backgroundSuspended) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const startTime = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startTime + durationSec,
    );

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }
}
