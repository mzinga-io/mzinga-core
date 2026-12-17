import type { GraphQLType } from 'graphql'

import { GraphQLNonNull, getNullableType } from 'graphql'

import type { FieldAffectingData } from '../../fields/config/types'

const withNullableType = (
  field: FieldAffectingData,
  type: GraphQLType,
  forceNullable = false,
): GraphQLType => {
  const hasReadAccessControl = field.access && field.access.read
  const condition = field.admin && field.admin.condition
  const isTimestamp = field.name === 'createdAt' || field.name === 'updatedAt'

  if (
    !forceNullable &&
    'required' in field &&
    field.required &&
    !field.localized &&
    !condition &&
    !hasReadAccessControl &&
    !isTimestamp
  ) {
    // graphql 17 types GraphQLNonNull as taking a nullable type only.
    return new GraphQLNonNull(getNullableType(type))
  }

  return type
}

export default withNullableType
