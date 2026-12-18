import type { PlayMode } from '../core/types';
import type { IMonetizationAdapter, MonetizationSku } from './interfaces';

const COSMETIC_SKUS: readonly MonetizationSku[] = [
  { id: 'sku_phantom_pack', kind: 'COSMETIC_BUNDLE', displayPrice: '$1.99' },
  { id: 'sku_supporter', kind: 'SUPPORTER_PACK', displayPrice: '$3.99' },
];

/**
 * Isolated Monetization Adapter:
 * - Zero pay-to-win: Rewarded Flash is strictly forbidden in DAILY, ENDLESS, and CHALLENGE modes.
 * - Ready to plug in store billing / rewarded video SDKs without touching core/ui.
 */
export class LocalMonetizationAdapter implements IMonetizationAdapter {
  private readonly sdkConnected: boolean;

  constructor(sdkConnected = false) {
    this.sdkConnected = sdkConnected;
  }

  public isAvailable(): boolean {
    return this.sdkConnected;
  }

  public canOfferRewardedFlash(mode: PlayMode): boolean {
    // Strictly fair competitive modes: never allow rewarded advantages in Daily/Endless/Challenge
    return this.sdkConnected && mode === 'CAMPAIGN';
  }

  public async requestRewardedFlash(
    mode: PlayMode,
  ): Promise<{ readonly granted: boolean; readonly reason?: string }> {
    if (mode !== 'CAMPAIGN') {
      return { granted: false, reason: 'Rewarded Flash is disabled in ranked/daily modes.' };
    }
    if (!this.sdkConnected) {
      return { granted: false, reason: 'Ad provider not configured in offline MVP.' };
    }
    return { granted: true };
  }

  public listSkus(): readonly MonetizationSku[] {
    return COSMETIC_SKUS;
  }
}
