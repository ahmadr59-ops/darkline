import { BALANCE } from '../config/balance.config';
import type { Vec2 } from '../core/types';

export interface InputCallbacks {
  readonly onPointerDown: (logicalPos: Vec2, isTouch: boolean) => void;
  readonly onPointerMove: (logicalPos: Vec2, isTouch: boolean) => void;
  readonly onPointerUp: () => void;
  readonly onPointerCancel?: () => void;
  readonly onShortcutRetry: () => void;
  readonly onShortcutPauseToggle: () => void;
  readonly onShortcutMuteToggle: () => void;
}

export interface ViewportTransform {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export class InputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;
  private transform: ViewportTransform = { scale: 1, offsetX: 0, offsetY: 0 };

  private activePointerId: number | null = null;
  private activeIsTouch = false;
  private lastRawFingerLogical: Vec2 | null = null;
  private lastOffsetTipLogical: Vec2 | null = null;
  private lastSampleTip: Vec2 | null = null;
  private lastSampleTimeMs = 0;
  private lastVelocity: Vec2 = { x: 0, y: 0 };
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('lostpointercapture', this.handlePointerCancel);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public setViewportTransform(transform: ViewportTransform): void {
    this.transform = transform;
  }

  public getTouchDebugIndicator(): {
    readonly finger: Vec2;
    readonly tip: Vec2;
  } | null {
    if (!this.activeIsTouch || !this.lastRawFingerLogical || !this.lastOffsetTipLogical) {
      return null;
    }
    return {
      finger: this.lastRawFingerLogical,
      tip: this.lastOffsetTipLogical,
    };
  }

  public getLastVelocity(): Vec2 {
    return this.lastVelocity;
  }

  public resetActivePointer(): void {
    this.activePointerId = null;
    this.activeIsTouch = false;
    this.lastRawFingerLogical = null;
    this.lastOffsetTipLogical = null;
    this.lastSampleTip = null;
    this.lastSampleTimeMs = 0;
    this.lastVelocity = { x: 0, y: 0 };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('lostpointercapture', this.handlePointerCancel);
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private toLogical(clientX: number, clientY: number, applyTouchOffset: boolean): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const cssX = clientX - rect.left;
    const cssY = clientY - rect.top;
    const x = (cssX - this.transform.offsetX) / Math.max(0.0001, this.transform.scale);
    const y =
      (cssY - this.transform.offsetY) / Math.max(0.0001, this.transform.scale) +
      (applyTouchOffset ? BALANCE.input.touchCursorOffsetY : 0);
    return { x, y };
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Reject secondary touches / palm touches while a primary stroke is active
    if (this.activePointerId !== null) return;

    e.preventDefault();
    this.activePointerId = e.pointerId;
    this.activeIsTouch = e.pointerType === 'touch';

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }

    const raw = this.toLogical(e.clientX, e.clientY, false);
    this.lastSampleTip = raw;
    this.lastSampleTimeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastVelocity = { x: 0, y: 0 };
    // Start grab checks direct finger position on spawn/anchor; drawing uses offset tip
    if (this.activeIsTouch) {
      this.lastRawFingerLogical = raw;
      this.lastOffsetTipLogical = raw;
    }
    this.callbacks.onPointerDown(raw, this.activeIsTouch);
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    e.preventDefault();

    const samples =
      typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const eventsToProcess = samples.length > 0 ? samples : [e];

    for (const sample of eventsToProcess) {
      const raw = this.toLogical(sample.clientX, sample.clientY, false);
      const tip = this.toLogical(sample.clientX, sample.clientY, this.activeIsTouch);
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (this.lastSampleTip) {
        const dtSec = Math.max(0.004, (nowMs - this.lastSampleTimeMs) / 1000);
        this.lastVelocity = {
          x: (tip.x - this.lastSampleTip.x) / dtSec,
          y: (tip.y - this.lastSampleTip.y) / dtSec,
        };
      }
      this.lastSampleTip = tip;
      this.lastSampleTimeMs = nowMs;
      if (this.activeIsTouch) {
        this.lastRawFingerLogical = raw;
        this.lastOffsetTipLogical = tip;
      }
      this.callbacks.onPointerMove(tip, this.activeIsTouch);
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    e.preventDefault();
    this.releaseCapture(e.pointerId);
    this.resetActivePointer();
    this.callbacks.onPointerUp();
  };

  private readonly handlePointerCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.releaseCapture(e.pointerId);
    this.resetActivePointer();
    if (this.callbacks.onPointerCancel) {
      this.callbacks.onPointerCancel();
    } else {
      this.callbacks.onPointerUp();
    }
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'r') {
      this.callbacks.onShortcutRetry();
    } else if (key === 'escape' || key === ' ') {
      e.preventDefault();
      this.callbacks.onShortcutPauseToggle();
    } else if (key === 'm') {
      this.callbacks.onShortcutMuteToggle();
    }
  };

  private releaseCapture(pointerId: number): void {
    try {
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore if pointer already lost
    }
  }
}
