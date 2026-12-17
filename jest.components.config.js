module.exports = {
  moduleNameMapper: {
    '\\.(css|scss)$': '<rootDir>/packages/mzinga/src/bundlers/mocks/emptyModule.js',
    '\\.(jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|mp4|webm|wav|mp3|m4a|aac|oga)$':
      '<rootDir>/packages/mzinga/src/bundlers/mocks/fileMock.js',
  },
  setupFilesAfterEnv: ['./test/componentsSetup.js'],
  testEnvironment: 'jsdom',
  testPathIgnorePatterns: ['node_modules', 'dist'],
  // jose and @faceless-ui are ESM-only: transform them like the sources.
  transformIgnorePatterns: [
    '/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(jose|@faceless-ui/[^/]+)/)',
  ],
  testRegex:
    '(/src/admin/.*|/plugin-export-collections/src/.*|/plugin-oidc/src/.*)\\.(test|spec)\\.[jt]sx?$',
  testTimeout: 15000,
  transform: {
    '^.+\\.(t|j)sx?$': ['@swc/jest'],
  },
  verbose: true,
}
