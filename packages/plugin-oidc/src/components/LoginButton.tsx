import React from 'react'
import { useTranslation } from 'react-i18next'

import { readRuntimeLoginSettings } from '../runtimeEnv'

export type LoginButtonProps = {
  /** Translation key (namespace `oidc`) or plain text. Defaults to a label for the provider. */
  loginButtonLabel?: string
  /**
   * Server login route; see `OIDCRoutes`. Without it, the button reads the
   * settings when the admin panel runs (`window._env_`) and shows only when
   * single sign-on is enabled there.
   */
  loginUrl?: string
}

const RUNTIME_LABELS = {
  generic: 'login-with-sso',
  keycloak: 'login-with-keycloak',
  zitadel: 'login-with-zitadel',
}

/** Set on the components this plugin creates, so the button is added only once. */
export const OIDC_LOGIN_BUTTON_MARKER = '__mzingaOIDCLoginButton'

/**
 * Returns the login button component. It links to the server login route,
 * which starts the authorization-code flow with PKCE and a state bound to
 * this browser (see `OIDCRoutes`).
 */
export const OIDCLoginButton = (props?: LoginButtonProps): React.FC => {
  const Button: React.FC = () => {
    const { t } = useTranslation('oidc')
    const { loginButtonLabel, loginUrl: fixedLoginUrl } = props || {}
    let loginUrl = fixedLoginUrl
    let label = loginButtonLabel
    if (!loginUrl) {
      const runtime = readRuntimeLoginSettings()
      if (!runtime.enabled) {
        return null
      }
      loginUrl = runtime.loginUrl
      label = label || RUNTIME_LABELS[runtime.provider]
    }
    if (!loginUrl) {
      return null
    }
    return (
      <a
        className="btn btn--style-secondary btn--icon-style-without-border btn--size-medium"
        href={loginUrl}
        style={{
          display: 'block',
          width: '100%',
        }}
      >
        {t(label || RUNTIME_LABELS.generic)}
      </a>
    )
  }
  ;(Button as any)[OIDC_LOGIN_BUTTON_MARKER] = true
  return Button
}

/** @deprecated Use `OIDCLoginButton`. Will be removed in Mzinga 3.0. */
const LoginButton = OIDCLoginButton

export default LoginButton
