import Stripe from 'stripe'

const clients = new Map<string, Stripe>()

/**
 * Returns a Stripe client for the secret key, falling back to `STRIPE_SECRET_KEY`.
 * Created on first use: the Stripe SDK throws when it is constructed without a key.
 */
export const getStripe = (stripeSecretKey?: string): Stripe => {
  const key = stripeSecretKey || process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('The Stripe plugin needs a `stripeSecretKey`.')

  let client = clients.get(key)
  if (!client) {
    client = new Stripe(key, {
      appInfo: {
        name: 'Mzinga Stripe Plugin',
        url: 'https://mzinga.io',
      },
    })
    clients.set(key, client)
  }
  return client
}
