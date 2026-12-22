/**
 * http-status 2 ships ES module type declarations next to its CommonJS build
 * (dist/index.cjs), which is what require() loads. TypeScript 5.2 resolves the
 * ES module declarations and reports TS1479, hence the ts-ignore. Import
 * http-status from here, not directly.
 */
// @ts-ignore TS1479
import { status } from 'http-status'

export default status
