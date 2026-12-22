import fs from 'fs'
import os from 'os'
import path from 'path'

import { findUpSync } from './findUp'

describe('findUpSync', () => {
  let root: string
  let nested: string

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'mzinga-find-up-'))
    nested = path.join(root, 'a', 'b')
    fs.mkdirSync(nested, { recursive: true })
    fs.writeFileSync(path.join(root, 'mzinga.config.ts'), '')
    fs.writeFileSync(path.join(root, 'a', '.env'), '')
    fs.mkdirSync(path.join(nested, 'tsconfig.json'))
  })

  afterAll(() => fs.rmSync(root, { force: true, recursive: true }))

  it('finds a file in the nearest parent directory', () => {
    expect(findUpSync('.env', { cwd: nested })).toBe(path.join(root, 'a', '.env'))
  })

  it('returns the first existing name of a list', () => {
    expect(findUpSync(['payload.config.ts', 'mzinga.config.ts'], { cwd: nested })).toBe(
      path.join(root, 'mzinga.config.ts'),
    )
  })

  it('skips directories with a matching name', () => {
    expect(findUpSync('tsconfig.json', { cwd: nested })).not.toBe(path.join(nested, 'tsconfig.json'))
  })

  it('accepts a matcher function', () => {
    const matcher = (directory: string) =>
      fs.existsSync(path.join(directory, 'mzinga.config.ts')) ? 'mzinga.config.ts' : undefined
    expect(findUpSync(matcher, { cwd: nested })).toBe(path.join(root, 'mzinga.config.ts'))
  })

  it('returns undefined when nothing matches', () => {
    expect(findUpSync('mzinga-find-up-missing-file', { cwd: nested })).toBeUndefined()
  })
})
