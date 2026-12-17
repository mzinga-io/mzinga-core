import React, { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker } from 'react-router'

import { Modal, useModal } from '../../../utilities/esm/facelessModal'
import Button from '../../elements/Button'
import { useFormModified } from '../../forms/Form/context'
import { useAuth } from '../../utilities/Auth'
import './index.scss'

const modalSlug = 'leave-without-saving'

const baseClass = 'leave-without-saving'

const Component: React.FC<{
  isActive: boolean
  onCancel: () => void
  onConfirm: () => void
}> = ({ isActive, onCancel, onConfirm }) => {
  const { closeModal, openModal, modalState } = useModal()
  const { t } = useTranslation('general')

  // Manually check for modal state as 'esc' key will not trigger the nav inactivity
  useEffect(() => {
    if (!modalState?.[modalSlug]?.isOpen && isActive) {
      onCancel()
    }
  }, [modalState])

  useEffect(() => {
    if (isActive) openModal(modalSlug)
    else closeModal(modalSlug)
  }, [isActive, openModal, closeModal])

  return (
    <Modal className={baseClass} onClose={onCancel} slug={modalSlug}>
      <div className={`${baseClass}__wrapper`}>
        <div className={`${baseClass}__content`}>
          <h1>{t('leaveWithoutSaving')}</h1>
          <p>{t('changesNotSaved')}</p>
        </div>
        <div className={`${baseClass}__controls`}>
          <Button buttonStyle="secondary" onClick={onCancel}>
            {t('stayOnThisPage')}
          </Button>
          <Button onClick={onConfirm}>{t('leaveAnyway')}</Button>
        </div>
      </div>
    </Modal>
  )
}

export const LeaveWithoutSaving: React.FC = () => {
  const modified = useFormModified()
  const { user } = useAuth()
  const when = Boolean(modified && user)

  const blocker = useBlocker(when)

  // Ask the browser to confirm before reloading or closing the tab
  useEffect(() => {
    if (!when) return undefined

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      // Some browsers still need returnValue to show the prompt
      e.returnValue = ''
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [when])

  // Let navigations through once the form is no longer modified (e.g. after saving)
  useEffect(() => {
    if (blocker.state === 'blocked' && !when) blocker.proceed()
  }, [blocker, when])

  return (
    <Component
      isActive={blocker.state === 'blocked'}
      onCancel={() => blocker.state === 'blocked' && blocker.reset()}
      onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
    />
  )
}
