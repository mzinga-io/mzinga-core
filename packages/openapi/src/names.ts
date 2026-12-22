import type { SanitizedConfig } from 'mzinga/config'
import type { SanitizedCollectionConfig, SanitizedGlobalConfig } from 'mzinga/types'

import { formatNames } from 'mzinga/utilities'

export type Entity = SanitizedCollectionConfig | SanitizedGlobalConfig

/** Names of the schemas this package adds itself. */
const RESERVED = ['Error', 'Where']
const SUFFIXES = ['', 'CreateInput', 'UpdateInput', 'Page', 'Version', 'VersionPage', 'BulkResult']

const clean = (value: string): string => value.replace(/\W/g, '') || 'Entity'

/**
 * One schema name per collection and global, the same for every caller: worked out on the whole
 * configuration, not on what the caller sees.
 */
export const getSchemaNames = (config: SanitizedConfig): Map<Entity, string> => {
  const taken = new Set(RESERVED)
  const names = new Map<Entity, string>()

  for (const entity of [...config.collections, ...config.globals]) {
    // As in the generated TypeScript types.
    const { plural, singular } = formatNames(entity.slug)
    const candidates = [entity.typescript?.interface, singular, plural].filter(Boolean).map(clean)
    for (let i = 2; i < 100; i += 1) candidates.push(`${clean(singular)}${i}`)

    const isFree = (candidate: string) =>
      SUFFIXES.every((suffix) => !taken.has(`${candidate}${suffix}`))
    const name = candidates.find(isFree) ?? clean(entity.slug)
    SUFFIXES.forEach((suffix) => taken.add(`${name}${suffix}`))
    names.set(entity, name)
  }

  return names
}
