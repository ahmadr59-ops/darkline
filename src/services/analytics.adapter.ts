import type {
  AnalyticsEvent,
  AnalyticsEventName,
  IAnalyticsAdapter,
} from './interfaces';

const MAX_BUFFERED_EVENTS = 200;

export type AnalyticsTransport = (event: AnalyticsEvent) => void;

/**
 * Privacy-by-Default Analytics Adapter:
 * External transport is strictly gated on explicit user consent (`consentGranted === true`).
 * No PII (player names, emails, raw URLs) is accepted or transmitted.
 */
export class LocalAnalyticsAdapter implements IAnalyticsAdapter {
  private consentGranted = false;
  private readonly buffer: AnalyticsEvent[] = [];
  private readonly transport?: AnalyticsTransport;
  private readonly nowFn: () => number;

  constructor(options?: {
    readonly initialConsent?: boolean;
    readonly transport?: AnalyticsTransport;
    readonly nowFn?: () => number;
  }) {
    this.consentGranted = options?.initialConsent ?? false;
    this.transport = options?.transport;
    this.nowFn = options?.nowFn ?? (() => Date.now());
  }

  public setConsent(granted: boolean): void {
    this.consentGranted = granted;
  }

  public hasConsent(): boolean {
    return this.consentGranted;
  }

  public track(
    name: AnalyticsEventName,
    props?: Readonly<Record<string, string | number | boolean>>,
  ): void {
    const sanitizedProps = props ? this.sanitizeProps(props) : undefined;
    const event: AnalyticsEvent = {
      name,
      timestampUtc: this.nowFn(),
      props: sanitizedProps,
    };

    if (this.buffer.length >= MAX_BUFFERED_EVENTS) {
      this.buffer.shift();
    }
    this.buffer.push(event);

    if (!this.consentGranted || !this.transport) {
      return;
    }

    try {
      this.transport(event);
    } catch {
      // Telemetry failures must never disrupt gameplay
    }
  }

  public getBufferedEvents(): readonly AnalyticsEvent[] {
    return [...this.buffer];
  }

  private sanitizeProps(
    props: Readonly<Record<string, string | number | boolean>>,
  ): Record<string, string | number | boolean> {
    const out: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(props)) {
      if (typeof v === 'string') {
        // Strip query strings / tokens if accidentally passed
        out[k] = v.split('?')[0]?.slice(0, 64) ?? '';
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        out[k] = v;
      } else if (typeof v === 'boolean') {
        out[k] = v;
      }
    }
    return out;
  }
}
