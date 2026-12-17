module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/src/**/?(*.)+(spec|test|it-test).[tj]s?(x)'],
  testTimeout: 10000,
  // degit and slugify are ESM-only: transform them like the sources.
  transformIgnorePatterns: [
    '/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(degit|@sindresorhus|escape-string-regexp)/)',
  ],
  transform: {
    '^.+\\.(t|j)sx?$': ['@swc/jest'],
  },
  verbose: true,
}
