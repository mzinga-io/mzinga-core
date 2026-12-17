import type { Response } from 'express'
import type { MarkOptional } from 'ts-essentials'

import type { GeneratedTypes } from '../..'
import type { Collection } from '../../collections/config/types'
import type { MzingaRequest } from '../../express/types'
import type { TransactionToken } from '../../utilities/initTransaction'

import { Forbidden } from '../../errors'
import { commitTransaction } from '../../utilities/commitTransaction'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'

export type Arguments<T extends { [field: number | string | symbol]: unknown }> = {
  collection: Collection
  data: {
    email: string
    password: string
  } & MarkOptional<T, 'createdAt' | 'id' | 'sizes' | 'updatedAt'>
  req: MzingaRequest
  res: Response
}

export type Result<T> = {
  message: string
  user: T
}

async function registerFirstUser<TSlug extends keyof GeneratedTypes['collections']>(
  args: Arguments<GeneratedTypes['collections'][TSlug]>,
): Promise<Result<GeneratedTypes['collections'][TSlug]>> {
  const {
    collection: {
      config,
      config: {
        slug,
        auth: { verify },
      },
    },
    data,
    req,
    req: { payload },
  } = args

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await initTransaction(req)

    const doc = await payload.db.findOne({
      collection: config.slug,
      req,
    })

    if (doc) throw new Forbidden(req.t)

    // /////////////////////////////////////
    // Register first user
    // /////////////////////////////////////

    const result = await payload.create<TSlug>({
      collection: slug as TSlug,
      data,
      overrideAccess: true,
      req,
    })

    // auto-verify (if applicable)
    if (verify) {
      await payload.update({
        id: result.id,
        collection: slug,
        data: {
          _verified: true,
        },
        req,
      })
    }

    // /////////////////////////////////////
    // Log in new user
    // /////////////////////////////////////

    const { token } = await payload.login({
      ...args,
      collection: slug,
      req,
    })

    const resultToReturn = {
      ...result,
      token,
    }

    return {
      message: 'Registered and logged in successfully. Welcome!',
      user: resultToReturn,
    }
  } catch (error: unknown) {
    await killTransaction(req, shouldCommit, error)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}

export default registerFirstUser
