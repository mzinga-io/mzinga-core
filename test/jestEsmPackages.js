// Packages published as ES modules only. Jest runs the sources as CommonJS,
// so these are transformed like the sources instead of being ignored.
const esmPackages = [
  // uploads (file-type and its dependencies), test helpers (get-port), plugin-oidc (jose)
  '@borewit/text-codec',
  '@tokenizer/inflate',
  'file-type',
  'get-port',
  'jose',
  'range-parser',
  'strtok3',
  'token-types',
  'uint8array-extras',
  '@faceless-ui/[^/]+',
  // admin panel version diffs and their dependencies
  'react-diff-viewer-continued',
  'stylis',
  'diff',
  'refractor',
  'hastscript',
  'comma-separated-tokens',
  'hast-util-parse-selector',
  'property-information',
  'space-separated-tokens',
  'parse-entities',
  'character-entities-legacy',
  'character-reference-invalid',
  'decode-named-character-reference',
  'character-entities',
  'is-alphanumerical',
  'is-alphabetical',
  'is-decimal',
  'is-hexadecimal',
  // OpenAPI validation in the tests of @mzinga/openapi
  '@apidevtools/[^/]+',
  // upload crop
  'react-image-crop',
]

module.exports = {
  transformIgnorePatterns: [
    `/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(${esmPackages.join('|')})/)`,
  ],
}
