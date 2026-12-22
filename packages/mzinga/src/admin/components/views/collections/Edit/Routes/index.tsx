import { lazy } from 'react'
import React from 'react'
import { Route, Routes } from 'react-router'

import type { FieldTypes } from '../../../../forms/field-types'
import type { CollectionEditViewProps } from '../../../types'

import { useAuth } from '../../../../utilities/Auth'
import NotFound from '../../../NotFound'
import { CustomCollectionComponent } from './CustomComponent'
import { collectionCustomRoutes } from './custom'

// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Unauthorized = lazy(() => import('../../../Unauthorized'))

export const CollectionRoutes: React.FC<
  CollectionEditViewProps & {
    fieldTypes: FieldTypes
  }
> = (props) => {
  const { collection, permissions } = props

  const { user } = useAuth()

  // Descendant routes: paths are relative to the document route
  return (
    <Routes>
      <Route
        element={
          permissions?.readVersions?.permission ? (
            <CustomCollectionComponent view="Versions" {...props} />
          ) : (
            <Unauthorized />
          )
        }
        key={`${collection.slug}-versions`}
        path="versions"
      />
      {collection?.admin?.hideAPIURL !== true && (
        <Route
          element={
            permissions?.read ? (
              <CustomCollectionComponent view="API" {...props} />
            ) : (
              <Unauthorized />
            )
          }
          key={`${collection.slug}-api`}
          path="api"
        />
      )}
      <Route
        element={
          permissions?.readVersions?.permission ? (
            <CustomCollectionComponent view="Version" {...props} />
          ) : (
            <Unauthorized />
          )
        }
        key={`${collection.slug}-view-version`}
        path="versions/:versionID"
      />
      {collectionCustomRoutes({
        collection,
        permissions,
        user,
      })}
      <Route
        element={<CustomCollectionComponent view="Default" {...props} />}
        index
        key={`${collection.slug}-view`}
      />
      <Route element={<NotFound marginTop="large" />} path="*" />
    </Routes>
  )
}
