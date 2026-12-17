import { lazy } from 'react'
import React from 'react'
import { Route } from 'react-router'

import type { Permissions, User } from '../../../../auth'
import type { SanitizedGlobalConfig } from '../../../../exports/types'

import { DocumentInfoProvider } from '../../utilities/DocumentInfo'

// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const EditGlobal = lazy(() => import('../Global'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Unauthorized = lazy(() => import('../Unauthorized'))

export const globalRoutes = (props: {
  globals: SanitizedGlobalConfig[]
  locale: string
  permissions: Permissions
  user: User
}): React.ReactElement[] => {
  const { globals, locale, permissions, user } = props

  // Note: `Route` must be a direct child of `Routes` (or of a `Fragment`), so we return an array of routes
  // Paths are relative to the admin route
  return globals
    ?.filter(({ admin: { hidden } }) => !(typeof hidden === 'function' ? hidden({ user }) : hidden))
    .reduce((acc, global) => {
      const canReadGlobal = permissions?.globals?.[global.slug]?.read?.permission

      // Default routes
      const routesToReturn = [
        ...acc,
        <Route
          element={
            canReadGlobal ? (
              <DocumentInfoProvider global={global} idFromParams key={`${global.slug}-${locale}`}>
                <EditGlobal global={global} />
              </DocumentInfoProvider>
            ) : (
              <Unauthorized />
            )
          }
          key={global.slug}
          path={`globals/${global.slug}/*`}
        />,
      ]

      return routesToReturn
    }, [])
}
