// ES-module-only packages that the tests load: Jest transforms them like the sources.
// file-type and its dependencies (uploads), get-port (test helpers), jose (plugin-oidc).
const esmPackages = [
  '@borewit/text-codec',
  '@tokenizer/inflate',
  'file-type',
  'get-port',
  'jose',
  'range-parser',
  'strtok3',
  'token-types',
  'uint8array-extras',
]

module.exports = {
  globalSetup: './test/jest.setup.ts',
  moduleNameMapper: {
    '\\.(css|scss)$': '<rootDir>/packages/mzinga/src/bundlers/mocks/emptyModule.js',
    '\\.(jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|mp4|webm|wav|mp3|m4a|aac|oga)$':
      '<rootDir>/packages/mzinga/src/bundlers/mocks/fileMock.js',
  },
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/packages/mzinga/src/**/*.spec.ts',
    '<rootDir>/packages/db-mongodb/src/models/buildSchema.spec.ts',
    '<rootDir>/packages/db-mongodb/src/serializeBySession.spec.ts',
    '<rootDir>/packages/db-mongodb/src/withSession.spec.ts',
    '<rootDir>/packages/bundler-webpack/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-cloud-storage/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-export-collections/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-oidc/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-sentry/src/**/*.spec.ts',
    '<rootDir>/test/**/*int.spec.ts',
  ],
  // Starting a test server can take over 90 seconds on the shared CI runners.
  testTimeout: 180000,
  transformIgnorePatterns: [
    `/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(${esmPackages.join('|')})/)`,
  ],
  transform: {
    '^.+\\.(t|j)sx?$': ['@swc/jest'],
  },
  verbose: true,
}
