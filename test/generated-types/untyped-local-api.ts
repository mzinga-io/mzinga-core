/**
 * Type-level test: without the `GeneratedTypes` augmentation the Local API stays loosely typed.
 * Compiled on its own (tsconfig.untyped.json), without `payload-types.ts`.
 */
import type { Payload, RequestContext } from 'mzinga'
import type { TypeWithID } from 'mzinga/types'

type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
const assertType = <T extends true>(): T => undefined as T

declare const payload: Payload

export async function untypedLocalAPI(): Promise<void> {
  const found = await payload.find({ collection: 'anything' })
  assertType<Equals<(typeof found.docs)[number], Record<string, unknown> & TypeWithID>>()

  const doc = await payload.findByID({ id: 'abc', collection: 'whatever' })
  assertType<Equals<typeof doc.id, number | string>>()

  const global = await payload.findGlobal({ slug: 'any-global' })
  assertType<Equals<typeof global.anyField, unknown>>()

  assertType<Equals<RequestContext['anything'], unknown>>()
}
