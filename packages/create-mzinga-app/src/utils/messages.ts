import path from 'path'
import { styleText } from 'node:util'

import type { ProjectTemplate } from '../types'

import { getValidTemplates } from '../lib/templates'
import { symbols } from './log'

const header = (message: string): string =>
  `${styleText('yellow', symbols.star)} ${styleText('bold', message)}`

const bold = (text: string): string => styleText('bold', text)
const dim = (text: string): string => styleText('dim', text)
const underline = (text: string): string => styleText('underline', text)

export const welcomeMessage = `
  ${styleText('green', "Welcome to MZinga. Let's create a project! ")}
`

const spacer = ' '.repeat(8)

export function helpMessage(): string {
  const validTemplates = getValidTemplates()
  return `
  ${bold('USAGE')}

      ${dim('$')} ${bold('npx create-mzinga-app')}
      ${dim('$')} ${bold('npx create-mzinga-app')} my-project
      ${dim('$')} ${bold('npx create-mzinga-app')} -n my-project -t blog

  ${bold('OPTIONS')}

      -n     ${underline('my-mzinga-app')}         Set project name
      -t     ${underline('template_name')}          Choose specific template

        ${dim(`Available templates: ${formatTemplates(validTemplates)}`)}

      --use-npm                     Use npm to install dependencies
      --use-yarn                    Use yarn to install dependencies
      --use-pnpm                    Use pnpm to install dependencies
      --no-deps                     Do not install any dependencies
      -h                            Show help
`
}

function formatTemplates(templates: ProjectTemplate[]) {
  return `\n\n${spacer}${templates
    .map((t) => `${t.name}${' '.repeat(28 - t.name.length)}${t.description}`)
    .join(`\n${spacer}`)}`
}

export function successMessage(projectDir: string, packageManager: string): string {
  return `
  ${header('Launch Application:')}

    - cd ${projectDir}
    - ${
      packageManager === 'yarn' ? 'yarn' : 'npm run'
    } dev or follow directions in ${createTerminalLink(
      'README.md',
      `file://${path.resolve(projectDir, 'README.md')}`,
    )}

  ${header('Documentation:')}

    - ${createTerminalLink(
      'Getting Started',
      'https://mzinga.io/docs/getting-started/what-is-mzinga',
    )}
    - ${createTerminalLink('Configuration', 'https://mzinga.io/docs/configuration/overview')}

`
}

// Plain text works in every terminal (terminal-link printed this for terminals without hyperlinks)
function createTerminalLink(text: string, url: string) {
  return `${text}: ${url}`
}
