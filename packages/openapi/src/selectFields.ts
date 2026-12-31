import type { FieldPermissions } from 'mzinga/auth'
import type { Block, Field, Tab } from 'mzinga/types'

export type Purpose = 'create' | 'read' | 'update'

type FieldAccess = Record<string, FieldPermissions> | undefined

/**
 * The fields a caller finds in a document (`read`) or may send (`create`, `update`): without hidden
 * fields and without the ones they have no permission for.
 */
export const selectFields = (
  fields: Field[],
  purpose: Purpose,
  permissions?: FieldAccess,
): Field[] =>
  fields.flatMap((source): Field[] => {
    const field = { ...source } as any
    const access = field.name ? permissions?.[field.name] : undefined

    if (field.type === 'ui' || field.hidden) return []
    if (access?.[purpose]?.permission === false) return []

    // Inline: the same interface can hold different fields for reading and writing.
    delete field.interfaceName
    if (purpose === 'update' || (purpose === 'create' && field.defaultValue !== undefined)) {
      delete field.required
    }

    if (field.type === 'tabs') {
      field.tabs = (field.tabs as Tab[]).flatMap((source) => {
        const tab = { ...source } as any
        const tabAccess = tab.name ? permissions?.[tab.name] : undefined
        if (tabAccess?.[purpose]?.permission === false) return []
        tab.fields = selectFields(tab.fields, purpose, tab.name ? tabAccess?.fields : permissions)
        // The schema marks every named tab as required: right for a document, not for a request.
        return tab.name && purpose !== 'read'
          ? [{ fields: [{ name: tab.name, type: 'group', fields: tab.fields }] }]
          : [tab]
      })
    } else if (field.type === 'blocks') {
      field.blocks = (field.blocks as Block[]).map(({ interfaceName: _, ...block }) => ({
        ...block,
        fields: selectFields(block.fields, purpose, access?.blocks?.[block.slug]?.fields),
      }))
    } else if (Array.isArray(field.fields)) {
      field.fields = selectFields(field.fields, purpose, field.name ? access?.fields : permissions)
    }

    return [field]
  })
