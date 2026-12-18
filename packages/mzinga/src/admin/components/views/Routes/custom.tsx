import React from 'react'
import { Route } from 'react-router'

import type { User } from '../../../../auth'
import type { SanitizedConfig } from '../../../../config/types'

export type adminViewType = 'Account' | 'Dashboard'

const internalViews: adminViewType[] = ['Account', 'Dashboard']

/**
 * Builds the React Router path of a custom view: `exact: false` (the default) matches
 * every URL that starts with the path, as React Router 5 did.
 */
export const getCustomViewRoutePath = (base: string, path: string, exact?: boolean): string => {
  const fullPath = `${base}${path.startsWith('/') ? '' : '/'}${path}`.replace(/\/+$/, '')
  if (exact || fullPath.endsWith('*')) return fullPath || '/'
  return `${fullPath}/*`
}

export const customRoutes = (props: {
  /** The admin route without trailing slash */
  adminBase: string
  canAccessAdmin?: boolean
  config: SanitizedConfig
  user: User | null | undefined
}) => {
  const { adminBase, canAccessAdmin, config, user } = props

  const {
    admin: { components: { views: customViewConfigs } = {} },
  } = config

  const customViews = Object.entries(customViewConfigs || {})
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

  if (Array.isArray(customViews)) {
    return customViews.map((CustomView) => {
      // You are responsible for ensuring that your own custom route is secure
      // i.e. return `Unauthorized` in your own component if the user does not have permission

      if (typeof CustomView === 'function') {
        return null
      }

      // `strict` has no equivalent in React Router 7, which ignores trailing slashes
      const { Component, exact, path, sensitive } = CustomView

      return (
        <Route
          caseSensitive={sensitive}
          element={<Component canAccessAdmin={canAccessAdmin} user={user} />}
          key={`${adminBase}${path}`}
          path={getCustomViewRoutePath(adminBase, path, exact)}
        />
      )
    })
  }

  return null
}
