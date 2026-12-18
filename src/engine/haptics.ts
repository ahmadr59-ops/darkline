import type { GrazeTier } from '../core/types';

export class HapticsController {
  private enabled = true;
  private lastVibrateMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.vibrate(0, true);
    }
  }

  public tap(): void {
    this.vibrate(8);
  }

  public drawStart(): void {
    this.vibrate([12, 12, 8]);
  }

  public blackout(): void {
    this.vibrate(15);
  }

  public peek(): void {
    this.vibrate([10, 14, 14]);
  }

  public portal(): void {
    this.vibrate([14, 10, 18]);
  }

  public switchUnlock(): void {
    this.vibrate([12, 10, 16]);
  }

  public retry(): void {
    this.vibrate(10, true);
  }

  public diamond(): void {
    this.vibrate([10, 10, 16]);
  }

  public graze(tier: GrazeTier): void {
    if (tier === 'PHANTOM') {
      this.vibrate([22, 16, 28], true);
    } else if (tier === 'RAZOR') {
      this.vibrate(18);
    } else {
      this.vibrate(10);
    }
  }

  public fail(): void {
    this.vibrate([42, 24, 62], true);
  }

  public clear(): void {
    this.vibrate([16, 18, 28], true);
  }

  private vibrate(pattern: number | number[], bypassThrottle = false): void {
    if (!this.enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!bypassThrottle && now - this.lastVibrateMs < 24) {
      return;
    }
    this.lastVibrateMs = now;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser vibration permission denials
      }
    }
  }
}
