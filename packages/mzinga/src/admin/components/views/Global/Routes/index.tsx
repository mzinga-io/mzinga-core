import { lazy } from 'react'
import React from 'react'
import { Route, Routes } from 'react-router'

import type { FieldTypes } from '../../../forms/field-types'
import type { GlobalEditViewProps } from '../../types'

import { useAuth } from '../../../utilities/Auth'
import { useConfig } from '../../../utilities/Config'
import NotFound from '../../NotFound'
import { CustomGlobalComponent } from './CustomComponent'
import { globalCustomRoutes } from './custom'

// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Unauthorized = lazy(() => import('../../Unauthorized'))

export const GlobalRoutes: React.FC<
  GlobalEditViewProps & {
    fieldTypes: FieldTypes
  }
> = (props) => {
  const { global, permissions } = props

  const {
    admin: { livePreview },
  } = useConfig()

  const { user } = useAuth()

  const livePreviewEnabled =
    livePreview?.globals?.some((c) => c === global.slug) || global?.admin?.livePreview

  // Descendant routes: paths are relative to the document route
  return (
    <Routes>
      <Route
        element={
          permissions?.readVersions?.permission ? (
            <CustomGlobalComponent view="Versions" {...props} />
          ) : (
            <Unauthorized />
          )
        }
        key={`${global.slug}-versions`}
        path="versions"
      />
      {global?.admin?.hideAPIURL !== true && (
        <Route
          element={
            permissions?.read ? <CustomGlobalComponent view="API" {...props} /> : <Unauthorized />
          }
          key={`${global.slug}-api`}
          path="api"
        />
      )}
      <Route
        element={
          permissions?.readVersions?.permission ? (
            <CustomGlobalComponent view="Version" {...props} />
          ) : (
            <Unauthorized />
          )
        }
        key={`${global.slug}-view-version`}
        path="versions/:versionID"
      />
      {livePreviewEnabled && (
        <Route
          element={<CustomGlobalComponent view="LivePreview" {...props} />}
          key={`${global.slug}-live-preview`}
          path="preview"
        />
      )}
      {globalCustomRoutes({
        global,
        permissions,
        user,
      })}
      <Route
        element={<CustomGlobalComponent view="Default" {...props} />}
        index
        key={`${global.slug}-view`}
      />
      <Route element={<NotFound marginTop="large" />} path="*" />
    </Routes>
  )
}
