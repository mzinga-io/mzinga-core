import APIError from './APIError'

/**
 * Thrown to an operation whose transaction was rolled back because another operation that
 * shared it (a nested operation in a hook, or a parallel one on the same request) failed.
 * Nothing the operation wrote was saved. `cause` holds the error of the operation that failed.
 */
class TransactionRolledBackError extends APIError {
  cause: unknown

  constructor(cause?: unknown) {
    const reason = cause instanceof Error ? cause.message : undefined
    super(
      `The transaction was rolled back because another operation that shared it failed${
        reason ? `: ${reason}` : '.'
      }`,
    )
    this.cause = cause
  }
}

export default TransactionRolledBackError
