import type { CookieOptions, Response } from 'express'

import jwt from 'jsonwebtoken'

import type { TypedCollections } from '../..'
import type { Collection } from '../../collections/config/types'
import type { MzingaRequest } from '../../express/types'
import type { TransactionToken } from '../../utilities/initTransaction'
import type { User } from '../types'

import { buildAfterOperation } from '../../collections/operations/utils'
import { AuthenticationError, LockedAuth, ValidationError } from '../../errors'
import { afterRead } from '../../fields/hooks/afterRead'
import { commitTransaction } from '../../utilities/commitTransaction'
import getCookieExpiration from '../../utilities/getCookieExpiration'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'
import sanitizeInternalFields from '../../utilities/sanitizeInternalFields'
import isLocked from '../isLocked'
import { runAuthEventHooks } from '../runAuthEventHooks'
import { authenticateLocalStrategy } from '../strategies/local/authenticate'
import { incrementLoginAttempts } from '../strategies/local/incrementLoginAttempts'
import { resetLoginAttempts } from '../strategies/local/resetLoginAttempts'
import { getFieldsToSign } from './getFieldsToSign'

export type Result = {
  exp?: number
  token?: string
  user?: User
}

export type Arguments = {
  collection: Collection
  data: {
    email: string
    password: string
  }
  depth?: number
  overrideAccess?: boolean
  req: MzingaRequest
  res?: Response
  showHiddenFields?: boolean
}

