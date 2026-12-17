import { styleText } from 'node:util'

// Same symbols as the `figures` package, with its fallbacks for terminals without Unicode support.
const unicode =
  process.platform !== 'win32' ||
  Boolean(process.env.WT_SESSION) ||
  process.env.TERM_PROGRAM === 'vscode' ||
  process.env.TERM === 'xterm-256color'

export const symbols = {
  cross: unicode ? '✖' : '×',
  info: unicode ? 'ℹ' : 'i',
  star: unicode ? '★' : '*',
  tick: unicode ? '✔' : '√',
}

export const success = (message: string): void => {
  console.log(`${styleText('green', symbols.tick)} ${styleText('bold', message)}`)
}

export const warning = (message: string): void => {
  console.log(styleText('yellow', '? ') + styleText('bold', message))
}

export const info = (message: string): void => {
  console.log(`${styleText('yellow', symbols.info)} ${styleText('bold', message)}`)
}

export const error = (message: string): void => {
  console.log(`${styleText('red', symbols.cross)} ${styleText('bold', message)}`)
}
