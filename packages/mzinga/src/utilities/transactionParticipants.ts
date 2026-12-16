/**
 * Counts the operations still using each transaction started by `initTransaction`.
 *
 * Operations that share a request (parallel local API calls, nested operations in hooks)
 * share its transaction. It is committed when the last of them finishes, not when the one
 * that started it does. Transactions begun directly with `payload.db.beginTransaction()`
 * aren't tracked: whoever began them commits them.
 */
const participants = new Map<number | string, number>()

export function startParticipants(id: number | string): void {
  participants.set(id, 1)
}

/** Registers one more operation on a tracked transaction. False for untracked ones. */
export function joinParticipants(id: number | string | undefined): boolean {
  if (id === undefined || id === null || !participants.has(id)) return false
  participants.set(id, participants.get(id) + 1)
  return true
}

/** Removes one operation; returns how many still use the transaction (0 when untracked). */
export function leaveParticipants(id: number | string): number {
  if (!participants.has(id)) return 0
  const remaining = participants.get(id) - 1
  if (remaining > 0) {
    participants.set(id, remaining)
    return remaining
  }
  participants.delete(id)
  return 0
}

export function forgetParticipants(id: number | string): void {
  participants.delete(id)
}
