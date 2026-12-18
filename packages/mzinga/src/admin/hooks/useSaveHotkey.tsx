import { useEffect, useRef } from 'react'

import useHotkey from './useHotkey'

/**
 * How long a save requested while the button is still disabled stays pending. A field edit marks
 * the form as modified on a short timer (see `useField`), so Cmd/Ctrl+S pressed right after
 * typing can arrive before the save button is enabled.
 */
const PENDING_SAVE_MS = 250

/**
 * Cmd/Ctrl+S for a save button. When the button is disabled, the request is kept for a short
 * time and runs as soon as the button becomes enabled, so a save pressed straight after an edit
 * is not lost. Pressing it on an unmodified document still does nothing.
 */
export const useSaveHotkey = ({
  disabled,
  editDepth,
  onSave,
}: {
  disabled: boolean
  editDepth: number
  onSave: () => void
}): void => {
  const pendingUntil = useRef(0)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  useHotkey({ cmdCtrlKey: true, editDepth, keyCodes: ['s'] }, (e) => {
    e.preventDefault()
    e.stopPropagation()

    if (disabled) {
      pendingUntil.current = Date.now() + PENDING_SAVE_MS
      return
    }

    pendingUntil.current = 0
    onSaveRef.current()
  })

  useEffect(() => {
    if (disabled || !pendingUntil.current) return

    const stillPending = pendingUntil.current >= Date.now()
    pendingUntil.current = 0
    if (stillPending) onSaveRef.current()
  }, [disabled])
}
