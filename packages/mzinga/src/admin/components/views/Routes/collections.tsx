import { lazy } from 'react'
import React from 'react'
import { Route } from 'react-router'

import type { Permissions, User } from '../../../../auth'
import type { SanitizedCollectionConfig } from '../../../../collections/config/types'

import { DocumentInfoProvider } from '../../utilities/DocumentInfo'
import List from '../collections/List'

// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Edit = lazy(() => import('../collections/Edit'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Unauthorized = lazy(() => import('../Unauthorized'))

export const collectionRoutes = (props: {
  collections: SanitizedCollectionConfig[]
  permissions: Permissions
  user: User
}): React.ReactElement[] => {
  const { collections, permissions, user } = props

  // Note: `Route` must be a direct child of `Routes` (or of a `Fragment`), so we return an array of routes
  // Paths are relative to the admin route
  return collections
    ?.filter(({ admin: { hidden } }) => !(typeof hidden === 'function' ? hidden({ user }) : hidden))
    .reduce((acc, collection) => {
      // Default routes
      const routesToReturn = [
        ...acc,
        <Route
          element={
            permissions?.collections?.[collection.slug]?.read?.permission ? (
              <List collection={collection} />
            ) : (
              <Unauthorized />
            )
          }
          key={`${collection.slug}-list`}
          path={`collections/${collection.slug}`}
        />,
        <Route
          element={
            permissions?.collections?.[collection.slug]?.create?.permission ? (
              <DocumentInfoProvider collection={collection} idFromParams>
                <Edit collection={collection} />
              </DocumentInfoProvider>
            ) : (
              <Unauthorized />
            )
          }
          key={`${collection.slug}-create`}
          path={`collections/${collection.slug}/create/*`}
        />,
        <Route
          element={
            permissions?.collections?.[collection.slug]?.read?.permission ? (
              <DocumentInfoProvider collection={collection} idFromParams>
                <Edit collection={collection} isEditing />
              </DocumentInfoProvider>
            ) : (
              <Unauthorized />
            )
          }
          key={`${collection.slug}-edit`}
          path={`collections/${collection.slug}/:id/*`}
        />,
      ]

      return routesToReturn
    }, [])
}
