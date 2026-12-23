const { transformIgnorePatterns } = require('./test/jestEsmPackages')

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
    '<rootDir>/packages/db-mongodb/src/registerCollection.spec.ts',
    '<rootDir>/packages/db-mongodb/src/transactions/beginTransaction.spec.ts',
    '<rootDir>/packages/db-mongodb/src/supportsTransactions.spec.ts',
    '<rootDir>/packages/bundler-webpack/src/**/*.spec.ts',
    '<rootDir>/packages/openapi/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-cloud-storage/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-export-collections/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-oidc/src/**/*.spec.ts',
    '<rootDir>/packages/plugin-seo/src/**/*.spec.ts',
    '<rootDir>/packages/sdk/src/**/*.spec.ts',
    '<rootDir>/test/**/*int.spec.ts',
  ],
  // Starting a test server can take over 90 seconds on the shared CI runners.
  testTimeout: 180000,
  transformIgnorePatterns,
  transform: {
    '^.+\\.(t|j)sx?$': ['@swc/jest'],
  },
  verbose: true,
}
