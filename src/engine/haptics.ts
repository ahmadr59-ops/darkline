import type { GrazeTier } from '../core/types';

export class HapticsController {
  private enabled = true;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.vibrate(0);
    }
  }

  public tap(): void {
    this.vibrate(10);
  }

  public blackout(): void {
    this.vibrate(16);
  }

  public diamond(): void {
    this.vibrate(14);
  }

  public graze(tier: GrazeTier): void {
    if (tier === 'PHANTOM') {
      this.vibrate([22, 18, 26]);
    } else if (tier === 'RAZOR') {
      this.vibrate(18);
    } else {
      this.vibrate(10);
    }
  }

  public fail(): void {
    this.vibrate([40, 28, 60]);
  }

  public clear(): void {
    this.vibrate([16, 20, 28]);
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.enabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser vibration permission denials
      }
    }
  }
}
