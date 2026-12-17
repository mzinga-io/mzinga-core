import type { NodeOptions } from '@sentry/node'

/**
 * Request data options kept from the Sentry 7 `Handlers.requestHandler()` API.
 *
 * @deprecated Use `options.init.dataCollection` (Sentry `init()` option) instead.
 */
export interface RequestHandlerOptions {
  /** No longer has any effect: Sentry 8+ decides on IP collection from `sendDefaultPii`. */
  ip?: boolean
  /**
   * `false` stops collecting cookies, headers, bodies and query strings.
   * A list keeps only the listed parts: `cookies`, `data`, `headers`, `query_string`.
   */
  request?: boolean | string[]
  /** `false` removes the server name (host name) from events. */
  serverName?: boolean
  /** No longer has any effect. */
  transaction?: 'handler' | 'methodPath' | 'path' | boolean
  /** `false` stops Sentry from filling in user fields automatically. A list has the same effect as `true`. */
  user?: boolean | string[]
}

export interface PluginOptions {
  /**
   * Sentry DSN (Data Source Name)
   * This is required unless enabled is set to false.
   * Sentry automatically assigns a DSN when you create a project.
   * If you don't have a DSN yet, you can create a new project here: https://sentry.io
   */
  dsn: null | string
  /**
   * Enable or disable Sentry plugin
   * @default true
   */
  enabled?: boolean
  /**
   * Options passed directly to Sentry
   */
  options?: {
    /**
     * Sentry only captures server errors (status 500 and above, or no status) by default.
     * If you want to capture other errors, you can add their status codes here.
     */
    captureErrors?: number[]
    /**
     * Passes any valid options to Sentry.init().
     * Ignored when Sentry was already initialised before Mzinga starts (see the plugin docs).
     */
    init?: Partial<NodeOptions>
    /**
     * @deprecated Sentry 8 removed `Handlers.requestHandler()`. The supported subset of these
     * options is mapped to `init.dataCollection`; set `init.dataCollection` directly instead.
     */
    requestHandler?: RequestHandlerOptions
  }
}
