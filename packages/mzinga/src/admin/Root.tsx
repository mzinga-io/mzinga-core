'use client'

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error - need to do this because this file doesn't actually exist
import config from 'mzinga-config'
import React, { useState } from 'react'
import { HelmetProvider } from 'react-helmet-async'
import { RouterProvider, createBrowserRouter } from 'react-router'
import { Slide, ToastContainer } from 'react-toastify'

import type { SanitizedConfig } from '../config/types'

import { NavProvider } from './components/elements/Nav/context'
import { StepNavProvider } from './components/elements/StepNav'
import { AuthProvider } from './components/utilities/Auth'
import { ConfigProvider } from './components/utilities/Config'
import { CustomProvider } from './components/utilities/CustomProvider'
import { DocumentEventsProvider } from './components/utilities/DocumentEvents'
import { I18n } from './components/utilities/I18n'
import { LanguageWrap } from './components/utilities/LanguageWrap'
import { LoadingOverlayProvider } from './components/utilities/LoadingOverlay'
import { LocaleProvider } from './components/utilities/Locale'
import { PreferencesProvider } from './components/utilities/Preferences'
import { SearchParamsProvider } from './components/utilities/SearchParams'
import { ThemeProvider } from './components/utilities/Theme'
import { Routes } from './components/views/Routes'
import { ModalContainer, ModalProvider } from './utilities/esm/facelessModal'
import { ScrollInfoProvider } from './utilities/esm/facelessScrollInfo'
import { WindowInfoProvider } from './utilities/esm/facelessWindowInfo'
import './scss/app.scss'

/**
 * Everything that needs the router. The admin panel uses a data router with a
 * single catch-all route: the views are matched by the descendant `<Routes>`
 * in `Routes`, and the data router is what lets `useBlocker` (leave without
 * saving) work.
 */
const RouterTree: React.FC = () => (
  <ModalProvider classPrefix="mzinga" transTime={0} zIndex="var(--z-modal)">
    <AuthProvider>
      <PreferencesProvider>
        <ThemeProvider>
          <LanguageWrap>
            <SearchParamsProvider>
              <LocaleProvider>
                <StepNavProvider>
                  <LoadingOverlayProvider>
                    <DocumentEventsProvider>
                      <NavProvider>
                        <CustomProvider>
                          <Routes />
                        </CustomProvider>
                      </NavProvider>
                    </DocumentEventsProvider>
                  </LoadingOverlayProvider>
                </StepNavProvider>
              </LocaleProvider>
            </SearchParamsProvider>
          </LanguageWrap>
        </ThemeProvider>
        <ModalContainer />
      </PreferencesProvider>
    </AuthProvider>
  </ModalProvider>
)

const Root = ({ config: incomingConfig }: { config?: SanitizedConfig }) => {
  const [router] = useState(() => createBrowserRouter([{ element: <RouterTree />, path: '*' }]))

  return (
    <HelmetProvider>
      <ConfigProvider config={incomingConfig || config}>
        <I18n />
        <WindowInfoProvider
          breakpoints={{
            l: '(max-width: 1440px)',
            m: '(max-width: 1024px)',
            s: '(max-width: 768px)',
            xs: '(max-width: 400px)',
          }}
        >
          <ScrollInfoProvider>
            {/* No transitions: navigations render at once (lazy views show the Suspense
                fallback), as with React Router 5, instead of keeping the previous view
                on screen until the next one is ready */}
            <RouterProvider router={router} useTransitions={false} />
          </ScrollInfoProvider>
        </WindowInfoProvider>
      </ConfigProvider>
      <ToastContainer icon={false} position="bottom-center" transition={Slide} />
    </HelmetProvider>
  )
}

export default Root
