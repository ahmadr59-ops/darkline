import { BALANCE } from '../config/balance.config';
import { clamp } from '../core/math/vec2';

export interface FeedbackState {
  readonly shakeX: number;
  readonly shakeY: number;
  readonly cameraX: number;
  readonly cameraY: number;
  readonly cameraZoom: number;
  readonly blackoutAlpha: number;
  readonly flashColor: string | null;
  readonly flashAlpha: number;
  readonly vignetteColor: string | null;
  readonly vignetteAlpha: number;
  readonly resetPulseAlpha: number;
  readonly resetPulseColor: string;
}

interface SpringScalar {
  value: number;
  velocity: number;
  target: number;
}

function stepSpring(s: SpringScalar, stiffness: number, damping: number, dt: number): void {
  const force = (s.target - s.value) * stiffness;
  s.velocity += force * dt;
  s.velocity *= Math.exp(-damping * dt);
  s.value += s.velocity * dt;
}

export class FeedbackController {
  private trauma = 0;
  private blackoutAlpha = 0;
  private targetBlackoutAlpha = 0;
  private flashColor: string | null = null;
  private flashAlpha = 0;
  private vignetteColor: string | null = null;
  private vignetteAlpha = 0;
  private targetVignetteAlpha = 0;
  private resetPulseAlpha = 0;
  private resetPulseColor = '#00f5d4';
  private phase = 0;
  private reducedMotion = false;

  private readonly camX: SpringScalar = { value: 0, velocity: 0, target: 0 };
  private readonly camY: SpringScalar = { value: 0, velocity: 0, target: 0 };
  private readonly camZoom: SpringScalar = { value: 1, velocity: 0, target: 1 };
  private readonly kickX: SpringScalar = { value: 0, velocity: 0, target: 0 };
  private readonly kickY: SpringScalar = { value: 0, velocity: 0, target: 0 };

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.trauma = 0;
      this.camX.value = 0;
      this.camX.velocity = 0;
      this.camX.target = 0;
      this.camY.value = 0;
      this.camY.velocity = 0;
      this.camY.target = 0;
      this.camZoom.value = 1;
      this.camZoom.velocity = 0;
      this.camZoom.target = 1;
      this.kickX.value = 0;
      this.kickX.velocity = 0;
      this.kickY.value = 0;
      this.kickY.velocity = 0;
      this.flashAlpha = Math.min(this.flashAlpha, 0.08);
      this.resetPulseAlpha = 0;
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
    const normalized = clamp(amount / 10, 0, 1);
    this.trauma = clamp(Math.max(this.trauma, normalized), 0, 1);
  }

  public addDirectionalImpact(dirX: number, dirY: number, traumaAmount: number): void {
    if (this.reducedMotion) return;
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    const kickStrength = clamp(traumaAmount * 90, 0, 110);
    this.kickX.velocity += nx * kickStrength;
    this.kickY.velocity += ny * kickStrength;
    this.trauma = clamp(Math.max(this.trauma, traumaAmount), 0, 1);
  }

  public pulseZoom(delta: number): void {
    if (this.reducedMotion) return;
    this.camZoom.velocity += delta * 6.5;
  }

  public setCameraTarget(offsetX: number, offsetY: number, zoom: number): void {
    if (this.reducedMotion) {
      this.camX.target = 0;
      this.camY.target = 0;
      this.camZoom.target = 1;
      return;
    }
    this.camX.target = clamp(offsetX, -14, 14);
    this.camY.target = clamp(offsetY, -14, 14);
    this.camZoom.target = clamp(zoom, 0.985, 1.035);
  }

  public setDiegeticTension(color: string | null, alpha: number): void {
    if (color !== null) {
      this.vignetteColor = color;
    }
    const cap = this.reducedMotion ? 0.14 : 0.42;
    this.targetVignetteAlpha = clamp(alpha, 0, cap);
  }

  public triggerResetPulse(color = '#00f5d4'): void {
    if (this.reducedMotion) return;
    this.resetPulseColor = color;
    this.resetPulseAlpha = 0.42;
  }

  public triggerFlash(color: string, alpha: number): void {
    this.flashColor = color;
    const cap = this.reducedMotion ? 0.08 : 0.7;
    this.flashAlpha = clamp(alpha, 0, cap);
  }

  public reset(): void {
    this.trauma = 0;
    this.blackoutAlpha = 0;
    this.targetBlackoutAlpha = 0;
    this.flashColor = null;
    this.flashAlpha = 0;
    this.vignetteColor = null;
    this.vignetteAlpha = 0;
    this.targetVignetteAlpha = 0;
    this.camX.value = 0;
    this.camX.velocity = 0;
    this.camX.target = 0;
    this.camY.value = 0;
    this.camY.velocity = 0;
    this.camY.target = 0;
    this.camZoom.value = 1;
    this.camZoom.velocity = 0;
    this.camZoom.target = 1;
    this.kickX.value = 0;
    this.kickX.velocity = 0;
    this.kickY.value = 0;
    this.kickY.velocity = 0;
  }

  public update(dtSec: number): FeedbackState {
    const dt = Math.min(dtSec, 0.05);
    const transitionMs = this.reducedMotion
      ? 160
      : Math.max(1, BALANCE.renderer.blackoutTransitionMs);
    const rate = 1000 / transitionMs;

    if (this.blackoutAlpha < this.targetBlackoutAlpha) {
      this.blackoutAlpha = Math.min(1, this.blackoutAlpha + dt * rate);
    } else if (this.blackoutAlpha > this.targetBlackoutAlpha) {
      this.blackoutAlpha = Math.max(0, this.blackoutAlpha - dt * rate);
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.0);
      if (this.flashAlpha === 0) {
        this.flashColor = null;
      }
    }

    if (this.resetPulseAlpha > 0) {
      this.resetPulseAlpha = Math.max(0, this.resetPulseAlpha - dt * 2.4);
    }

    // Smoothly interpolate diegetic perimeter tension
    this.vignetteAlpha += (this.targetVignetteAlpha - this.vignetteAlpha) * Math.min(1, dt * 8);
    if (this.vignetteAlpha < 0.005 && this.targetVignetteAlpha <= 0.005) {
      this.vignetteAlpha = 0;
      this.vignetteColor = null;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (!this.reducedMotion) {
      stepSpring(this.camX, 130, 18, dt);
      stepSpring(this.camY, 130, 18, dt);
      stepSpring(this.camZoom, 150, 20, dt);
      stepSpring(this.kickX, 240, 22, dt);
      stepSpring(this.kickY, 240, 22, dt);

      if (this.trauma > 0.01) {
        this.phase += dt * 72;
        const mag = this.trauma * this.trauma * 10;
        shakeX = Math.sin(this.phase * 1.7) * mag;
        shakeY = Math.cos(this.phase * 2.3) * mag;
        this.trauma = Math.max(0, this.trauma - dt * 2.6);
      } else {
        this.trauma = 0;
      }

      shakeX += this.kickX.value;
      shakeY += this.kickY.value;
    } else {
      this.trauma = 0;
    }

    return {
      shakeX,
      shakeY,
      cameraX: this.camX.value,
      cameraY: this.camY.value,
      cameraZoom: clamp(this.camZoom.value, 0.98, 1.045),
      blackoutAlpha: this.blackoutAlpha,
      flashColor: this.flashColor,
      flashAlpha: this.flashAlpha,
      vignetteColor: this.vignetteColor,
      vignetteAlpha: this.vignetteAlpha,
      resetPulseAlpha: this.resetPulseAlpha,
      resetPulseColor: this.resetPulseColor,
    };
  }
}
