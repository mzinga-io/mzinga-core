import React from 'react'
import { useTranslation } from 'react-i18next'

export type LoginButtonProps = {
  /** Translation key (namespace `oidc`) or plain text. */
  loginButtonLabel?: string
  /** Server login route; see `OIDCRoutes`. */
  loginUrl?: string
}

/**
 * Returns the login button component. It links to the server login route,
 * which starts the authorization-code flow with PKCE and a state bound to
 * this browser (see `OIDCRoutes`).
 */
export const OIDCLoginButton = (props?: LoginButtonProps): React.FC => {
  const Button: React.FC = () => {
    const { t } = useTranslation('oidc')
    const { loginButtonLabel, loginUrl } = props || {}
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
        {t(loginButtonLabel)}
      </a>
    )
  }
  return Button
}

/** @deprecated Use `OIDCLoginButton`. Will be removed in Mzinga 3.0. */
const LoginButton = OIDCLoginButton

export default LoginButton
