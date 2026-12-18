import { BALANCE } from '../config/balance.config';
import { clamp } from '../core/math/vec2';

export interface FeedbackState {
  readonly shakeX: number;
  readonly shakeY: number;
  readonly blackoutAlpha: number;
  readonly flashColor: string | null;
  readonly flashAlpha: number;
}

export class FeedbackController {
  private shakeIntensity = 0;
  private blackoutAlpha = 0;
  private targetBlackoutAlpha = 0;
  private flashColor: string | null = null;
  private flashAlpha = 0;
  private phase = 0;
  private reducedMotion = false;

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.shakeIntensity = 0;
      this.flashAlpha = Math.min(this.flashAlpha, 0.08);
    }
  }

  public isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  public setBlackout(active: boolean, immediate = false): void {
    this.targetBlackoutAlpha = active ? 1 : 0;
    if (immediate) {
      this.blackoutAlpha = this.targetBlackoutAlpha;
    }
  }

  public addShake(amount: number): void {
    if (this.reducedMotion) return;
    this.shakeIntensity = Math.min(12, Math.max(this.shakeIntensity, amount));
  }

  public triggerFlash(color: string, alpha: number): void {
    this.flashColor = color;
    const cap = this.reducedMotion ? 0.08 : 0.7;
    this.flashAlpha = clamp(alpha, 0, cap);
  }

  public reset(): void {
    this.shakeIntensity = 0;
    this.blackoutAlpha = 0;
    this.targetBlackoutAlpha = 0;
    this.flashColor = null;
    this.flashAlpha = 0;
  }

  public update(dtSec: number): FeedbackState {
    const transitionMs = this.reducedMotion
      ? 160
      : Math.max(1, BALANCE.renderer.blackoutTransitionMs);
    const rate = 1000 / transitionMs;

    if (this.blackoutAlpha < this.targetBlackoutAlpha) {
      this.blackoutAlpha = Math.min(1, this.blackoutAlpha + dtSec * rate);
    } else if (this.blackoutAlpha > this.targetBlackoutAlpha) {
      this.blackoutAlpha = Math.max(0, this.blackoutAlpha - dtSec * rate);
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dtSec * 2.8);
      if (this.flashAlpha === 0) {
        this.flashColor = null;
      }
    }

    let shakeX = 0;
    let shakeY = 0;
    if (!this.reducedMotion && this.shakeIntensity > 0.05) {
      this.phase += dtSec * 65;
      shakeX = Math.sin(this.phase * 1.7) * this.shakeIntensity;
      shakeY = Math.cos(this.phase * 2.3) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.015, dtSec);
    } else {
      this.shakeIntensity = 0;
    }

    return {
      shakeX,
      shakeY,
      blackoutAlpha: this.blackoutAlpha,
      flashColor: this.flashColor,
      flashAlpha: this.flashAlpha,
    };
  }
}
