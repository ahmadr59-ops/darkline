import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProceduralAudio } from '../../src/engine/audio';

interface MockParam {
  value: number;
  setValueAtTime: (v: number, t: number) => void;
  linearRampToValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
  setTargetAtTime: (v: number, t: number, tc: number) => void;
}

function makeParam(initial = 0): MockParam {
  const param: MockParam = {
    value: initial,
    setValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    linearRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    exponentialRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    setTargetAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
  };
  return param;
}

class MockNode {
  public readonly connections: MockNode[] = [];
  public connect(target: MockNode): MockNode {
    this.connections.push(target);
    return target;
  }
  public disconnect(): void {}
}

class MockOscillatorNode extends MockNode {
  public type: OscillatorType = 'sine';
  public frequency = makeParam(440);
  public start = vi.fn();
  public stop = vi.fn();
}

class MockBufferSourceNode extends MockNode {
  public buffer: AudioBuffer | null = null;
  public start = vi.fn();
  public stop = vi.fn();
}

class MockGainNode extends MockNode {
  public gain = makeParam(1);
}

class MockBiquadFilterNode extends MockNode {
  public type: BiquadFilterType = 'lowpass';
  public frequency = makeParam(350);
  public Q = makeParam(1);
  public gain = makeParam(0);
}

class MockCompressorNode extends MockNode {
  public threshold = makeParam(-24);
  public knee = makeParam(30);
  public ratio = makeParam(12);
  public attack = makeParam(0.003);
  public release = makeParam(0.25);
}

class MockConvolverNode extends MockNode {
  public buffer: AudioBuffer | null = null;
}

class MockAudioBuffer {
  public readonly numberOfChannels: number;
  public readonly length: number;
  public readonly sampleRate: number;
  private readonly channels: Float32Array[];

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }

  public getChannelData(ch: number): Float32Array {
    return this.channels[ch]!;
  }
}

class MockAudioContext {
  public currentTime = 1.0;
  public sampleRate = 44100;
  public state: AudioContextState = 'running';
  public destination = new MockNode();

  public createdOscillators: MockOscillatorNode[] = [];
  public createdNoiseSources: MockBufferSourceNode[] = [];
  public createdCompressors: MockCompressorNode[] = [];
  public createdConvolvers: MockConvolverNode[] = [];
  public createdFilters: MockBiquadFilterNode[] = [];
  public createdBuffers: MockAudioBuffer[] = [];

  public resume = vi.fn(async () => {
    this.state = 'running';
  });
  public suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  public close = vi.fn(async () => {
    this.state = 'closed';
  });

  public createOscillator(): MockOscillatorNode {
    const osc = new MockOscillatorNode();
    this.createdOscillators.push(osc);
    return osc;
  }

  public createBufferSource(): MockBufferSourceNode {
    const src = new MockBufferSourceNode();
    this.createdNoiseSources.push(src);
    return src;
  }

  public createGain(): MockGainNode {
    return new MockGainNode();
  }

  public createBiquadFilter(): MockBiquadFilterNode {
    const f = new MockBiquadFilterNode();
    this.createdFilters.push(f);
    return f;
  }

  public createDynamicsCompressor(): MockCompressorNode {
    const c = new MockCompressorNode();
    this.createdCompressors.push(c);
    return c;
  }

  public createConvolver(): MockConvolverNode {
    const cv = new MockConvolverNode();
    this.createdConvolvers.push(cv);
    return cv;
  }

  public createBuffer(channels: number, length: number, rate: number): MockAudioBuffer {
    const buf = new MockAudioBuffer(channels, length, rate);
    this.createdBuffers.push(buf);
    return buf;
  }
}

