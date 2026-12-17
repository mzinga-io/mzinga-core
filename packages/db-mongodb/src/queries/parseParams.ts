/* eslint-disable no-restricted-syntax */
/* eslint-disable no-await-in-loop */
import type { QueryFilter } from 'mongoose'
import type { Payload } from 'mzinga'
import type { Field, Operator, Where } from 'mzinga/types'

import deepmerge from 'deepmerge'
import { validOperators } from 'mzinga/types'
import { combineMerge } from 'mzinga/utilities'

import { buildAndOrConditions } from './buildAndOrConditions'
import { buildSearchParam } from './buildSearchParams'

// deepmerge copies every object it meets into a plain one by default. That strips the
// prototype from BSON values such as ObjectId (bson 7 keeps `_bsontype` there), and the
// driver then sends them as subdocuments that match nothing. Only merge plain objects
// and arrays; anything else is kept as is.
const isMergeableObject = (value: unknown): boolean => {
  if (Array.isArray(value)) return true
  if (value === null || typeof value !== 'object') return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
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
  let result = {} as QueryFilter<any>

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
        if (builtConditions.length > 0) result[conditionOperator] = builtConditions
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
                result = {
                  ...result,
                  [searchParam.path]: searchParam.value,
                }
              } else if (typeof searchParam?.value === 'object') {
                result = deepmerge(result, searchParam.value, {
                  arrayMerge: combineMerge,
                  isMergeableObject,
                })
              }
            }
          }
        }
      }
    }
  }

  return result
}
