import { act, renderHook } from '@testing-library/react'

import { useSaveHotkey } from './useSaveHotkey'

let pressSave: () => void

jest.mock('./useHotkey', () => ({
  __esModule: true,
  default: (_options: unknown, func: (e: Partial<KeyboardEvent>) => void) => {
    pressSave = () => func({ preventDefault: jest.fn(), stopPropagation: jest.fn() })
  },
}))

const render = (disabled: boolean, onSave: () => void) =>
  renderHook(({ disabled }) => useSaveHotkey({ disabled, editDepth: 1, onSave }), {
    initialProps: { disabled },
  })

describe('useSaveHotkey', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it('saves when the button is enabled', () => {
    const onSave = jest.fn()
    render(false, onSave)

    act(() => pressSave())

    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('does nothing while the button stays disabled', () => {
    const onSave = jest.fn()
    render(true, onSave)

    act(() => pressSave())

    expect(onSave).not.toHaveBeenCalled()
  })

  it('saves when the button is enabled right after the key press', () => {
    const onSave = jest.fn()
    const { rerender } = render(true, onSave)

    act(() => pressSave())
    rerender({ disabled: false })

    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('drops a request that was pending too long', () => {
    jest.useFakeTimers()
    const onSave = jest.fn()
    const { rerender } = render(true, onSave)

    act(() => pressSave())
    jest.advanceTimersByTime(1000)
    rerender({ disabled: false })

    expect(onSave).not.toHaveBeenCalled()
  })
})
