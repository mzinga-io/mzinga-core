export type APIErrorItem = { data?: unknown; field?: string; message: string; name?: string }

/** The API refused a request. `errors` is its answer; a validation error lists the fields in `data`. */
export class MzingaError extends Error {
  readonly errors: APIErrorItem[]
  readonly status: number

  constructor(status: number, errors: APIErrorItem[], request: string) {
    super(`${errors[0]?.message || 'Request failed'} (${status}, ${request})`)
    this.name = 'MzingaError'
    this.status = status
    this.errors = errors
  }
}
