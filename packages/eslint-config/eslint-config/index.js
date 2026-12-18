const js = require('@eslint/js')
const prettier = require('eslint-config-prettier/flat')
const importX = require('eslint-plugin-import-x')
const n = require('eslint-plugin-n')
const perfectionist = require('eslint-plugin-perfectionist')
const reactPlugin = require('eslint-plugin-react')
const reactHooks = require('eslint-plugin-react-hooks')
const regexp = require('eslint-plugin-regexp')
const globals = require('globals')
const tseslint = require('typescript-eslint')

const jestConfig = require('./configs/jest/index.js')
const { react } = require('./configs/react/plugins.js')
const reactConfig = require('./configs/react/index.js')

/**
 * Shared flat config (ESLint 9+). Use it from an `eslint.config.js`:
 *
 *   const mzinga = require('@mzinga/eslint-config')
 *   module.exports = [...mzinga, { languageOptions: { parserOptions: { tsconfigRootDir: __dirname } } }]
 *
 * @type {import('eslint').Linter.Config[]}
 */
module.exports = [
  js.configs.recommended,
  perfectionist.configs['recommended-natural'],
  ...tseslint.configs.recommendedTypeChecked,
  regexp.configs.recommended,
  {
    ...reactPlugin.configs.flat.recommended,
    plugins: { react },
  },
  reactHooks.configs.flat.recommended,
  jestConfig,
  reactConfig,
  prettier,
  {
    name: '@mzinga/eslint-config/base',
    languageOptions: {
      ecmaVersion: 'latest',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
        projectService: true,
      },
      sourceType: 'module',
    },
    plugins: {
      'import-x': importX,
      n,
    },
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/consistent-type-imports': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',

      // Type-aware any rules:
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      // This rule doesn't work well in .tsx files
      '@typescript-eslint/no-misused-promises': 'off',
      // Type-aware any rules end

      // ts-expect should always be preferred over ts-ignore
      '@typescript-eslint/prefer-ts-expect-error': 'warn',

      // This rule makes no sense when overriding class methods.
      'class-methods-use-this': 'off',

      // By default, it errors for unused variables. This is annoying, warnings are enough.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^ignore',
        },
      ],

      '@typescript-eslint/no-use-before-define': 'off',
      'arrow-body-style': 0,
      'import-x/prefer-default-export': 'off',
      'no-console': 'warn',
      'no-sparse-arrays': 'off',
      'no-underscore-dangle': 'off',
      'no-use-before-define': 'off',
      'object-shorthand': 'warn',
      'react/no-unused-prop-types': 'off',
      'react/prop-types': 'off',
      'react/require-default-props': 'off',

      'perfectionist/sort-objects': [
        'error',
        {
          type: 'natural',
          order: 'asc',
          partitionByComment: true,
          groups: ['top', 'unknown'],
          customGroups: [
            {
              groupName: 'top',
              elementNamePattern: '^(?:_id|id|name|slug|type)$',
            },
          ],
        },
      ],
    },
  },
  {
    name: '@mzinga/eslint-config/javascript',
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
]