describe('ProceduralAudio Phase 3 Studio Engine', () => {
  let latestCtx: MockAudioContext | null = null;
  const origWindow = globalThis.window;

  beforeEach(() => {
    latestCtx = null;
    const capture = (ctx: MockAudioContext): void => {
      latestCtx = ctx;
    };
    class CapturingAudioContext extends MockAudioContext {
      constructor() {
        super();
        capture(this);
      }
    }
    vi.stubGlobal('window', {
      AudioContext: CapturingAudioContext,
    });
  });

  afterEach(() => {
    vi.stubGlobal('window', origWindow);
  });

  it('builds mastering bus (EQ + compressor + stereo convolver) once and reuses shared noise buffer', () => {
    const audio = new ProceduralAudio();
    audio.unlock();

    expect(latestCtx).not.toBeNull();
    expect(latestCtx!.createdCompressors).toHaveLength(1);
    expect(latestCtx!.createdConvolvers).toHaveLength(1);
    expect(latestCtx!.createdConvolvers[0]!.buffer?.numberOfChannels).toBe(2);
    // 1 impulse response buffer + 1 shared noise buffer = 2 total AudioBuffers
    expect(latestCtx!.createdBuffers).toHaveLength(2);

    audio.playUiClick();
    audio.playBlackoutOff();
    audio.playLightsOn();
    audio.playPeekFlash();
    audio.playFailZap();
    audio.playRoomClear();

    // Zero additional AudioBuffer allocations after initial bus creation
    expect(latestCtx!.createdBuffers).toHaveLength(2);
    // Every noise burst reuses the single shared noise buffer
    const sharedBuf = latestCtx!.createdBuffers[1];
    for (const src of latestCtx!.createdNoiseSources) {
      expect(src.buffer).toBe(sharedBuf);
    }

    audio.dispose();
  });

  it('produces layered multi-node audio for every SFX and respects mute/background suspension', () => {
    const audio = new ProceduralAudio();
    audio.unlock();
    const oscBefore = latestCtx!.createdOscillators.length;
    const noiseBefore = latestCtx!.createdNoiseSources.length;

    audio.playGraze('PHANTOM', 2);
    expect(latestCtx!.createdOscillators.length - oscBefore).toBeGreaterThanOrEqual(3);
    expect(latestCtx!.createdNoiseSources.length - noiseBefore).toBeGreaterThanOrEqual(1);

    // Muted SFX must not spawn any oscillators or noise sources
    const oscMuted = latestCtx!.createdOscillators.length;
    const noiseMuted = latestCtx!.createdNoiseSources.length;
    audio.setEnabled(false);
    audio.playDiamond(1);
    audio.playFailZap();
    expect(latestCtx!.createdOscillators.length).toBe(oscMuted);
    expect(latestCtx!.createdNoiseSources.length).toBe(noiseMuted);

    // Re-enable, then suspend for background
    audio.setEnabled(true);
    audio.setSuspendedForBackground(true);
    audio.playRoomClear();
    expect(latestCtx!.createdOscillators.length).toBe(oscMuted);

    audio.dispose();
    expect(latestCtx!.close).toHaveBeenCalledTimes(1);
  });

  it('climbs pentatonically on consecutive diamond and graze combos', () => {
    const audio = new ProceduralAudio();
    audio.setMusicEnabled(false);
    audio.unlock();

    const readFirstOscFreq = (startIdx: number): number => {
      const osc = latestCtx!.createdOscillators[startIdx]!;
      const calls = (osc.frequency.setValueAtTime as ReturnType<typeof vi.fn>).mock.calls;
      return calls[0]![0] as number;
    };

    const i0 = latestCtx!.createdOscillators.length;
    audio.playDiamond(0);
    const f0 = readFirstOscFreq(i0);

    const i1 = latestCtx!.createdOscillators.length;
    audio.playDiamond(1);
    const f1 = readFirstOscFreq(i1);

    const i2 = latestCtx!.createdOscillators.length;
    audio.playDiamond(2);
    const f2 = readFirstOscFreq(i2);

    expect(f1).toBeGreaterThan(f0);
    expect(f2).toBeGreaterThan(f1);

    const g0 = latestCtx!.createdOscillators.length;
    audio.playGraze('CLOSE', 0);
    const gf0 = readFirstOscFreq(g0);

    const g1 = latestCtx!.createdOscillators.length;
    audio.playGraze('RAZOR', 2);
    const gf1 = readFirstOscFreq(g1);

    expect(gf1).toBeGreaterThan(gf0);
    audio.dispose();
  });

  it('modulates ambient filter cutoff dynamically based on tension and blackout state', () => {
    const audio = new ProceduralAudio();
    audio.unlock();

    // Ambient lowpass filter is the 3rd filter created (after eqLow, eqHigh)
    const ambientFilter = latestCtx!.createdFilters[2]!;
    expect(ambientFilter.type).toBe('lowpass');

    audio.setAmbientTension(0.8, false);
    const highTensionCalls = (ambientFilter.frequency.setTargetAtTime as ReturnType<typeof vi.fn>).mock.calls;
    const highCutoff = highTensionCalls[highTensionCalls.length - 1]![0] as number;

    audio.setAmbientTension(0.2, true);
    const blackoutCalls = (ambientFilter.frequency.setTargetAtTime as ReturnType<typeof vi.fn>).mock.calls;
    const blackoutCutoff = blackoutCalls[blackoutCalls.length - 1]![0] as number;

    expect(highCutoff).toBeGreaterThan(400);
    expect(blackoutCutoff).toBeLessThan(220);

    audio.dispose();
  });
});
