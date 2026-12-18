import React, { Fragment, Suspense, lazy, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Route, Routes as RouterRoutes } from 'react-router'

import { requests } from '../../../api'
import { LoadingOverlayToggle } from '../../elements/Loading'
import StayLoggedIn from '../../modals/StayLoggedIn'
import DefaultTemplate from '../../templates/Default'
import { ActionsProvider } from '../../utilities/ActionsProvider'
import { useAuth } from '../../utilities/Auth'
import { useConfig } from '../../utilities/Config'
import { DocumentInfoProvider } from '../../utilities/DocumentInfo'
import { useLocale } from '../../utilities/Locale'
import NotFound from '../NotFound'
import Unauthorized from '../Unauthorized'
import { collectionRoutes } from './collections'
import { customRoutes } from './custom'
import { globalRoutes } from './globals'

// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Dashboard = lazy(() => import('../Dashboard'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const ForgotPassword = lazy(() => import('../ForgotPassword'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Login = lazy(() => import('../Login'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Logout = lazy(() => import('../Logout'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Verify = lazy(() => import('../Verify'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const CreateFirstUser = lazy(() => import('../CreateFirstUser'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const ResetPassword = lazy(() => import('../ResetPassword'))
// @ts-expect-error Just TypeScript being broken // TODO: Open TypeScript issue
const Account = lazy(() => import('../Account'))

export const Routes: React.FC = () => {
  const [initialized, setInitialized] = useState<boolean | null>(null)
  const { permissions, refreshCookie, user } = useAuth()
  const { i18n } = useTranslation()
  const { code: locale } = useLocale()

  const canAccessAdmin = permissions?.canAccessAdmin

  const config = useConfig()

  const {
    admin: { inactivityRoute: logoutInactivityRoute, logoutRoute, user: userSlug },
    collections,
    globals,
    routes,
  } = config

  const isLoadingUser = Boolean(
    typeof user === 'undefined' || (user && typeof canAccessAdmin === 'undefined'),
  )

  const userCollection = collections.find(({ slug }) => slug === userSlug)

  useEffect(() => {
    if (userCollection && !userCollection?.auth?.disableLocalStrategy) {
      const { slug } = userCollection

      requests
        .get(`${routes.api}/${slug}/init`, {
          headers: {
            'Accept-Language': i18n.language,
          },
        })
        .then((res) =>
          res.json().then((data) => {
            if (data && 'initialized' in data) {
              setInitialized(data.initialized)
            }
          }),
        )
    } else {
      setInitialized(true)
    }
  }, [i18n.language, routes, userCollection])

  const [_, redirectAfterLogin] = window.location.pathname
    .replace(/\/+$/, '')
    .split(`${routes.admin}/`)

  // `routes.admin` without its trailing slash, so that an admin mounted at `/` works too
  const adminBase = routes.admin.replace(/\/+$/, '')

  const renderRoutes = () => {
    if (initialized === false) {
      return (
        <RouterRoutes>
          <Route
            element={<CreateFirstUser setInitialized={setInitialized} />}
            path={`${adminBase}/create-first-user`}
          />
          <Route
            element={<Navigate replace to={`${adminBase}/create-first-user`} />}
            path={`${adminBase}/*`}
          />
        </RouterRoutes>
      )
    }

    if (initialized === true && !isLoadingUser) {
      return (
        <RouterRoutes>
          <Route
            element={<Navigate replace to={`${adminBase}/`} />}
            path={`${adminBase}/create-first-user`}
          />
          {customRoutes({
            adminBase,
            canAccessAdmin,
            config,
            user,
          })}
          <Route element={<Login />} path={`${adminBase}/login`} />
          <Route element={<Logout />} path={`${adminBase}${logoutRoute}`} />
          <Route element={<Logout inactivity />} path={`${adminBase}${logoutInactivityRoute}`} />
          {!userCollection?.auth?.disableLocalStrategy && (
            <Route element={<ForgotPassword />} path={`${adminBase}/forgot`} />
          )}
          {!userCollection?.auth?.disableLocalStrategy && (
            <Route element={<ResetPassword />} path={`${adminBase}/reset/:token`} />
          )}
          {collections.map((collection) => {
            if (collection?.auth?.verify && !collection.auth.disableLocalStrategy) {
              return (
                <Route
                  element={<Verify collection={collection} />}
                  key={`${collection.slug}-verify`}
                  path={`${adminBase}/${collection.slug}/verify/:token`}
                />
              )
            }
            return null
          })}
          <Route
            element={
              user ? (
                <Fragment>
                  {canAccessAdmin && (
                    <ActionsProvider>
                      <DefaultTemplate>
                        {/* Descendant routes: paths are relative to the admin route */}
                        <RouterRoutes>
                          <Route element={<Dashboard />} index />
                          <Route
                            element={
                              <DocumentInfoProvider
                                collection={collections.find(({ slug }) => slug === userSlug)}
                                id={user.id}
                              >
                                <Account />
                              </DocumentInfoProvider>
                            }
                            path="account/*"
                          />
                          {collectionRoutes({
                            collections,
                            permissions,
                            user,
                          })}
                          {globalRoutes({
                            globals,
                            locale,
                            permissions,
                            user,
                          })}
                          <Route element={<NotFound />} path="*" />
                        </RouterRoutes>
                      </DefaultTemplate>
                    </ActionsProvider>
                  )}
                  {canAccessAdmin === false && <Unauthorized />}
                </Fragment>
              ) : (
                <Navigate
                  replace
                  to={`${adminBase}/login${
                    window.location.pathname.startsWith(routes.admin) && redirectAfterLogin
                      ? `?redirect=${encodeURIComponent(`/${redirectAfterLogin}`)}`
                      : ''
                  }`}
                />
              )
            }
            path={`${adminBase}/*`}
          />
        </RouterRoutes>
      )
    }

    return null
  }

  return (
    <Suspense fallback={<LoadingOverlayToggle name="route-suspense" show />}>
      <LoadingOverlayToggle name="route-loader" show={isLoadingUser} />
      {renderRoutes()}
      <StayLoggedIn refreshCookie={refreshCookie} />
    </Suspense>
  )
}
