const { fixupPluginRules } = require('@eslint/compat')

// eslint-plugin-react and eslint-plugin-jsx-a11y still call context methods that ESLint 10
// removed (for example context.getFilename()). fixupPluginRules adds them back.
// Both plugins must be registered with these exact objects everywhere.
module.exports = {
  jsxA11y: fixupPluginRules(require('eslint-plugin-jsx-a11y')),
  react: fixupPluginRules(require('eslint-plugin-react')),
}
