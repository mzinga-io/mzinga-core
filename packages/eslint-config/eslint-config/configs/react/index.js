const { jsxA11y, react } = require('./plugins.js')
const reactHooks = require('eslint-plugin-react-hooks')
const globals = require('globals')

const reactA11yRules = require('./rules/react-a11y.js')
const reactRules = require('./rules/react.js')

/** @type {import('eslint').Linter.Config} */
module.exports = {
  name: '@mzinga/eslint-config/react',
  languageOptions: {
    globals: {
      ...globals.browser,
    },
    parserOptions: {
      ecmaFeatures: {
        jsx: true,
      },
    },
  },
  plugins: {
    'jsx-a11y': jsxA11y,
    react,
    'react-hooks': reactHooks,
  },
  rules: {
    ...reactA11yRules.rules,
    ...reactRules.rules,
  },
  settings: {
    ...reactRules.settings,
  },
}
