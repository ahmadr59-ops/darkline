import type { DailyState } from '../core/types';
import type { ITimeService } from './interfaces';

const MS_PER_DAY = 86_400_000;

export function formatUtcDate(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseUtcDateMs(utcDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(utcDate);
  if (!match) return Number.NaN;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return Date.UTC(year, month, day);
}

export function diffUtcDays(earlierDate: string, laterDate: string): number {
  const a = parseUtcDateMs(earlierDate);
  const b = parseUtcDateMs(laterDate);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / MS_PER_DAY);
}

export class LocalTimeService implements ITimeService {
  private readonly clockFn: () => number;

  constructor(clockFn: () => number = () => Date.now()) {
    this.clockFn = clockFn;
  }

  public nowUtcMs(): number {
    return this.clockFn();
  }

  public getTodayUtcDate(): string {
    return formatUtcDate(this.clockFn());
  }

  /**
   * Monotonic clock guard + fair Streak Shield mechanics:
   * - Rejects backward device clock manipulation using `maxObservedUtcMs`.
   * - Every 5 consecutive streak days grants +1 Streak Shield (max 2).
   * - Missing 1 day consumes 1 Streak Shield automatically instead of breaking the streak.
   */
  public applyDailyCompletion(
    daily: DailyState,
    nowUtcMs = this.clockFn(),
  ): {
    nextDaily: DailyState;
    shieldUsed: boolean;
    shieldEarned: boolean;
    clockTamperDetected: boolean;
  } {
    const clockTamperDetected = nowUtcMs + 60_000 < daily.maxObservedUtcMs;
    const effectiveMs = Math.max(nowUtcMs, daily.maxObservedUtcMs);
    const today = formatUtcDate(effectiveMs);

    if (daily.completedUtcDates.includes(today)) {
      return {
        nextDaily: {
          ...daily,
          maxObservedUtcMs: effectiveMs,
        },
        shieldUsed: false,
        shieldEarned: false,
        clockTamperDetected,
      };
    }

    let nextStreak = 1;
    let shields = daily.streakShields;
    let shieldUsed = false;

    if (daily.lastPlayedUtcDate !== null) {
      const gapDays = diffUtcDays(daily.lastPlayedUtcDate, today);
      if (gapDays === 0) {
        nextStreak = Math.max(1, daily.currentStreak);
      } else if (gapDays === 1) {
        nextStreak = daily.currentStreak + 1;
      } else if (gapDays === 2 && shields > 0) {
        shields -= 1;
        shieldUsed = true;
        nextStreak = daily.currentStreak + 1;
      } else {
        nextStreak = 1;
      }
    }

    let shieldEarned = false;
    if (nextStreak > 0 && nextStreak % 5 === 0 && shields < 2) {
      shields += 1;
      shieldEarned = true;
    }

    const completedUtcDates = [...daily.completedUtcDates, today].slice(-60);

    return {
      nextDaily: {
        lastPlayedUtcDate: today,
        completedUtcDates,
        currentStreak: nextStreak,
        bestStreak: Math.max(daily.bestStreak, nextStreak),
        streakShields: shields,
        maxObservedUtcMs: effectiveMs,
      },
      shieldUsed,
      shieldEarned,
      clockTamperDetected,
    };
  }
}
