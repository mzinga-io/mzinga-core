/** Asymmetric algorithms only: no `none`, no HMAC (the client secret is not a signing key). */
export const ALLOWED_ALGORITHMS = [
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
  'EdDSA',
]

/** Clock skew accepted on `exp` and `nbf`. */
export const CLOCK_TOLERANCE_SECONDS = 30
