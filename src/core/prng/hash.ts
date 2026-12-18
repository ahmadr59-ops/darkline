const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * Deterministic 32-bit FNV-1a hash.
 */
export function fnv1a32(input: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

/**
 * Returns an 8-character lowercase hexadecimal FNV-1a digest.
 */
export function fnv1aHex(input: string): string {
  return fnv1a32(input).toString(16).padStart(8, '0');
}

/**
 * Derives a stable non-zero 32-bit seed from a UTC date string (e.g. YYYY-MM-DD).
 */
export function seedFromDateString(utcDate: string): number {
  const digest = fnv1a32(`darkline:daily:${utcDate}`);
  return digest === 0 ? 0x6d2b79f5 : digest;
}
