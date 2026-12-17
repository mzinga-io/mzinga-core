/**
 * Random (version 4) UUID, in Node.js and in the browser. Replaces the `uuid` package, which is
 * ESM-only from v12. `crypto.randomUUID` exists only in secure contexts, so the admin panel on a
 * plain-HTTP origin falls back to `crypto.getRandomValues`, which is available everywhere.
 */
export const uuid = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }

  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
