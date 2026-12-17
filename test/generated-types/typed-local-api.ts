/**
 * Type-level test: a project that augments `GeneratedTypes` (as the generated `payload-types.ts`
 * does) gets a strongly typed Local API, and can augment `RequestContext`.
 * Checked by `pnpm test:types` with TypeScript 7 (`tsc`) and the TypeScript 6 API (`tsc6`);
 * nothing here runs.
 */
import type { Payload, RequestContext, TypedCollections, TypedGlobals } from 'mzinga'

import type { Post, Setting } from './payload-types'

declare module 'mzinga' {
  export interface RequestContext {
    tenant?: { id: string }
  }
}

type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
const assertType = <T extends true>(): T => undefined as T

declare const payload: Payload

export async function typedLocalAPI(): Promise<void> {
  assertType<
    Equals<keyof TypedCollections, 'payload-migrations' | 'payload-preferences' | 'posts' | 'users'>
  >()
  assertType<Equals<keyof TypedGlobals, 'settings'>>()

  const found = await payload.find({ collection: 'posts' })
  assertType<Equals<(typeof found.docs)[number], Post>>()

  const byID = await payload.findByID({ id: 'abc', collection: 'posts' })
  assertType<Equals<typeof byID, Post>>()

  const created = await payload.create({ collection: 'posts', data: { title: 'Hello' } })
  assertType<Equals<typeof created, Post>>()

  const updated = await payload.update({ id: 'abc', collection: 'posts', data: { title: 'Hi' } })
  assertType<Equals<typeof updated, Post>>()

  const updatedMany = await payload.update({
    collection: 'posts',
    data: { status: 'published' },
    where: { title: { equals: 'Hi' } },
  })
  assertType<Equals<(typeof updatedMany.docs)[number], Post>>()

  const deleted = await payload.delete({ id: 'abc', collection: 'posts' })
  assertType<Equals<typeof deleted, Post>>()

  const settings = await payload.findGlobal({ slug: 'settings' })
  assertType<Equals<typeof settings, Setting>>()

  const updatedSettings = await payload.updateGlobal({ slug: 'settings', data: { siteName: 'x' } })
  assertType<Equals<typeof updatedSettings, Setting>>()

  // @ts-expect-error unknown collection slug
  await payload.find({ collection: 'unknown' })

  // @ts-expect-error unknown collection slug
  await payload.findByID({ id: 'abc', collection: 'unknown' })

  // @ts-expect-error unknown global slug
  await payload.findGlobal({ slug: 'unknown' })

  // @ts-expect-error `title` is a string
  await payload.create({ collection: 'posts', data: { title: 42 } })

  // @ts-expect-error `nope` is not a field of posts
  byID.nope

  await payload.find({ collection: 'posts', context: { tenant: { id: 't1' } } })

  // @ts-expect-error `tenant.id` is a string
  await payload.find({ collection: 'posts', context: { tenant: { id: 1 } } })

  assertType<Equals<RequestContext['tenant'], { id: string }>>()
}
