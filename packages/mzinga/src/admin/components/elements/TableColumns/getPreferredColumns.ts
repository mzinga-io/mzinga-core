import type { Column } from '../Table/types'

type StoredColumn = Pick<Column, 'accessor' | 'active'> | string

/**
 * The columns to show from the saved list preferences. Saved columns that
 * match no field of the collection (a renamed field, or columns saved under
 * the wrong collection) would leave the list without columns: when no saved
 * column is both active and a field of the collection, use the initial ones.
 */
export const getPreferredColumns = (
  stored: StoredColumn[] | undefined,
  fieldNames: string[],
  initialColumns: string[],
): Pick<Column, 'accessor' | 'active'>[] => {
  const columns = (stored || []).map((column) =>
    // 'string' is for backwards compatibility: the preference used to be an array of strings
    typeof column === 'string' ? { accessor: column, active: true } : column,
  )
  const known = new Set(fieldNames)
  const usable = columns.some((column) => column.active && known.has(column.accessor))
  if (usable) return columns
  return initialColumns.map((accessor) => ({ accessor, active: true }))
}
