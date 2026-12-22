import type { Fields } from './types'

import { keepFieldsEditedAfterSave } from './keepFieldsEditedAfterSave'

const field = (value: unknown, initialValue = value) => ({ initialValue, valid: true, value })

describe('keepFieldsEditedAfterSave', () => {
  const sentFields: Fields = { description: field('sent description'), title: field('sent title') }

  it('takes the reloaded state when nothing changed after the save', () => {
    const reloadedState: Fields = {
      description: field('sent description'),
      title: field('title changed by a hook'),
    }

    const result = keepFieldsEditedAfterSave({
      currentFields: sentFields,
      reloadedState,
      sentFields,
    })

    expect(result.editedAfterSave).toBe(false)
    expect(result.state).toStrictEqual(reloadedState)
  })

  it('keeps a field the user changed while the reload was on its way', () => {
    const currentFields: Fields = {
      description: field('sent description'),
      title: field('typed after save', 'sent title'),
    }
    const reloadedState: Fields = {
      description: field('description changed by a hook'),
      title: field('sent title'),
    }

    const result = keepFieldsEditedAfterSave({ currentFields, reloadedState, sentFields })

    expect(result.editedAfterSave).toBe(true)
    expect(result.state.title).toBe(currentFields.title)
    expect(result.state.description).toBe(reloadedState.description)
  })

  it('keeps fields added after the save, such as a new array row', () => {
    const currentFields: Fields = { ...sentFields, 'items.0.name': field('new row') }

    const result = keepFieldsEditedAfterSave({
      currentFields,
      reloadedState: sentFields,
      sentFields,
    })

    expect(result.editedAfterSave).toBe(true)
    expect(result.state['items.0.name']).toBe(currentFields['items.0.name'])
  })

  it('takes the reloaded state when there was no save', () => {
    const reloadedState: Fields = { title: field('loaded') }

    const result = keepFieldsEditedAfterSave({
      currentFields: { title: field('typed') },
      reloadedState,
      sentFields: undefined,
    })

    expect(result.editedAfterSave).toBe(false)
    expect(result.state).toBe(reloadedState)
  })
})
