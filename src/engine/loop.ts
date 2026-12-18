import { BALANCE } from '../config/balance.config';

export interface LoopCallbacks {
  readonly onFixedStep: (dtSec: number) => void;
  readonly onRender: (frameDtSec: number) => void;
}

export class FixedTimestepLoop {
  private readonly callbacks: LoopCallbacks;
  private rafId: number | null = null;
  private lastTimestampMs: number | null = null;
  private accumulatorSec = 0;
  private hitstopRemainingMs = 0;
  private running = false;
  private pausedForBackground = false;

  constructor(callbacks: LoopCallbacks) {
    this.callbacks = callbacks;
  }

  public setPausedForBackground(paused: boolean): void {
    this.pausedForBackground = paused;
    if (paused) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTimestampMs = null;
      this.accumulatorSec = 0;
    } else if (this.running && this.rafId === null) {
      this.lastTimestampMs = null;
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestampMs = null;
    this.accumulatorSec = 0;
    if (!this.pausedForBackground) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestampMs = null;
    this.accumulatorSec = 0;
  }

  public triggerHitstop(ms: number): void {
    if (ms > this.hitstopRemainingMs) {
      this.hitstopRemainingMs = ms;
    }
  }

  public dispose(): void {
    this.stop();
  }

  private readonly tick = (timestampMs: number): void => {
    if (!this.running || this.pausedForBackground) return;

    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = timestampMs;
    }

    const rawDtSec = (timestampMs - this.lastTimestampMs) / 1000;
    this.lastTimestampMs = timestampMs;
    const frameDtSec = Math.min(
      Math.max(0, rawDtSec),
      BALANCE.simulation.maxFrameDtSec,
    );

    if (this.hitstopRemainingMs > 0) {
      this.hitstopRemainingMs = Math.max(
        0,
        this.hitstopRemainingMs - frameDtSec * 1000,
      );
      this.callbacks.onRender(frameDtSec);
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    this.accumulatorSec += frameDtSec;
    const fixedDt = BALANCE.simulation.fixedDtSec;
    let steps = 0;
    while (this.accumulatorSec >= fixedDt && steps < 8) {
      this.callbacks.onFixedStep(fixedDt);
      this.accumulatorSec -= fixedDt;
      steps++;
    }

    this.callbacks.onRender(frameDtSec);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
