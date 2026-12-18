import type Stripe from 'stripe'

import { findStripeMethod, stripeProxy } from './stripeProxy'

const create = jest.fn(function (this: { name: string }, params: unknown) {
  return Promise.resolve({ params, resource: this.name })
})
const fakeStripe = {
  billingPortal: { sessions: { create, name: 'billingPortal.sessions' } },
  customers: { create, name: 'customers' },
}

jest.mock('./getStripe', () => ({ getStripe: () => fakeStripe }))

describe('stripeProxy', () => {
  beforeEach(() => create.mockClear())

  it('calls the requested method, bound to its resource', async () => {
    const result = await stripeProxy({
      stripeArgs: [{ email: 'a@example.test' }],
      stripeMethod: 'customers.create',
      stripeSecretKey: 'sk_test_x',
    })
    expect(result).toStrictEqual({
      data: { params: { email: 'a@example.test' }, resource: 'customers' },
      status: 200,
    })
  })

  it('resolves nested resources', async () => {
    const result = await stripeProxy({
      stripeArgs: [{}],
      stripeMethod: 'billingPortal.sessions.create',
      stripeSecretKey: 'sk_test_x',
    })
    expect(result.data.resource).toBe('billingPortal.sessions')
  })

  it('rejects methods that are not part of the client', async () => {
    await expect(
      stripeProxy({ stripeArgs: [], stripeMethod: 'customers.nope', stripeSecretKey: 'k' }),
    ).rejects.toThrow("'customers.nope' is not a part of the Stripe API")
  })
})

describe('findStripeMethod', () => {
  it('only follows plain property names', () => {
    const stripe = fakeStripe as unknown as Stripe
    expect(findStripeMethod(stripe, 'customers.constructor')).toBeUndefined()
    expect(findStripeMethod(stripe, 'customers.__proto__.toString')).toBeUndefined()
    expect(findStripeMethod(stripe, 'customers..create')).toBeUndefined()
    expect(findStripeMethod(stripe, 'customers.name')).toBeUndefined()
    expect(typeof findStripeMethod(stripe, 'customers.create')).toBe('function')
  })
})
