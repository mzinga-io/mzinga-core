/** Compiled by `pnpm test:types`: what the generated types must accept and refuse. */
import type { Collections, Globals } from './mzinga-types'

import { createClient } from '../../packages/sdk/src'

const client = createClient<Collections, Globals>({ url: 'https://tenant.example.com' })

export const accepted = async (): Promise<string> => {
  const { docs } = await client.find('posts', {
    where: { or: [{ title: { equals: 'a' } }, { 'seo.heading': { like: 'b' } }] },
  })
  const status: 'closed' | 'open' | null | undefined = docs[0].status
  await client.create('posts', { cover: 'id', title: 'Title' })
  await client.update('posts', docs[0].id, { status: 'open' })
  await client.upsert('posts', [{ anyField: 1, sku: 'a' }])
  await client.login('users', { email: 'a', password: 'b' })
  const settings = await client.getGlobal('settings')
  return `${status} ${settings.siteName}`
}

export const refused = async (): Promise<void> => {
  // @ts-expect-error unknown collection
  await client.find('missing')
  // @ts-expect-error unknown field
  await client.find('posts', { where: { titel: { equals: 'a' } } })
  // @ts-expect-error unknown operator
  await client.find('posts', { where: { title: { is: 'a' } } })
  // @ts-expect-error required field
  await client.create('posts', { status: 'open' })
  // @ts-expect-error not an option
  await client.update('posts', 'id', { status: 'other' })
  // @ts-expect-error not a collection with versions
  await client.findVersions('media')
  // @ts-expect-error not a login collection
  await client.login('posts', { email: 'a', password: 'b' })
  // @ts-expect-error external ID
  await client.upsert('posts', [{ title: 'a' }])
}

/** Without generated types everything is allowed. */
export const untyped = async (): Promise<unknown> => {
  const open = createClient({ url: 'https://tenant.example.com' })
  const { docs } = await open.find('anything', {
    where: { and: [{ field: { equals: 1 } }], other: { exists: true } },
  })
  await open.create('anything', { any: 'field' })
  await open.updateGlobal('any', { field: 1 })
  return docs[0].field
}
