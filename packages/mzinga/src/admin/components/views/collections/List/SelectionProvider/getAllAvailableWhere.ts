import queryString from 'qs'

import type { Where } from '../../../../../../types'

/**
 * The query of a bulk action on every document of the list: the filter the list was loaded
 * with. An empty filter becomes one that matches every document, because the API refuses bulk
 * operations without a `where`.
 */
export const getAllAvailableWhere = (listWhere: Where): Where =>
  // Nested empty conditions, like `{ and: [{}] }`, also disappear from the query string.
  queryString.stringify({ where: listWhere }) ? listWhere : { id: { not_equals: '' } }
