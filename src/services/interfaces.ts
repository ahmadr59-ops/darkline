import type { DailyState, PlayMode, SaveDataV1 } from '../core/types';

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface IStorageAdapter {
  load(): SaveDataV1;
  save(data: SaveDataV1): boolean;
  reset(): SaveDataV1;
  isDegradedMode(): boolean;
  getLastLoadNotice(): string | null;
}

export interface ITimeService {
  nowUtcMs(): number;
  getTodayUtcDate(): string;
  applyDailyCompletion(daily: DailyState, nowUtcMs?: number): {
    nextDaily: DailyState;
    shieldUsed: boolean;
    shieldEarned: boolean;
    clockTamperDetected: boolean;
  };
}

export type AnalyticsEventName =
  | 'session_start'
  | 'vault_start'
  | 'vault_clear'
  | 'vault_fail'
  | 'vault_retry'
  | 'daily_complete'
  | 'endless_extract'
  | 'cosmetic_unlock'
  | 'assist_used'
  | 'language_change'
  | 'progress_reset';

export interface AnalyticsEvent {
  readonly name: AnalyticsEventName;
  readonly timestampUtc: number;
  readonly props?: Readonly<Record<string, string | number | boolean>>;
}

export interface IAnalyticsAdapter {
  setConsent(granted: boolean): void;
  hasConsent(): boolean;
  track(
    name: AnalyticsEventName,
    props?: Readonly<Record<string, string | number | boolean>>,
  ): void;
  getBufferedEvents(): readonly AnalyticsEvent[];
}

export interface CrashEntry {
  readonly message: string;
  readonly name: string;
  readonly context: string;
  readonly timestampUtc: number;
}

export interface ICrashReporter {
  reportError(error: unknown, context: string): void;
  getCapturedErrors(): readonly CrashEntry[];
  attachGlobalHandlers(onRecoveredNotice?: () => void): void;
  detach(): void;
}

export interface MonetizationSku {
  readonly id: string;
  readonly kind: 'COSMETIC_BUNDLE' | 'SUPPORTER_PACK';
  readonly displayPrice: string;
}

export interface IMonetizationAdapter {
  isAvailable(): boolean;
  canOfferRewardedFlash(mode: PlayMode): boolean;
  requestRewardedFlash(mode: PlayMode): Promise<{ readonly granted: boolean; readonly reason?: string }>;
  listSkus(): readonly MonetizationSku[];
}
