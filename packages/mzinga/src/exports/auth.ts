/** What the caller of a request may do, for every collection, global and field. */
export { default as getAccessResults } from '../auth/operations/access'
export type {
  CollectionPermission,
  FieldPermissions,
  GlobalPermission,
  IncomingAuthType,
  Permission,
  Permissions,
  User,
  VerifyConfig,
} from '../auth/types'