async function login<TSlug extends keyof TypedCollections>(
  incomingArgs: Arguments,
): Promise<{ user: TypedCollections[TSlug] } & Result> {
  let args = incomingArgs

  let shouldCommit: TransactionToken | false = false
  let failure: undefined | { reason: string; user?: any }
  try {
    shouldCommit = await initTransaction(args.req)

    // /////////////////////////////////////
    // beforeOperation - Collection
    // /////////////////////////////////////

    await args.collection.config.hooks.beforeOperation.reduce(async (priorHook, hook) => {
      await priorHook

      args =
        (await hook({
          args,
          collection: args.collection?.config,
          context: args.req.context,
          operation: 'login',
          req: args.req,
        })) || args
    }, Promise.resolve())

    const {
      collection: { config: collectionConfig },
      data,
      depth,
      overrideAccess,
      req,
      req: {
        fallbackLocale,
        locale,
        payload,
        payload: { config, secret },
      },
      showHiddenFields,
    } = args

    // /////////////////////////////////////
    // Login
    // /////////////////////////////////////

    const { email: unsanitizedEmail, password } = data

    if (typeof unsanitizedEmail !== 'string' || unsanitizedEmail.trim() === '') {
      throw new ValidationError([{ field: 'email', message: req.i18n.t('validation:required') }])
    }
    if (typeof password !== 'string' || password.trim() === '') {
      throw new ValidationError([{ field: 'password', message: req.i18n.t('validation:required') }])
    }

    const email = unsanitizedEmail ? unsanitizedEmail.toLowerCase().trim() : null

    let user = await payload.db.findOne<any>({
      collection: collectionConfig.slug,
      req,
      where: { email: { equals: email.toLowerCase() } },
    })

    if (!user || (args.collection.config.auth.verify && user._verified === false)) {
      failure = { reason: user ? 'unverified' : 'unknown-account', user }
      throw new AuthenticationError(req.t)
    }

    if (user && isLocked(new Date(user.lockUntil).getTime())) {
      failure = { reason: 'locked', user }
      throw new LockedAuth(req.t)
    }

    const authResult = await authenticateLocalStrategy({ doc: user, password })

    user = sanitizeInternalFields(user)

    const maxLoginAttemptsEnabled = args.collection.config.auth.maxLoginAttempts > 0

    if (!authResult) {
      failure = { reason: 'wrong-password', user }

      // First, so that the failed attempt is kept even though the login fails, and is counted on
      // its own. The token is spent: the kill in `catch` and the commit in `finally` do nothing more.
      if (shouldCommit) await commitTransaction(req, shouldCommit)

      if (maxLoginAttemptsEnabled) {
        await incrementLoginAttempts({
          collection: collectionConfig,
          doc: user,
          payload: req.payload,
          req,
        })
      }

      throw new AuthenticationError(req.t)
    }

    const account = user

    const fieldsToSign = getFieldsToSign({
      collectionConfig,
      email,
      user,
    })

    await collectionConfig.hooks.beforeLogin.reduce(async (priorHook, hook) => {
      await priorHook

      user =
        (await hook({
          collection: args.collection?.config,
          context: args.req.context,
          req: args.req,
          user,
        })) || user
    }, Promise.resolve())

    const token = jwt.sign(fieldsToSign, secret, {
      expiresIn: collectionConfig.auth.tokenExpiration,
    })

    if (args.res) {
      const cookieOptions: CookieOptions = {
        domain: undefined,
        expires: getCookieExpiration(collectionConfig.auth.tokenExpiration),
        httpOnly: true,
        path: '/',
        sameSite: collectionConfig.auth.cookies.sameSite,
        secure: collectionConfig.auth.cookies.secure,
      }

      if (collectionConfig.auth.cookies.domain)
        cookieOptions.domain = collectionConfig.auth.cookies.domain

      args.res.cookie(`${config.cookiePrefix}-token`, token, cookieOptions)
    }

    req.user = user

    // /////////////////////////////////////
    // afterLogin - Collection
    // /////////////////////////////////////

    await collectionConfig.hooks.afterLogin.reduce(async (priorHook, hook) => {
      await priorHook

      user =
        (await hook({
          collection: args.collection?.config,
          context: args.req.context,
          req: args.req,
          token,
          user,
        })) || user
    }, Promise.resolve())

    // /////////////////////////////////////
    // afterAuthEvent - Collection
    // /////////////////////////////////////

    await runAuthEventHooks({ collection: collectionConfig, event: 'login', req, user })

    // /////////////////////////////////////
    // afterRead - Fields
    // /////////////////////////////////////

    user = await afterRead({
      collection: collectionConfig,
      context: req.context,
      depth,
      doc: user,
      draft: undefined,
      fallbackLocale,
      global: null,
      locale,
      overrideAccess,
      req,
      showHiddenFields,
    })

    // /////////////////////////////////////
    // afterRead - Collection
    // /////////////////////////////////////

    await collectionConfig.hooks.afterRead.reduce(async (priorHook, hook) => {
      await priorHook

      user =
        (await hook({
          collection: args.collection?.config,
          context: req.context,
          doc: user,
          req,
        })) || user
    }, Promise.resolve())

    // /////////////////////////////////////
    // afterRead - Collection
    // /////////////////////////////////////

    await collectionConfig.hooks.afterRead.reduce(async (priorHook, hook) => {
      await priorHook

      user =
        (await hook({
          collection: args.collection?.config,
          context: req.context,
          doc: user,
          req,
        })) || user
    }, Promise.resolve())

    let result: { user: TypedCollections[TSlug] } & Result = {
      exp: (jwt.decode(token) as jwt.JwtPayload).exp,
      token,
      user,
    }

    // /////////////////////////////////////
    // afterOperation - Collection
    // /////////////////////////////////////

    result = await buildAfterOperation<TypedCollections[TSlug]>({
      args,
      collection: args.collection?.config,
      operation: 'login',
      result,
    })

    if (collectionConfig.auth.removeTokenFromResponses) {
      delete result.token
    }

    // /////////////////////////////////////
    // Start counting again
    // /////////////////////////////////////

    if (maxLoginAttemptsEnabled) {
      // After the commit: several logins of one person at once would write the same record in
      // their transactions, and only one of them could.
      if (shouldCommit) await commitTransaction(req, shouldCommit)
      try {
        await resetLoginAttempts({
          collection: collectionConfig,
          doc: account,
          payload: req.payload,
          req,
        })
      } catch (resetError: unknown) {
        // Still in a caller's transaction: that one can no longer be committed
        if (req.transactionID) throw resetError
        payload.logger.error({
          err: resetError,
          msg: 'The failed attempts were not set back to 0 after a login',
        })
      }
    }

    // /////////////////////////////////////
    // Return results
    // /////////////////////////////////////

    return result
  } catch (error: unknown) {
    await killTransaction(args.req, shouldCommit, error)
    if (failure) {
      // After the rollback, so that what a hook writes stays. The caller gets the login error
      // whatever happens in a hook.
      try {
        await runAuthEventHooks({
          collection: args.collection.config,
          event: 'loginFailed',
          reason: failure.reason,
          req: args.req,
          user: failure.user,
        })
      } catch (hookError: unknown) {
        args.req.payload.logger.error({
          err: hookError,
          msg: 'An afterAuthEvent hook failed after a failed login',
        })
      }
    }
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(args.req, shouldCommit)
  }
}

export default login
