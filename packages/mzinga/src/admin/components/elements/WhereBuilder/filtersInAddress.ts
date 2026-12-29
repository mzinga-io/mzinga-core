import type { Where } from '../../../../types'

import { transformWhereQuery } from './transformWhereQuery'
import validateWhereQuery from './validateWhereQuery'

type Filters = {
  /** What the filter builder shows: groups with "or" between them, "and" inside each. */
  conditions: Where[]
  /** The rest of the query, which the builder can't show. It stays as it is. */
  kept?: Where
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** One entry for each field and operator: the builder shows only the first of each. */
const splitCondition = (condition: unknown): unknown[] =>
  isObject(condition)
    ? Object.entries(condition).flatMap(([field, value]) =>
        isObject(value) && Object.keys(value).length > 1
          ? Object.entries(value).map(([operator, operand]) => ({
              [field]: { [operator]: operand },
            }))
          : [{ [field]: value }],
      )
    : [condition]

const readConditions = (where: unknown): undefined | Where[] => {
  const { or } = transformWhereQuery(where)
  if (!Array.isArray(or)) return undefined

  const groups = {
    or: or.map((group) =>
      isObject(group) && Array.isArray(group.and) && Object.keys(group).length === 1
        ? { and: group.and.flatMap(splitCondition) }
        : group,
    ),
  }
  // A group with something next to its "and" can't be shown.
  return groups.or.every((group) => isObject(group) && Object.keys(group).length === 1) &&
    validateWhereQuery(groups)
    ? groups.or
    : undefined
}

/** Reads the query of a list, so that nothing in it gets lost when a filter is added. */
export const readFilters = (where: unknown): Filters => {
  if (!isObject(where) || Object.keys(where).length === 0) return { conditions: [] }

  const { or, ...rest } = where
  if (or !== undefined && Object.keys(rest).length > 0) {
    const conditions = readConditions({ or })
    return conditions ? { conditions, kept: rest } : { conditions: [], kept: where }
  }
  // Fields next to "and" have to be true as well.
  const { and, ...fields } = where
  const conditions = readConditions(
    Array.isArray(and) && Object.keys(fields).length > 0 ? { and: [...and, fields] } : where,
  )
  return conditions ? { conditions } : { conditions: [], kept: where }
}

/** Without the values that aren't filled in yet. */
export const withoutEmptyValues = (conditions: Where[]): Where[] =>
  conditions.map((group) => ({
    and: (group.and || []).map((condition) =>
      Object.fromEntries(
        Object.entries(condition).map(([field, value]) => [
          field,
          Object.fromEntries(
            Object.entries(value).map(([operator, operand]) => [operator, operand || undefined]),
          ),
        ]),
      ),
    ),
  }))

/** The query for these filters; undefined when there is nothing to filter by. */
export const writeFilters = ({ conditions, kept }: Filters): undefined | Where => {
  if (!conditions.length) return kept
  if (!kept) return { or: conditions }
  // Everything at the top level has to be true.
  return 'or' in kept ? { and: [kept], or: conditions } : { ...kept, or: conditions }
}
