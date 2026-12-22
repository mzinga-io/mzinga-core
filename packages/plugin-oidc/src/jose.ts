/**
 * jose 6 is an ES module. The CommonJS build loads it with require(), which
 * Node.js supports from 20.19 and 22.12 (see `engines`). It is loaded on the
 * first bearer token, not when the plugin is imported: test runners that can't
 * require() ES modules (Jest without --experimental-vm-modules) can still load
 * configs that use the plugin. TypeScript 5.2 doesn't model require() of ES
 * modules and reports TS1479, hence the ts-ignore.
 */
// @ts-ignore TS1479
import type * as Jose from 'jose'

// @ts-ignore TS1479
export type { JWTPayload } from 'jose'

export type JoseModule = typeof Jose

let jose: JoseModule | undefined

export const loadJose = (): JoseModule => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  jose ??= require('jose') as JoseModule
  return jose
}
