import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'

import type { CollectionPermission } from '../../../../../auth'
import type { Fields } from '../../../forms/Form/types'
import type { DefaultEditViewProps } from './Default'
import type { IndexProps } from './types'

import useMzingaAPI from '../../../../hooks/useMzingaAPI'
import buildStateFromSchema from '../../../forms/Form/buildStateFromSchema'
import { fieldTypes } from '../../../forms/field-types'
import { useAuth } from '../../../utilities/Auth'
import { useConfig } from '../../../utilities/Config'
import { useDocumentInfo } from '../../../utilities/DocumentInfo'
import { EditDepthContext } from '../../../utilities/EditDepth'
import { useLocale } from '../../../utilities/Locale'
import RenderCustomComponent from '../../../utilities/RenderCustomComponent'
import NotFound from '../../NotFound'
import DefaultEdit from './Default'
import formatFields from './formatFields'

const EditView: React.FC<IndexProps> = (props) => {
  const { collection: incomingCollection, isEditing } = props

  const { slug: collectionSlug, admin: { components: { views: { Edit } = {} } = {} } = {} } =
    incomingCollection

  const [fields] = useState(() => formatFields(incomingCollection, isEditing))
  const [collection] = useState(() => ({ ...incomingCollection, fields }))
  const [redirect, setRedirect] = useState<string>()
  const { code: locale } = useLocale()

  const config = useConfig()
  const {
    routes: { admin, api },
    serverURL,
  } = config

  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = location.state as { refetchDocumentData?: boolean } | null

  const [internalState, setInternalState] = useState<Fields>()
  const [updatedAt, setUpdatedAt] = useState<string>()
  const { permissions, user } = useAuth()
  const userRef = useRef(user)
  const { action, docPermissions, getDocPermissions, getDocPreferences, getVersions } =
    useDocumentInfo()
  const { t } = useTranslation('general')

  const [{ data, isError, isLoading: isLoadingData }, { refetchData }] = useMzingaAPI(
    isEditing ? `${serverURL}${api}/${collectionSlug}/${id}` : '',
    { initialData: null, initialParams: { depth: 0, draft: 'true', 'fallback-locale': 'null' } },
  )

  const buildState = useCallback(
    async (doc, overrides?: Partial<Parameters<typeof buildStateFromSchema>[0]>) => {
      const preferences = await getDocPreferences()

      const state = await buildStateFromSchema({
        id,
        config,
        data: doc || {},
        fieldSchema: overrides?.fieldSchema,
        locale,
        operation: 'update',
        preferences,
        t,
        user: userRef.current,
        ...overrides,
      })

      setInternalState(state)
    },
    [getDocPreferences, id, locale, t, config],
  )

  const onSave = useCallback(
    (json: { doc }) => {
      void getVersions()
      void getDocPermissions()
      setUpdatedAt(json?.doc?.updatedAt)
      if (!isEditing) {
        setRedirect(`${admin}/collections/${collection.slug}/${json?.doc?.id}`)
      } else {
        void buildState(json.doc, {
          fieldSchema: collection.fields,
        })
      }
    },
    [admin, getVersions, isEditing, buildState, getDocPermissions, collection],
  )

  useEffect(() => {
    if (fields && (isEditing ? data : true)) {
      const awaitInternalState = () => {
        setUpdatedAt(data?.updatedAt)
        void buildState(data, {
          fieldSchema: fields,
          operation: isEditing ? 'update' : 'create',
        })
      }

      void awaitInternalState()
    }
  }, [isEditing, data, buildState, fields])

  useEffect(() => {
    if (redirect) {
      // Follow the redirect once. `navigate` changes on every pathname change, and this view
      // stays mounted from the create route to the document route, so a redirect left set
      // would send later navigations (e.g. to a duplicated document) back to this document.
      setRedirect(undefined)
      void navigate(redirect)
    }
  }, [navigate, redirect])

  useEffect(() => {
    if (locationState?.refetchDocumentData) {
      void refetchData()
    }
  }, [locationState?.refetchDocumentData, refetchData])

  if (isError) {
    return <NotFound marginTop="large" />
  }

  const apiURL = `${serverURL}${api}/${collectionSlug}/${id}?locale=${locale}${
    collection.versions.drafts ? '&draft=true' : ''
  }`

  const hasSavePermission =
    (isEditing && docPermissions?.update?.permission) ||
    (!isEditing && (docPermissions as CollectionPermission)?.create?.permission)

  const isLoading = !internalState || !docPermissions || isLoadingData

  const componentProps: DefaultEditViewProps = {
    id,
    action,
    apiURL,
    canAccessAdmin: permissions?.canAccessAdmin,
    collection,
    data,
    fieldTypes,
    hasSavePermission,
    internalState,
    isEditing,
    isLoading,
    onSave,
    permissions: docPermissions as CollectionPermission,
    updatedAt: updatedAt || data?.updatedAt,
    user,
  }

  return (
    <EditDepthContext.Provider value={1}>
      <RenderCustomComponent
        CustomComponent={typeof Edit === 'function' ? Edit : undefined}
        DefaultComponent={DefaultEdit}
        componentProps={componentProps}
      />
    </EditDepthContext.Provider>
  )
}
export default EditView
