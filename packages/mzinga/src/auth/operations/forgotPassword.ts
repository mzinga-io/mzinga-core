import crypto from 'crypto'

import type { Collection } from '../../collections/config/types'
import type { MzingaRequest } from '../../express/types'
import type { TransactionToken } from '../../utilities/initTransaction'

import { buildAfterOperation } from '../../collections/operations/utils'
import { APIError } from '../../errors'
import { commitTransaction } from '../../utilities/commitTransaction'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'
import { runAuthEventHooks } from '../runAuthEventHooks'

export type Arguments = {
  collection: Collection
  data: {
    [key: string]: unknown
    email: string
  }
  disableEmail?: boolean
  expiration?: number
  req: MzingaRequest
}

export type Result = string

async function forgotPassword(incomingArgs: Arguments): Promise<null | string> {
  if (!Object.prototype.hasOwnProperty.call(incomingArgs.data, 'email')) {
    throw new APIError('Missing email.', 400)
  }

  let args = incomingArgs

  let shouldCommit: TransactionToken | false = false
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
          operation: 'forgotPassword',
          req: args.req,
        })) || args
    }, Promise.resolve())

    const {
      collection: { config: collectionConfig },
      data,
      disableEmail,
      expiration,
      req: {
        payload: { config, emailOptions, sendEmail: email },
        payload,
        t,
      },
      req,
    } = args

    // /////////////////////////////////////
    // Forget password
    // /////////////////////////////////////

    let token: Buffer | string = crypto.randomBytes(20)
    token = token.toString('hex')

    type UserDoc = {
      id: number | string
      resetPasswordExpiration?: string
      resetPasswordToken?: string
    }

    if (!data.email) {
      throw new APIError('Missing email.')
    }

    let user = await payload.db.findOne<UserDoc>({
      collection: collectionConfig.slug,
      req,
      where: { email: { equals: data.email.toLowerCase() } },
    })

    if (!user) return null

    // Only the fields of the reset: `user` has the values as they are stored
    user = await payload.update({
      id: user.id,
      collection: collectionConfig.slug,
      data: {
        resetPasswordExpiration: new Date(expiration || Date.now() + 3600000).toISOString(), // 1 hour
        resetPasswordToken: token,
      },
      req,
    })

    if (!disableEmail) {
      const serverURL =
        config.serverURL !== null && config.serverURL !== ''
          ? config.serverURL
          : `${req.protocol}://${req.get('host')}`

      let html = `${t('authentication:youAreReceivingResetPassword')}
    <a href="${serverURL}${config.routes.admin}/reset/${token}">
     ${serverURL}${config.routes.admin}/reset/${token}
    </a>
    ${t('authentication:youDidNotRequestPassword')}`

      if (typeof collectionConfig.auth.forgotPassword.generateEmailHTML === 'function') {
        html = await collectionConfig.auth.forgotPassword.generateEmailHTML({
          req,
          token,
          user,
        })
      }

      let subject = t('authentication:resetYourPassword')

      if (typeof collectionConfig.auth.forgotPassword.generateEmailSubject === 'function') {
        subject = await collectionConfig.auth.forgotPassword.generateEmailSubject({
          req,
          token,
          user,
        })
      }

      // eslint-disable-next-line @typescript-eslint/no-floating-promises
      email({
        from: `"${emailOptions.fromName}" <${emailOptions.fromAddress}>`,
        html,
        subject,
        to: data.email,
      })
    }

    // /////////////////////////////////////
    // afterForgotPassword - Collection
    // /////////////////////////////////////

    await collectionConfig.hooks.afterForgotPassword.reduce(async (priorHook, hook) => {
      await priorHook
      await hook({ args, collection: args.collection?.config, context: req.context })
    }, Promise.resolve())

    // /////////////////////////////////////
    // afterAuthEvent - Collection
    // /////////////////////////////////////

    await runAuthEventHooks({
      collection: collectionConfig,
      event: 'passwordResetRequested',
      req,
      user,
    })

    // /////////////////////////////////////
    // afterOperation - Collection
    // /////////////////////////////////////

    token = await buildAfterOperation({
      args,
      collection: args.collection?.config,
      operation: 'forgotPassword',
      result: token,
    })

    return token
  } catch (error: unknown) {
    await killTransaction(args.req, shouldCommit, error)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(args.req, shouldCommit)
  }
}

export default forgotPassword
