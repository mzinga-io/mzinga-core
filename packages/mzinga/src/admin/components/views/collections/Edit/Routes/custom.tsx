import React from 'react'
import { Route } from 'react-router'

import type { CollectionPermission, User } from '../../../../../../auth'
import type { EditView } from '../../../../../../config/types'
import type { SanitizedCollectionConfig } from '../../../../../../exports/types'
import type { collectionViewType } from './CustomComponent'

import Unauthorized from '../../../Unauthorized'

const internalViews: collectionViewType[] = [
  'Default',
  'LivePreview',
  'Version',
  'Versions',
  'Relationships',
  'References',
  'API',
]

export const collectionCustomRoutes = (props: {
  collection?: SanitizedCollectionConfig
  permissions: CollectionPermission
  user: User
}): React.ReactElement[] => {
  const { collection, permissions, user } = props

  let customViews: EditView[] = []

  const BaseEdit = collection?.admin?.components?.views?.Edit

  if (typeof BaseEdit !== 'function' && typeof BaseEdit === 'object') {
    customViews = Object.entries(BaseEdit)
      .filter(([viewKey, view]) => {
        // Remove internal views from the list of custom views
        // This way we can easily iterate over the remaining views
        return Boolean(
          !internalViews.includes(viewKey as any) &&
            typeof view !== 'function' &&
            typeof view === 'object',
        )
      })
      ?.map(([, view]) => view)
  }

  return customViews?.reduce((acc, ViewComponent) => {
    const routesToReturn = [...acc]

    if (typeof ViewComponent === 'function') {
      // Components without a path can't be routed
      return routesToReturn
    } else {
      if (collection && 'Component' in ViewComponent) {
        const { Component, path } = ViewComponent

        routesToReturn.push(
          <Route
            element={permissions?.read?.permission ? <Component user={user} /> : <Unauthorized />}
            key={`${collection.slug}-${path}`}
            // relative to the document route
            path={path.replace(/^\/+/, '')}
          />,
        )
      }
    }

    return routesToReturn
  }, [])
}
