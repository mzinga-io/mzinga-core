import TransactionRolledBackError from '../errors/TransactionRolledBackError'

/**
 * Tracks the operations using each transaction started by `initTransaction`.
 *
 * Operations that share a request (parallel local API calls, nested operations in hooks)
 * share its transaction. It is committed when the last of them finishes, not when the one
 * that started it does. When one of them fails and rolls the transaction back, the others
 * must not report success: each of them gets a `TransactionRolledBackError` when it
 * finishes, and their database calls fail in the meantime.
 *
 * Every operation that joins gets its own token from `initTransaction` and passes it to
 * `commitTransaction` or `killTransaction`. The token works whatever request object the
 * operation ends with (the same `req`, a child `Object.create(req)`, a parallel sibling) and
 * makes finishing idempotent: an operation's second commit or kill is a no-op.
 *
 * Transactions begun directly with `payload.db.beginTransaction()` aren't tracked: whoever
 * began them commits or rolls them back.
 */

/** Returned by `initTransaction` to an operation that must commit or kill a transaction. */
export type TransactionToken = {
  /** The id of the transaction the operation joined. */
  readonly id: number | string
}

type TransactionState = {
  id: number | string
  /** Operations that joined and haven't finished yet. */
  participants: number
  /** Set when a participant rolled the transaction back while others were still using it. */
  rolledBack?: { cause: unknown }
}

/** One entry per tracked transaction, removed when its last participant finishes. */
const transactions = new Map<number | string, TransactionState>()

const tokens = new WeakMap<TransactionToken, { done: boolean; state: TransactionState }>()

const isID = (id: unknown): id is number | string =>
  typeof id === 'string' || typeof id === 'number'

const issueToken = (state: TransactionState): TransactionToken => {
  const token: TransactionToken = Object.freeze({ id: state.id })
  tokens.set(token, { done: false, state })
  return token
}

export function startParticipants(id: number | string): TransactionToken {
  const state: TransactionState = { id, participants: 1 }
  transactions.set(id, state)
  return issueToken(state)
}

/**
 * Registers one more operation on a tracked transaction. False for untracked ones. Throws
 * `TransactionRolledBackError` when another participant has already rolled it back, so the
 * operation doesn't run outside any transaction or in a new one.
 */
export function joinParticipants(id: unknown): TransactionToken | false {
  if (!isID(id)) return false
  const state = transactions.get(id)
  if (!state) return false
  if (state.rolledBack) throw new TransactionRolledBackError(state.rolledBack.cause)
  state.participants += 1
  return issueToken(state)
}

/** The tracked transaction an id belongs to, if any. */
export function getTrackedTransaction(id: unknown): TransactionState | undefined {
  return isID(id) ? transactions.get(id) : undefined
}

/**
 * Marks the token as finished and returns its transaction. Undefined when the token was
 * already used (or wasn't issued here): the caller has nothing left to do.
 */
export function finishToken(token: TransactionToken): TransactionState | undefined {
  const entry = tokens.get(token)
  if (!entry || entry.done) return undefined
  entry.done = true
  return entry.state
}

/** Removes one operation; returns how many still use the transaction. */
export function leaveParticipants(state: TransactionState): number {
  state.participants = Math.max(0, state.participants - 1)
  if (state.participants === 0 && transactions.get(state.id) === state) {
    transactions.delete(state.id)
  }
  return state.participants
}

/** Records that the transaction was rolled back, for the participants still using it. */
export function markRolledBack(state: TransactionState, cause: unknown): void {
  state.rolledBack = { cause }
}

/**
 * Throws `TransactionRolledBackError` when `id` belongs to a transaction that was rolled back
 * while operations still share it. Database adapters call it when they find no session for
 * a request's transaction, so those operations fail instead of writing outside any
 * transaction. Does nothing for other ids, including transactions begun outside
 * `initTransaction`.
 */
export function assertTransactionNotRolledBack(id: unknown): void {
  const state = getTrackedTransaction(id)
  if (state?.rolledBack) throw new TransactionRolledBackError(state.rolledBack.cause)
}

/**
 * Requests whose token-less commitTransaction(req) or killTransaction(req) counted the caller
 * out of a rolled-back transaction. The next token-less call on the same request and
 * transaction is then a no-op: the classic patterns run kill then commit (in `finally`), or a
 * commit that throws then kill (in `catch`), and the caller must be counted out only once,
 * without its original error being replaced.
 */
export const legacyFinished = new WeakMap<object, TransactionState>()

/** Removes the transaction from req when req holds it as its own or inherited property. */
export function forgetOnRequest(req: { transactionID?: unknown }, id: number | string): void {
  if (req.transactionID === id) delete req.transactionID
}

/** Only for tests: how many transactions are tracked. */
export function countTrackedTransactions(): number {
  return transactions.size
}
