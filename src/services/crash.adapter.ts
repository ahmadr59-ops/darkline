import type { CrashEntry, ICrashReporter } from './interfaces';

const MAX_CRASH_ENTRIES = 50;

export type CrashTransport = (entry: CrashEntry) => void;

export class LocalCrashReporter implements ICrashReporter {
  private readonly entries: CrashEntry[] = [];
  private readonly transport?: CrashTransport;
  private readonly nowFn: () => number;
  private onNotice?: () => void;
  private attached = false;

  constructor(options?: {
    readonly transport?: CrashTransport;
    readonly nowFn?: () => number;
  }) {
    this.transport = options?.transport;
    this.nowFn = options?.nowFn ?? (() => Date.now());
  }

  public reportError(error: unknown, context: string): void {
    const errObj = error instanceof Error ? error : new Error(String(error));
    const entry: CrashEntry = {
      name: errObj.name.slice(0, 64),
      message: errObj.message.replace(/ghost=[^&\s]+/gi, 'ghost=[REDACTED]').slice(0, 240),
      context: context.slice(0, 64),
      timestampUtc: this.nowFn(),
    };

    if (this.entries.length >= MAX_CRASH_ENTRIES) {
      this.entries.shift();
    }
    this.entries.push(entry);

    if (this.transport) {
      try {
        this.transport(entry);
      } catch {
        // Crash reporting must never throw
      }
    }
  }

  public getCapturedErrors(): readonly CrashEntry[] {
    return [...this.entries];
  }

  public attachGlobalHandlers(onRecoveredNotice?: () => void): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    this.onNotice = onRecoveredNotice;
    window.addEventListener('error', this.handleWindowError);
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('error', this.handleWindowError);
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection);
    this.onNotice = undefined;
  }

  private readonly handleWindowError = (event: ErrorEvent): void => {
    this.reportError(event.error ?? event.message, 'window.error');
    this.onNotice?.();
  };

  private readonly handleUnhandledRejection = (event: PromiseRejectionEvent): void => {
    this.reportError(event.reason, 'unhandledrejection');
    this.onNotice?.();
  };
}
