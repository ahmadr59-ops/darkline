import { migrateSave } from '../core/save/save-migrator';
import {
  computePayloadChecksum,
  createDefaultSave,
  wrapSaveEnvelope,
} from '../core/save/save-schema';
import type { SaveDataV1 } from '../core/types';
import type { IStorageAdapter, StorageBackend } from './interfaces';

const SAVE_KEY_PRIMARY = 'darkline_save_v1';
const SAVE_KEY_BACKUP = 'darkline_save_backup';
const SAVE_KEY_TMP = 'darkline_save_tmp';
const SAVE_KEY_LEGACY_V0 = 'darkline_save';

export class InMemoryStorageBackend implements StorageBackend {
  private readonly store = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  public removeItem(key: string): void {
    this.store.delete(key);
  }
}

function getBrowserLocalStorage(): StorageBackend {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probeKey = '__dl_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return window.localStorage;
    }
  } catch {
    // Private browsing or disabled storage
  }
  return new InMemoryStorageBackend();
}

export class SaveManager implements IStorageAdapter {
  private backend: StorageBackend;
  private degradedMode: boolean;
  private lastNotice: string | null = null;
  private readonly nowFn: () => number;

  constructor(backend?: StorageBackend, nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
    if (backend) {
      this.backend = backend;
      this.degradedMode = backend instanceof InMemoryStorageBackend;
    } else {
      const resolved = getBrowserLocalStorage();
      this.backend = resolved;
      this.degradedMode = resolved instanceof InMemoryStorageBackend;
      if (this.degradedMode) {
        this.lastNotice = 'Storage unavailable; progress is kept in memory for this session.';
      }
    }
  }

  public isDegradedMode(): boolean {
    return this.degradedMode;
  }

  public getLastLoadNotice(): string | null {
    return this.lastNotice;
  }

  public load(): SaveDataV1 {
    const now = this.nowFn();
    const candidates = [
      this.safeRead(SAVE_KEY_PRIMARY),
      this.safeRead(SAVE_KEY_BACKUP),
      this.safeRead(SAVE_KEY_LEGACY_V0),
    ];

    for (let i = 0; i < candidates.length; i++) {
      const rawStr = candidates[i];
      if (!rawStr) continue;
      try {
        const parsed: unknown = JSON.parse(rawStr);
        const migrated = migrateSave(parsed, now);
        if (i === 0 && !migrated.checksumValid && candidates[1]) {
          // Primary save failed checksum/healing while backup exists: try backup first
          continue;
        }
        if (i > 0) {
          this.lastNotice = 'Recovered save data from backup.';
        } else if (migrated.healedFields.length > 0) {
          this.lastNotice = 'Repaired partial save fields without losing progress.';
        }
        return migrated.data;
      } catch {
        // Malformed JSON: fall through to backup
      }
    }

    // If primary was partially valid JSON (e.g., manual edit) and backup also failed, heal primary
    if (candidates[0]) {
      try {
        const parsed: unknown = JSON.parse(candidates[0]);
        const healed = migrateSave(parsed, now);
        this.lastNotice = 'Repaired damaged save entry safely.';
        return healed.data;
      } catch {
        // Corrupt JSON everywhere
      }
    }

    const fresh = createDefaultSave(now);
    this.save(fresh);
    return fresh;
  }

  /**
   * Double-buffered atomic write:
   * 1. Write to TMP and read back + verify checksum.
   * 2. Snapshot current PRIMARY into BACKUP.
   * 3. Write verified envelope to PRIMARY and clean TMP.
   */
  public save(data: SaveDataV1): boolean {
    const now = this.nowFn();
    const envelope = wrapSaveEnvelope(data, now);
    const serialized = JSON.stringify(envelope);

    try {
      this.backend.setItem(SAVE_KEY_TMP, serialized);
      const readBack = this.backend.getItem(SAVE_KEY_TMP);
      if (!readBack) {
        throw new Error('Save readback failed.');
      }
      const parsed = JSON.parse(readBack) as { payload?: SaveDataV1; checksum?: string };
      if (!parsed.payload || computePayloadChecksum(parsed.payload) !== envelope.checksum) {
        throw new Error('Save checksum verification failed.');
      }

      const existingPrimary = this.backend.getItem(SAVE_KEY_PRIMARY);
      if (existingPrimary) {
        this.backend.setItem(SAVE_KEY_BACKUP, existingPrimary);
      }
      this.backend.setItem(SAVE_KEY_PRIMARY, serialized);
      this.backend.removeItem(SAVE_KEY_TMP);
      return true;
    } catch {
      // Fallback to in-memory backend on QuotaExceededError or write failure
      if (!(this.backend instanceof InMemoryStorageBackend)) {
        const mem = new InMemoryStorageBackend();
        mem.setItem(SAVE_KEY_PRIMARY, serialized);
        this.backend = mem;
        this.degradedMode = true;
        this.lastNotice = 'Device storage full or blocked; switched to session memory.';
      }
      return false;
    }
  }

  public reset(): SaveDataV1 {
    const fresh = createDefaultSave(this.nowFn());
    try {
      this.backend.removeItem(SAVE_KEY_TMP);
      this.backend.removeItem(SAVE_KEY_BACKUP);
      this.backend.removeItem(SAVE_KEY_PRIMARY);
      this.backend.removeItem(SAVE_KEY_LEGACY_V0);
    } catch {
      // Ignore cleanup errors
    }
    this.save(fresh);
    return fresh;
  }

  private safeRead(key: string): string | null {
    try {
      return this.backend.getItem(key);
    } catch {
      return null;
    }
  }
}
