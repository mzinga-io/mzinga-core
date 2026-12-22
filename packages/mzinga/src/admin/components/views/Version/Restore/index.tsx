import React, { Fragment, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'react-toastify'

import type { Props } from './types'

import { Modal, useModal } from '../../../../utilities/esm/facelessModal'
import { Button, MinimalTemplate, Pill } from '../../..'
import { getTranslation } from '../../../../../utilities/getTranslation'
import { requests } from '../../../../api'
import { useConfig } from '../../../utilities/Config'
import './index.scss'

const baseClass = 'restore-version'
const modalSlug = 'restore-version'

const Restore: React.FC<Props> = ({
  className,
  collection,
  global,
  originalDocID,
  versionDate,
  versionID,
}) => {
  const {
    routes: { admin, api },
    serverURL,
  } = useConfig()
  const navigate = useNavigate()
  const { toggleModal } = useModal()
  const [processing, setProcessing] = useState(false)
  const { i18n, t } = useTranslation('version')

  let fetchURL = `${serverURL}${api}`
  let redirectURL: string
  let restoreMessage: string

  if (collection) {
    fetchURL = `${fetchURL}/${collection.slug}/versions/${versionID}`
    redirectURL = `${admin}/collections/${collection.slug}/${originalDocID}`
    restoreMessage = t('aboutToRestore', {
      label: getTranslation(collection.labels.singular, i18n),
      versionDate,
    })
  }

  if (global) {
    fetchURL = `${fetchURL}/globals/${global.slug}/versions/${versionID}`
    redirectURL = `${admin}/globals/${global.slug}`
    restoreMessage = t('aboutToRestoreGlobal', {
      label: getTranslation(global.label, i18n),
      versionDate,
    })
  }

  const handleRestore = useCallback(async () => {
    setProcessing(true)

    const res = await requests.post(fetchURL, {
      headers: {
        'Accept-Language': i18n.language,
      },
    })

    if (res.status === 200) {
      const json = await res.json()
      toast.success(json.message)
      void navigate(redirectURL, {
        state: {
          refetchDocumentData: true,
        },
      })
    } else {
      toast.error(t('problemRestoringVersion'))
    }
  }, [fetchURL, navigate, redirectURL, t, i18n])

  return (
    <Fragment>
      <Pill
        className={[baseClass, className].filter(Boolean).join(' ')}
        onClick={() => toggleModal(modalSlug)}
      >
        {t('restoreThisVersion')}
      </Pill>
      <Modal className={`${baseClass}__modal`} slug={modalSlug}>
        <MinimalTemplate className={`${baseClass}__modal-template`}>
          <h1>{t('confirmVersionRestoration')}</h1>
          <p>{restoreMessage}</p>
          <Button
            buttonStyle="secondary"
            onClick={processing ? undefined : () => toggleModal(modalSlug)}
            type="button"
          >
            {t('general:cancel')}
          </Button>
          <Button onClick={processing ? undefined : handleRestore}>
            {processing ? t('restoring') : t('general:confirm')}
          </Button>
        </MinimalTemplate>
      </Modal>
    </Fragment>
  )
}

export default Restore
