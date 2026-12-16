/**
 * jose 6 is an ES module. The CommonJS build loads it with require(), which
 * Node.js supports from 20.19 and 22.12 (see `engines`); TypeScript 5.2 doesn't
 * model require() of ES modules and reports TS1479, hence the ts-ignore.
 */
// @ts-ignore TS1479
export { createRemoteJWKSet, decodeJwt, errors, jwtVerify } from 'jose'
// @ts-ignore TS1479
export type { JWTPayload } from 'jose'
