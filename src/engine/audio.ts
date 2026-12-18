import { clamp } from '../core/math/vec2';
import type { GrazeTier } from '../core/types';

const PENTATONIC_HZ: readonly number[] = [
  587.33, // D5
  698.46, // F5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1396.91, // F6
  1567.98, // G6
  1760.0, // A6
];

interface AudioMasteringBus {
  readonly eqLow: BiquadFilterNode;
  readonly eqHigh: BiquadFilterNode;
  readonly compressor: DynamicsCompressorNode;
  readonly masterGain: GainNode;
  readonly sfxDryBus: GainNode;
  readonly reverbSend: GainNode;
  readonly convolver: ConvolverNode;
  readonly reverbReturn: GainNode;
  readonly sharedNoiseBuffer: AudioBuffer;
}

/**
 * Studio-grade procedural Web Audio engine:
 * - Mastering chain: Low/High Shelf EQ -> DynamicsCompressor -> Master Gain
 * - Synthesized stereo ConvolverNode reverb bus (single pre-baked impulse response)
 * - Pre-baked shared LCG noise buffer (zero per-event buffer allocations)
 * - Multi-layered transient + tonal body + filtered noise synthesis with micro-pitch variation
 * - Pentatonic harmonic combo scaling + dynamic adaptive ambient soundscape
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private bus: AudioMasteringBus | null = null;
  private enabled = true;
  private musicEnabled = true;
  private backgroundSuspended = false;
  private lastDrawTickMs = 0;
  private jitterStep = 0;

  private ambientOsc1: OscillatorNode | null = null;
  private ambientOsc2: OscillatorNode | null = null;
  private ambientOsc3: OscillatorNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private lastTension = -1;
  private lastBlackoutFlag = false;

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
    const graph = this.ensureGraph();
    if (!graph) return;
    if (graph.ctx.state === 'suspended' && !this.backgroundSuspended) {
      void graph.ctx.resume();
    }
    this.syncAmbientMusic();
  }

  public setAmbientTension(tension01: number, isBlackout: boolean): void {
    const clamped = clamp(tension01, 0, 1);
    if (
      Math.abs(clamped - this.lastTension) < 0.03 &&
      isBlackout === this.lastBlackoutFlag
    ) {
      return;
    }
    this.lastTension = clamped;
    this.lastBlackoutFlag = isBlackout;

    if (!this.ctx || !this.ambientFilter || !this.ambientGain) return;
    if (!this.musicEnabled || this.backgroundSuspended) return;

    const now = this.ctx.currentTime;
    const targetCutoff = isBlackout ? 185 : 260 + clamped * 290;
    const targetGain = isBlackout ? 0.022 : 0.028 + clamped * 0.016;
    this.ambientFilter.frequency.setTargetAtTime(targetCutoff, now, 0.18);
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.2);
  }

  public playUiClick(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const f = this.jitter(880, 0.025);
    this.triggerNoiseLayer(g, now, 0.016, 2600, 1800, 'bandpass', 2.2, 0.05, 0.08);
    this.triggerToneLayer(g, now, f, f * 0.74, 0.038, 'triangle', 0.065, 0.14);
  }

  public playBlackoutOff(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const f = this.jitter(120, 0.02);
    // Mechanical relay click + deep vault power-down drop + downward filtered air whoosh
    this.triggerNoiseLayer(g, now, 0.02, 2400, 1400, 'bandpass', 2.0, 0.06, 0.1);
    this.triggerToneLayer(g, now, f, 42, 0.16, 'triangle', 0.16, 0.18);
    this.triggerToneLayer(g, now, f * 2, 72, 0.12, 'sine', 0.09, 0.22);
    this.triggerNoiseLayer(g, now, 0.14, 1800, 180, 'lowpass', 0.9, 0.075, 0.28);
  }

  public playLightsOn(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const d4 = this.jitter(293.66, 0.018);
    const a4 = d4 * 1.498;
    // Upward air bloom + crystalline fifth chime
    this.triggerNoiseLayer(g, now, 0.095, 320, 2400, 'bandpass', 1.4, 0.055, 0.22);
    this.triggerToneLayer(g, now, d4, d4 * 1.01, 0.14, 'sine', 0.09, 0.35);
    this.triggerToneLayer(g, now + 0.02, a4, a4 * 1.005, 0.16, 'triangle', 0.075, 0.42);
  }

  public playPeekFlash(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const a5 = this.jitter(880, 0.02);
    const e6 = a5 * 1.498;
    // Optical shutter transient + airy shimmer + stereo reverb chord
    this.triggerNoiseLayer(g, now, 0.024, 3400, 1600, 'highpass', 1.2, 0.07, 0.2);
    this.triggerToneLayer(g, now, a5 * 0.75, a5, 0.1, 'sine', 0.1, 0.4);
    this.triggerToneLayer(g, now + 0.025, e6, e6 * 0.98, 0.19, 'triangle', 0.075, 0.55);
  }

  public playDrawTick(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDrawTickMs < 48) return;
    this.lastDrawTickMs = nowMs;

    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const f = this.jitter(440, 0.03);
    // Soft obsidian-glass micro-brush + whisper harmonic droplet
    this.triggerNoiseLayer(g, now, 0.018, 1900, 1400, 'bandpass', 2.4, 0.018, 0.12);
    this.triggerToneLayer(g, now, f, f * 1.06, 0.026, 'sine', 0.02, 0.18);
  }

  public playDiamond(comboIndex: number): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const note = PENTATONIC_HZ[clamp(comboIndex, 0, PENTATONIC_HZ.length - 1)]!;
    const freq = this.jitter(note, 0.015);
    // Glass click transient + warm bell fundamental + octave shimmer
    this.triggerNoiseLayer(g, now, 0.015, 3200, 2200, 'bandpass', 2.5, 0.045, 0.2);
    this.triggerToneLayer(g, now, freq, freq * 1.004, 0.16, 'sine', 0.13, 0.36);
    this.triggerToneLayer(g, now + 0.01, freq * 2, freq * 2, 0.14, 'triangle', 0.055, 0.48);
  }

  public playGraze(tier: GrazeTier, comboCount: number): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const baseOffset = tier === 'PHANTOM' ? 3 : tier === 'RAZOR' ? 1 : 0;
    const idx = clamp(baseOffset + comboCount, 0, PENTATONIC_HZ.length - 1);
    const root = this.jitter(PENTATONIC_HZ[idx]!, 0.016);

    // Filtered aerodynamic air-slice whoosh
    this.triggerNoiseLayer(
      g,
      now,
      tier === 'PHANTOM' ? 0.12 : 0.085,
      tier === 'PHANTOM' ? 1600 : 1100,
      tier === 'PHANTOM' ? 4200 : 2600,
      'bandpass',
      1.8,
      tier === 'PHANTOM' ? 0.085 : 0.055,
      0.32,
    );

    // Smooth lowpass-shaped tonal core + harmonic intervals by tier
    this.triggerToneLayer(g, now, root, root * 1.02, 0.11, 'triangle', 0.095, 0.35);
    if (tier === 'RAZOR' || tier === 'PHANTOM') {
      this.triggerToneLayer(g, now + 0.015, root * 1.498, root * 1.5, 0.13, 'sine', 0.075, 0.45);
    }
    if (tier === 'PHANTOM') {
      this.triggerToneLayer(g, now + 0.03, root * 2, root * 2.01, 0.18, 'sine', 0.07, 0.62);
    }
  }

  public playSwitchUnlock(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const a4 = this.jitter(440, 0.015);
    // Mechanical bolt latch + ascending emerald interval
    this.triggerNoiseLayer(g, now, 0.025, 2200, 900, 'bandpass', 2.0, 0.065, 0.15);
    this.triggerToneLayer(g, now, a4, a4, 0.09, 'triangle', 0.09, 0.28);
    this.triggerToneLayer(g, now + 0.045, a4 * 1.5, a4 * 1.5, 0.16, 'sine', 0.11, 0.45);
  }

  public playPortalWarp(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const f1 = this.jitter(698.46, 0.02);
    const f2 = f1 * 0.75;
    // Resonant dual-direction quantum swoosh + opposing glass glides
    this.triggerNoiseLayer(g, now, 0.15, 700, 2900, 'bandpass', 2.2, 0.075, 0.45);
    this.triggerToneLayer(g, now, f1, f2 * 0.7, 0.15, 'sine', 0.1, 0.5);
    this.triggerToneLayer(g, now + 0.035, f2, f1 * 1.5, 0.16, 'triangle', 0.075, 0.58);
  }

  public playFailZap(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const f = this.jitter(146.83, 0.025);
    // Deep sub impact + filtered shatter crackle + warm lowpassed dissonant thud
    this.triggerToneLayer(g, now, f, 36, 0.24, 'sine', 0.2, 0.22);
    this.triggerNoiseLayer(g, now, 0.16, 2800, 420, 'bandpass', 1.5, 0.12, 0.32);
    this.triggerFilteredChordLayer(g, now, f * 1.26, f * 1.33, 0.22, 1350, 220, 0.085, 0.3);
  }

  public playRoomClear(): void {
    const g = this.readySfx();
    if (!g) return;
    const now = g.ctx.currentTime;
    const root = this.jitter(146.83, 0.01); // D3 anchor
    const notes = [587.33, 698.46, 880.0, 1174.66]; // D5 - F5 - A5 - D6
    this.triggerToneLayer(g, now, root, root, 0.38, 'sine', 0.12, 0.35);
    this.triggerNoiseLayer(g, now, 0.08, 1200, 3600, 'highpass', 0.9, 0.04, 0.4);
    notes.forEach((hz, idx) => {
      const start = now + idx * 0.062;
      const pitch = hz * (root / 146.83);
      this.triggerToneLayer(g, start, pitch, pitch * 1.003, 0.22, 'triangle', 0.095, 0.5);
      this.triggerToneLayer(g, start, pitch * 2, pitch * 2, 0.18, 'sine', 0.035, 0.58);
    });
  }

  public dispose(): void {
    this.stopAmbientNodes();
    this.bus = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private readySfx(): { readonly ctx: AudioContext; readonly bus: AudioMasteringBus } | null {
    if (!this.enabled || this.backgroundSuspended) return null;
    const graph = this.ensureGraph();
    if (!graph) return null;
    if (graph.ctx.state === 'suspended') {
      void graph.ctx.resume();
    }
    return graph;
  }

  private jitter(baseFreq: number, pct: number): number {
    this.jitterStep = (this.jitterStep + 1) % 7;
    const offsets = [-1, 0.45, -0.35, 0.95, -0.7, 0.2, 0.6];
    const ratio = 1 + offsets[this.jitterStep]! * pct;
    return baseFreq * ratio;
  }

  private triggerToneLayer(
    g: { readonly ctx: AudioContext; readonly bus: AudioMasteringBus },
    startTime: number,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    reverbAmt: number,
  ): void {
    const { ctx, bus } = g;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const wet = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(24, endFreq),
      startTime + durationSec,
    );

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    wet.gain.value = reverbAmt;

    osc.connect(env);
    env.connect(bus.sfxDryBus);
    env.connect(wet);
    wet.connect(bus.reverbSend);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  private triggerFilteredChordLayer(
    g: { readonly ctx: AudioContext; readonly bus: AudioMasteringBus },
    startTime: number,
    freqA: number,
    freqB: number,
    durationSec: number,
    cutoffStart: number,
    cutoffEnd: number,
    gainPeak: number,
    reverbAmt: number,
  ): void {
    const { ctx, bus } = g;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    const wet = ctx.createGain();

    oscA.type = 'sawtooth';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(freqA, startTime);
    oscB.frequency.setValueAtTime(freqB, startTime);
    oscA.frequency.exponentialRampToValueAtTime(Math.max(28, freqA * 0.65), startTime + durationSec);
    oscB.frequency.exponentialRampToValueAtTime(Math.max(28, freqB * 0.65), startTime + durationSec);

    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(cutoffStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, cutoffEnd), startTime + durationSec);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    wet.gain.value = reverbAmt;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);
    env.connect(bus.sfxDryBus);
    env.connect(wet);
    wet.connect(bus.reverbSend);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + durationSec + 0.02);
    oscB.stop(startTime + durationSec + 0.02);
  }

  private triggerNoiseLayer(
    g: { readonly ctx: AudioContext; readonly bus: AudioMasteringBus },
    startTime: number,
    durationSec: number,
    freqStart: number,
    freqEnd: number,
    filterType: BiquadFilterType,
    q: number,
    gainPeak: number,
    reverbAmt: number,
  ): void {
    const { ctx, bus } = g;
    const src = ctx.createBufferSource();
    src.buffer = bus.sharedNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      startTime + durationSec,
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const wet = ctx.createGain();
    wet.gain.value = reverbAmt;

    src.connect(filter);
    filter.connect(env);
    env.connect(bus.sfxDryBus);
    env.connect(wet);
    wet.connect(bus.reverbSend);

    src.start(startTime, (this.jitterStep * 0.13) % 0.8, durationSec + 0.02);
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
    if (!this.ctx || !this.bus) return;
    if (!this.musicEnabled || this.backgroundSuspended) {
      if (this.ambientGain) {
        this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }

    if (!this.ambientOsc1 || !this.ambientGain || !this.ambientFilter) {
      const ctx = this.ctx;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 0.8;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      const wet = ctx.createGain();
      wet.gain.value = 0.3;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 73.42; // D2 deep sub-pad

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 110.0; // A2 stealth fifth

      const osc3 = ctx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.value = 293.66; // D4 ethereal glass shimmer

      const osc3Gain = ctx.createGain();
      osc3Gain.gain.value = 0.16;

      // Subtle slow breathing LFO on ambient lowpass cutoff
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.18;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 48;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(osc3Gain);
      osc3Gain.connect(filter);

      filter.connect(gain);
      gain.connect(this.bus.eqLow);
      gain.connect(wet);
      wet.connect(this.bus.reverbSend);

      osc1.start();
      osc2.start();
      osc3.start();
      lfo.start();

      this.ambientOsc1 = osc1;
      this.ambientOsc2 = osc2;
      this.ambientOsc3 = osc3;
      this.ambientLfo = lfo;
      this.ambientLfoGain = lfoGain;
      this.ambientFilter = filter;
      this.ambientGain = gain;
    }

    this.ambientGain.gain.setTargetAtTime(0.028, this.ctx.currentTime, 0.28);
  }

  private stopAmbientNodes(): void {
    try {
      this.ambientOsc1?.stop();
      this.ambientOsc2?.stop();
      this.ambientOsc3?.stop();
      this.ambientLfo?.stop();
    } catch {
      // Ignore already stopped oscillators
    }
    this.ambientOsc1 = null;
    this.ambientOsc2 = null;
    this.ambientOsc3 = null;
    this.ambientLfo = null;
    this.ambientLfoGain?.disconnect();
    this.ambientLfoGain = null;
    this.ambientFilter = null;
    this.ambientGain = null;
  }

  private ensureGraph(): { readonly ctx: AudioContext; readonly bus: AudioMasteringBus } | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }

    if (!this.bus) {
      const ctx = this.ctx;
      const sfxDryBus = ctx.createGain();
      sfxDryBus.gain.value = 1;

      const eqLow = ctx.createBiquadFilter();
      eqLow.type = 'lowshelf';
      eqLow.frequency.value = 110;
      eqLow.gain.value = 2.5;

      const eqHigh = ctx.createBiquadFilter();
      eqHigh.type = 'highshelf';
      eqHigh.frequency.value = 5200;
      eqHigh.gain.value = -2.0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.12;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.88;

      sfxDryBus.connect(eqLow);
      eqLow.connect(eqHigh);
      eqHigh.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 1;
      const convolver = ctx.createConvolver();
      convolver.buffer = this.buildImpulseResponse(ctx, 0.65);
      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.36;

      reverbSend.connect(convolver);
      convolver.connect(reverbReturn);
      reverbReturn.connect(eqLow);

      const sharedNoiseBuffer = this.buildSharedNoiseBuffer(ctx, 1.5);

      this.bus = {
        eqLow,
        eqHigh,
        compressor,
        masterGain,
        sfxDryBus,
        reverbSend,
        convolver,
        reverbReturn,
        sharedNoiseBuffer,
      };
    }

    return { ctx: this.ctx, bus: this.bus };
  }

  private buildImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(rate * durationSec));
    const buffer = ctx.createBuffer(2, length, rate);
    let seed = 0x243f6a88;
    const nextRand = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const decay = Math.pow(1 - t, 3.1);
        const sample = nextRand() * decay;
        lp = lp * 0.62 + sample * 0.38;
        data[i] = lp;
      }
      // Subtle early reflections for tactile obsidian room space
      const tap1 = Math.floor(rate * 0.013);
      const tap2 = Math.floor(rate * 0.029);
      const tap3 = Math.floor(rate * 0.047);
      if (tap1 < length) data[tap1] = (data[tap1] ?? 0) + (ch === 0 ? 0.32 : 0.22);
      if (tap2 < length) data[tap2] = (data[tap2] ?? 0) + (ch === 0 ? 0.18 : 0.28);
      if (tap3 < length) data[tap3] = (data[tap3] ?? 0) + 0.14;
    }
    return buffer;
  }

  private buildSharedNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(rate * durationSec));
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    let seed = 0x85ebca6b;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    return buffer;
  }
}
