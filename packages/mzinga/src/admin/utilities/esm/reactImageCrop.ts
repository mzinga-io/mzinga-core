/**
 * react-image-crop is an ES module (or only types itself as one). The admin bundle imports it as
 * usual; the CommonJS server build loads it with require(), which Node.js
 * supports from 22.12 (see `engines`). TypeScript 5.2 doesn't model require()
 * of ES modules and reports TS1479, hence the ts-ignore. Import react-image-crop from
 * here so that the ts-ignore lives in one place.
 */
// @ts-ignore TS1479
export * from 'react-image-crop'
// @ts-ignore TS1479
export { default } from 'react-image-crop'
