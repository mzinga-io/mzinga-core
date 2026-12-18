import type Stripe from 'stripe'

import type { StripeProxy } from '../types'

import { getStripe } from './getStripe'

const BLOCKED_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])

/**
 * Resolves a dotted Stripe method (`customers.create`,
 * `billingPortal.sessions.create`) on the client, bound to its resource:
 * Stripe methods use `this`. Returns undefined when the path doesn't lead to
 * a function.
 */
export const findStripeMethod = (
  stripe: Stripe,
  stripeMethod: string,
): ((...args: unknown[]) => Promise<unknown>) | undefined => {
  const segments = stripeMethod.split('.')
  if (segments.some((segment) => !segment || BLOCKED_SEGMENTS.has(segment))) return undefined
  const name = segments.pop()
  const resource = segments.reduce<unknown>(
    (target, segment) =>
      target !== null && typeof target === 'object'
        ? (target as Record<string, unknown>)[segment]
        : undefined,
    stripe,
  )
  if (resource === null || typeof resource !== 'object') return undefined
  const method = (resource as Record<string, unknown>)[name]
  return typeof method === 'function' ? method.bind(resource) : undefined
}

export const stripeProxy: StripeProxy = async ({ stripeArgs, stripeMethod, stripeSecretKey }) => {
  const stripe = getStripe(stripeSecretKey)

  if (typeof stripeMethod === 'string') {
    const foundMethod = findStripeMethod(stripe, stripeMethod)

    if (typeof foundMethod === 'function') {
      if (Array.isArray(stripeArgs)) {
        try {
          const stripeResponse = await foundMethod(...stripeArgs)
          return {
            data: stripeResponse,
            status: 200,
          }
        } catch (error: unknown) {
          return {
            message: `A Stripe API error has occurred: ${error}`,
            status: 404,
          }
        }
      } else {
        throw new Error(`Argument 'stripeArgs' must be an array.`)
      }
    } else {
      throw Error(
        `The provided Stripe method of '${stripeMethod}' is not a part of the Stripe API.`,
      )
    }
  } else {
    throw Error('You must provide a Stripe method to call.')
  }
}
