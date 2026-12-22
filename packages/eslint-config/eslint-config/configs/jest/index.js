const jest = require('eslint-plugin-jest')
const jestDom = require('eslint-plugin-jest-dom')
const globals = require('globals')

const jestRules = require('./rules/jest.js')
const jestDomRules = require('./rules/jest-dom.js')

/** @type {import('eslint').Linter.Config} */
module.exports = {
  name: '@mzinga/eslint-config/jest',
  languageOptions: {
    globals: {
      ...globals.jest,
    },
  },
  plugins: {
    jest,
    'jest-dom': jestDom,
  },
  rules: {
    ...jestRules.rules,
    ...jestDomRules.rules,
  },
}
