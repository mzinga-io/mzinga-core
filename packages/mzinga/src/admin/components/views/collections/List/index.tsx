import queryString from 'qs'
import React, { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import type { Where } from '../../../../../exports/types'
import type { ListIndexProps, ListPreferences, Props } from './types'

import { type Field } from '../../../../../fields/config/types'
import { uuid } from '../../../../../utilities/uuid'
import useMzingaAPI from '../../../../hooks/useMzingaAPI'
import { useUseTitleField } from '../../../../hooks/useUseAsTitle'
import { useStepNav } from '../../../elements/StepNav'
import { TableColumnsProvider } from '../../../elements/TableColumns'
import { useActions } from '../../../utilities/ActionsProvider'
import { useAuth } from '../../../utilities/Auth'
import { useConfig } from '../../../utilities/Config'
import { usePreferences } from '../../../utilities/Preferences'
import RenderCustomComponent from '../../../utilities/RenderCustomComponent'
import { useSearchParams } from '../../../utilities/SearchParams'
import DefaultList from './Default'
import formatFields from './formatFields'

const hoistQueryParamsToAnd = (where: Where, queryParams: Where) => {
  if ('and' in where) {
    where.and.push(queryParams)
  } else if ('or' in where) {
    where = {
      and: [where, queryParams],
    }
  } else {
    where = {
      and: [where, queryParams],
    }
  }

  return where
}

/**
 * The ListView component is table which lists the collection's documents.
 * The default list view can be found at the {@link DefaultList} component.
 * Users can also create pass their own custom list view component instead
 * of using the default one.
 */
const ListView: React.FC<ListIndexProps> = (props) => {
  const {
    collection,
    collection: {
      slug,
      admin: {
        components: { views: { List: CustomList } = {} } = {},
        listSearchableFields,
        pagination: { defaultLimit },
      },
      labels: { plural },
    },
  } = props

  const {
    routes: { admin, api },
    serverURL,
  } = useConfig()

  const { setViewActions } = useActions()

  const preferenceKey = `${collection.slug}-list`
  const { permissions } = useAuth()
  const { setStepNav } = useStepNav()
  const { getPreference, setPreference } = usePreferences()
  const { limit, page, search, sort, where } = useSearchParams()
  const navigate = useNavigate()
  const { t } = useTranslation('general')
  const [fetchURL, setFetchURL] = useState<string>('')
  const [listWhere, setListWhere] = useState<Where>({})
  const [fields] = useState<Field[]>(() => formatFields(collection))
  const collectionPermissions = permissions?.collections?.[slug]
  const hasCreatePermission = collectionPermissions?.create?.permission
  const newDocumentURL = `${admin}/collections/${slug}/create`
  const [{ data }, { setParams }] = useMzingaAPI(fetchURL, { initialParams: { page: 1 } })
  const titleField = useUseTitleField(collection)

  useEffect(() => {
    if (CustomList && typeof CustomList === 'object' && 'actions' in CustomList) {
      setViewActions(CustomList.actions || [])
    }

    return () => {
      setViewActions([])
    }
  }, [CustomList, setViewActions])

  useEffect(() => {
    setStepNav([
      {
        label: plural,
      },
    ])
  }, [setStepNav, plural])

  // /////////////////////////////////////
  // Set up Mzinga REST API query params
  // /////////////////////////////////////

  const resetParams = useCallback<Props['resetParams']>(
    (overrides = {}) => {
      const params: Record<string, unknown> & { where?: Where } = {
        depth: 0,
        draft: 'true',
        limit,
        page: overrides?.page,
        search: overrides?.search,
        sort: overrides?.sort,
        where: overrides?.where || {},
      }

      if (page) params.page = page
      if (sort) params.sort = sort
      if (where) params.where = where as Where
      params.invoke = uuid()

      if (search) {
        let copyOfWhere = { ...((where as Where) || {}) }

        const searchAsConditions = (listSearchableFields || [titleField?.name || 'id']).map(
          (fieldName) => {
            return {
              [fieldName]: {
                like: search,
              },
            }
          },
          [],
        )

        if (searchAsConditions.length > 0) {
          const conditionalSearchFields = {
            or: [...searchAsConditions],
          }
          copyOfWhere = hoistQueryParamsToAnd(copyOfWhere, conditionalSearchFields)
        }

        params.where = copyOfWhere
      }

      setListWhere(params.where)
      setParams(params)
    },
    [limit, page, setParams, sort, where, search, listSearchableFields, titleField?.name],
  )

  useEffect(() => {
    // Performance enhancement
    // Setting the Fetch URL this way
    // prevents a double-fetch
    setFetchURL(`${serverURL}${api}/${slug}`)
    resetParams()
  }, [api, resetParams, serverURL, slug])

  // /////////////////////////////////////
  // Fetch preferences on first load
  // /////////////////////////////////////

  useEffect(() => {
    ;(async () => {
      const currentPreferences = await getPreference<ListPreferences>(preferenceKey)

      // read the current URL without re-running the effect when it changes
      const params = queryString.parse(window.location.search, {
        depth: 0,
        ignoreQueryPrefix: true,
      })

      const search = {
        ...params,
        limit: params?.limit || currentPreferences?.limit || defaultLimit,
        sort: params?.sort || currentPreferences?.sort,
      }

      const newSearchQuery = queryString.stringify(search, { addQueryPrefix: true })

      if (newSearchQuery.length > 1) {
        void navigate(
          {
            search: newSearchQuery,
          },
          { replace: true },
        )
      }
    })()
  }, [collection, getPreference, preferenceKey, navigate, t, defaultLimit])

  // /////////////////////////////////////
  // Set preferences on change
  // /////////////////////////////////////

  useEffect(() => {
    void setPreference(preferenceKey, { sort }, true)
  }, [sort, preferenceKey, setPreference])

  useEffect(() => {
    void setPreference(preferenceKey, { limit }, true)
  }, [limit, preferenceKey, setPreference])

  // /////////////////////////////////////
  // Prevent going beyond page limit
  // /////////////////////////////////////

  useEffect(() => {
    if (data?.totalDocs && data.pagingCounter > data.totalDocs) {
      const params = queryString.parse(window.location.search, {
        depth: 0,
        ignoreQueryPrefix: true,
      })
      const newSearchQuery = queryString.stringify(
        {
          ...params,
          page: data.totalPages,
        },
        { addQueryPrefix: true },
      )
      void navigate(
        {
          search: newSearchQuery,
        },
        { replace: true },
      )
    }
  }, [data, navigate, resetParams])

  let ListToRender = null

  if (CustomList && typeof CustomList === 'function') {
    ListToRender = CustomList
  } else if (typeof CustomList === 'object' && typeof CustomList.Component === 'function') {
    ListToRender = CustomList.Component
  }

  return (
    <TableColumnsProvider collection={collection}>
      <RenderCustomComponent
        CustomComponent={ListToRender}
        DefaultComponent={DefaultList}
        componentProps={{
          collection: { ...collection, fields },
          data,
          hasCreatePermission,
          limit: limit || defaultLimit,
          newDocumentURL,
          resetParams,
          titleField,
          where: listWhere,
        }}
      />
    </TableColumnsProvider>
  )
}

export default ListView
