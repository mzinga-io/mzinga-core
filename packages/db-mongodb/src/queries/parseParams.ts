/* eslint-disable no-restricted-syntax */
/* eslint-disable no-await-in-loop */
import type { QueryFilter } from 'mongoose'
import type { Payload } from 'mzinga'
import type { Field, Operator, Where } from 'mzinga/types'

import { validOperators } from 'mzinga/types'

import { buildAndOrConditions } from './buildAndOrConditions'
import { buildSearchParam } from './buildSearchParams'

/**
 * One query in which every condition counts. Conditions stay side by side as
 * long as they use different keys; two on the same path, or two lists such as
 * `$or`, would replace each other there and are joined with `$and`.
 */
const joinConditions = (conditions: Record<string, unknown>[]): QueryFilter<any> => {
  const keys = conditions.flatMap((condition) => Object.keys(condition))
  return new Set(keys).size === keys.length
    ? Object.assign({}, ...conditions)
    : { $and: conditions }
}

export async function parseParams({
  collectionSlug,
  fields,
  globalSlug,
  locale,
  payload,
  where,
}: {
  collectionSlug?: string
  fields: Field[]
  globalSlug?: string
  locale: string
  payload: Payload
  where: Where
}): Promise<Record<string, unknown>> {
  const conditions: Record<string, unknown>[] = []

  if (typeof where === 'object') {
    // We need to determine if the whereKey is an AND, OR, or a schema path
    for (const relationOrPath of Object.keys(where)) {
      const condition = where[relationOrPath]
      let conditionOperator: '$and' | '$or'
      if (relationOrPath.toLowerCase() === 'and') {
        conditionOperator = '$and'
      } else if (relationOrPath.toLowerCase() === 'or') {
        conditionOperator = '$or'
      }
      if (Array.isArray(condition)) {
        const builtConditions = await buildAndOrConditions({
          collectionSlug,
          fields,
          globalSlug,
          locale,
          payload,
          where: condition,
        })
        if (builtConditions.length > 0) conditions.push({ [conditionOperator]: builtConditions })
      } else {
        // It's a path - and there can be multiple comparisons on a single path.
        // For example - title like 'test' and title not equal to 'tester'
        // So we need to loop on keys again here to handle each operator independently
        const pathOperators = where[relationOrPath]
        if (typeof pathOperators === 'object') {
          for (const operator of Object.keys(pathOperators)) {
            if (validOperators.includes(operator as Operator)) {
              const searchParam = await buildSearchParam({
                collectionSlug,
                fields,
                globalSlug,
                incomingPath: relationOrPath,
                locale,
                operator,
                payload,
                val: pathOperators[operator],
              })

              if (searchParam?.value && searchParam?.path) {
                conditions.push({ [searchParam.path]: searchParam.value })
              } else if (searchParam?.value && typeof searchParam.value === 'object') {
                conditions.push(searchParam.value as Record<string, unknown>)
              }
            }
          }
        }
      }
    }
  }

  return joinConditions(conditions)
}
