import isDeepEqual from 'deep-equal'

import type { Fields } from './types'

/**
 * After a save, the document view replaces the form state with the saved document. Fields the
 * user changed while that reload was on its way (their value now differs from the value that
 * was sent) keep the user's value, so the edit isn't lost. Every other field takes the reloaded
 * state, including values changed on the server by hooks.
 */
export const keepFieldsEditedAfterSave = ({
  currentFields,
  reloadedState,
  sentFields,
}: {
  currentFields: Fields
  reloadedState: Fields
  sentFields: Fields
}): { editedAfterSave: boolean; state: Fields } => {
  if (!sentFields || !currentFields) return { editedAfterSave: false, state: reloadedState }

  let editedAfterSave = false
  const state = { ...reloadedState }

  Object.entries(currentFields).forEach(([path, field]) => {
    const sent = sentFields[path]
    if (!sent || !isDeepEqual(field?.value, sent.value)) {
      state[path] = field
      editedAfterSave = true
    }
  })

  return { editedAfterSave, state }
}
