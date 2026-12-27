import type { CookieOptions, Express, Request, Response } from 'express'

import payload from 'mzinga'
import { runAuthEventHooks } from 'mzinga/dist/auth/runAuthEventHooks'
import { readEnv } from 'mzinga/dist/utilities/env'
import { pino } from 'pino'

import type { OIDCSettings } from './settings'

import {
  codeChallengeFor,
  createLoginTransaction,
  LOGIN_TRANSACTION_TTL_MS,
  loginUrlFor,
  parseLoginTransaction,
  readCookie,
  safeReturnTo,
  serializeLoginTransaction,
  stateMatches,
} from './loginTransaction'
import { readSettings, withDiscovery } from './settings'

export type OIDCRoutesOptions = Partial<
  Pick<
    OIDCSettings,
    | 'authorizeEndpoint'
    | 'clientID'
    | 'issuer'
    | 'organizationId'
    | 'redirectUri'
    | 'scope'
    | 'tokenEndpoint'
  >
> & {
  /** Key used to sign the login cookie. Defaults to the Mzinga secret. */
  secret?: string
}

/** Keeps provider-supplied text out of log injection: one line, bounded. */
const forLog = (value: unknown): string =>
  String(value ?? '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .slice(0, 200)

const sendLoginError = (res: Response, status: number, message: string) => {
  res
    .status(status)
    .set('Cache-Control', 'no-store')
    .set('X-Content-Type-Options', 'nosniff')
    .type('text/plain')
    .send(message)
}

/** Login scope: the configured scope, plus the organisation scope for Zitadel. */
export const loginScope = (settings: Pick<OIDCSettings, 'organizationId' | 'scope'>): string =>
  [
    settings.scope,
    settings.organizationId ? `urn:zitadel:iam:org:id:${settings.organizationId}` : null,
  ]
    .filter(Boolean)
    .join(' ')

/**
 * Tells the `afterAuthEvent` hooks who logged in. The user is looked up as on the next
 * request, which would create or update it anyway. Nothing here can stop a login.
 */
const reportLogin = async (
  req: Request,
  token: string,
  logger: { error: (message: string) => void },
): Promise<void> => {
  try {
    const collection = payload?.collections?.[payload.config?.admin?.user]?.config
    if (!collection?.hooks?.afterAuthEvent?.length) return
    const entry = (collection.auth?.strategies || []).find(({ name }) => name === 'oidc')
    const strategy: any =
      typeof entry?.strategy === 'function' ? entry.strategy(payload) : entry?.strategy
    const user = await strategy?.userForToken?.(token)
    // undefined: the provider didn't answer, so nobody is logged in yet
    if (user === undefined) return
    // Its own request object: the user must not end up on the Express request.
    const hookReq = Object.assign(Object.create(req), { context: {}, payload, user })
    await runAuthEventHooks({
      collection,
      event: user ? 'login' : 'loginFailed',
      method: 'oidc',
      ...(user ? {} : { reason: 'not-allowed' }),
      req: hookReq,
      user,
    })
  } catch (err) {
    logger.error(`The login could not be reported: ${forLog(err?.message || err)}`)
  }
}

/**
 * Mounts the login route (`<redirect URI>/../login`) and the callback route
 * (the redirect URI path) on the Express app. The login route starts an
 * authorization-code flow with PKCE and a state bound to a signed cookie; the
 * callback exchanges the code and stores the access token in an httpOnly
 * cookie that `OIDCStrategy` reads.
 */
export const OIDCRoutes = (
  app: Express,
  loggerOptions?: pino.LoggerOptions,
  options: OIDCRoutesOptions = {},
) => {
  const logger = pino({
    level: readEnv('LOG_LEVEL') || 'info',
    name: 'oidc-routes',
    ...loggerOptions,
  })
  const baseSettings = (): OIDCSettings => {
    const fromEnv = readSettings(process.env, logger)
    const overrides = Object.fromEntries(
      Object.entries(options).filter(([key, value]) => key !== 'secret' && value !== undefined),
    )
    return { ...fromEnv, ...overrides }
  }
  const initial = baseSettings()
  if (!initial.redirectUri) {
    throw new Error('OIDCRoutes needs a redirect URI (MZINGA_PUBLIC_OIDC_REDIRECT_URI)')
  }
  const redirectURL = new URL(initial.redirectUri)
  const loginURL = new URL(loginUrlFor(redirectURL.toString()))
  const cookieName = initial.cookieName
  const txCookieName = `${cookieName}_tx`
  const cookieBase: CookieOptions = {
    domain: initial.cookieDomain,
    httpOnly: true,
    path: '/',
    sameSite: initial.cookieSameSite,
    secure: initial.cookieSecure,
  }
  // The transaction cookie must survive the top-level redirect back from the
  // provider, which "strict" would drop.
  const txCookieOptions: CookieOptions = {
    ...cookieBase,
    maxAge: LOGIN_TRANSACTION_TTL_MS,
    sameSite: 'lax',
  }
  const getSecret = (): string | undefined => options.secret || payload?.secret

  const resolveSettings = async (): Promise<OIDCSettings | undefined> => {
    try {
      return await withDiscovery(baseSettings())
    } catch (err) {
      logger.error(`OIDC discovery failed: ${forLog(err?.message || err)}`)
      return undefined
    }
  }

  app.get(loginURL.pathname, async (req: Request, res: Response) => {
    const settings = await resolveSettings()
    const secret = getSecret()
    if (!settings?.authorizeEndpoint || !settings.clientID || !secret) {
      logger.error(
        'Login is not configured: the authorize endpoint, client ID or secret is missing',
      )
      sendLoginError(res, 500, 'Login is not available.')
      return
    }
    const tx = createLoginTransaction(safeReturnTo(req.query?.returnTo))
    const url = new URL(settings.authorizeEndpoint)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('response_mode', 'query')
    url.searchParams.set('client_id', settings.clientID)
    url.searchParams.set('redirect_uri', redirectURL.toString())
    url.searchParams.set('scope', loginScope(settings))
    url.searchParams.set('state', tx.state)
    url.searchParams.set('code_challenge', codeChallengeFor(tx.verifier))
    url.searchParams.set('code_challenge_method', 'S256')
    res.cookie(txCookieName, serializeLoginTransaction(tx, secret), txCookieOptions)
    res.set('Cache-Control', 'no-store')
    res.redirect(302, url.toString())
  })

  app.get(redirectURL.pathname, async (req: Request, res: Response) => {
    const { code, error, state } = req.query
    const secret = getSecret()
    const tx = secret ? parseLoginTransaction(readCookie(req, txCookieName), secret) : undefined
    res.clearCookie(txCookieName, { ...txCookieOptions, maxAge: undefined })
    if (error) {
      logger.error(
        `The identity provider returned an error: ${forLog(error)} (${forLog(req.query.error_description)})`,
      )
      sendLoginError(res, 400, 'Login failed. Go back and try again.')
      return
    }
    if (!tx || !stateMatches(tx.state, state)) {
      logger.warn('Login callback with a missing, expired or mismatched state')
      sendLoginError(
        res,
        400,
        'Login failed: the login session expired or is invalid. Go back and try again.',
      )
      return
    }
    if (typeof code !== 'string' || !code) {
      sendLoginError(res, 400, 'Login failed. Go back and try again.')
      return
    }
    const settings = await resolveSettings()
    if (!settings?.tokenEndpoint) {
      logger.error('Login is not configured: the token endpoint is missing')
      sendLoginError(res, 500, 'Login is not available.')
      return
    }
    const body = new URLSearchParams({
      client_id: settings.clientID || '',
      code,
      code_verifier: tx.verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectURL.toString(),
    })
    let json: any
    try {
      logger.debug(`Fetching ${settings.tokenEndpoint}`)
      const response = await fetch(settings.tokenEndpoint, {
        body: body.toString(),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        method: 'POST',
      })
      json = await response.json()
    } catch (err) {
      logger.error(`Token request failed: ${forLog(err?.message || err)}`)
      sendLoginError(res, 502, 'Login failed. Try again later.')
      return
    }
    if (json?.error || !json?.access_token) {
      logger.error(
        `Token request refused: ${forLog(json?.error)} (${forLog(json?.error_description)})`,
      )
      sendLoginError(res, 400, 'Login failed. Go back and try again.')
      return
    }
    const maxAge = Number(json.expires_in) > 0 ? Number(json.expires_in) * 1000 : undefined
    logger.debug(`Setting "${cookieName}" cookie (maxAge: ${maxAge}, domain: ${cookieBase.domain})`)
    res.cookie(cookieName, json.access_token, { ...cookieBase, maxAge })
    await reportLogin(req, json.access_token, logger)
    res.set('Cache-Control', 'no-store')
    res.redirect(302, tx.returnTo)
  })
}

/** @deprecated Use `OIDCRoutes`. Will be removed in Mzinga 3.0. */
export const ZitadelRoutes = OIDCRoutes

/** @deprecated Use `OIDCRoutesOptions`. Will be removed in Mzinga 3.0. */
export type ZitadelRoutesOptions = OIDCRoutesOptions
