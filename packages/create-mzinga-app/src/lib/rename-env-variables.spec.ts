import fs from 'node:fs'
import os from 'node:os'
import path from 'path'

import { mzingaVersion } from './packages'
import { renameEnvVariables, renameProjectEnvVariables } from './rename-env-variables'
import { writeEnvFile } from './write-env-file'

describe('renameEnvVariables', () => {
  it('renames the old secret and config path variables', () => {
    expect(
      renameEnvVariables(
        'secret: process.env.PAYLOAD_SECRET, key: process.env.PAYLOAD_SECRET_KEY, PAYLOAD_CONFIG_PATH=src/payload.config.ts',
      ),
    ).toBe(
      'secret: process.env.MZINGA_SECRET, key: process.env.MZINGA_SECRET, MZINGA_CONFIG_PATH=src/payload.config.ts',
    )
  })

  it('leaves other variables alone', () => {
    expect(renameEnvVariables('PAYLOAD_PUBLIC_SERVER_URL=x MY_PAYLOAD_SECRETS=y')).toBe(
      'PAYLOAD_PUBLIC_SERVER_URL=x MY_PAYLOAD_SECRETS=y',
    )
  })
})

describe('renameProjectEnvVariables and writeEnvFile', () => {
  let projectDir: string

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'create-mzinga-app-'))
    fs.mkdirSync(path.join(projectDir, 'src'))
    fs.mkdirSync(path.join(projectDir, 'node_modules'))
    fs.writeFileSync(
      path.join(projectDir, 'package.json'),
      JSON.stringify({ scripts: { dev: 'cross-env PAYLOAD_CONFIG_PATH=src/payload.config.ts' } }),
    )
    fs.writeFileSync(
      path.join(projectDir, 'src/server.ts'),
      'payload.init({ secret: process.env.PAYLOAD_SECRET })',
    )
    fs.writeFileSync(path.join(projectDir, 'node_modules/x.js'), 'process.env.PAYLOAD_SECRET')
    fs.writeFileSync(
      path.join(projectDir, '.env.example'),
      'DATABASE_URI=mongodb://127.0.0.1/example\nPAYLOAD_SECRET=YOUR_SECRET_HERE\n',
    )
  })

  afterEach(() => fs.rmSync(projectDir, { force: true, recursive: true }))

  const read = (file: string) => fs.readFileSync(path.join(projectDir, file), 'utf8')

  it('renames the variables in the project files, not in node_modules', async () => {
    await renameProjectEnvVariables(projectDir)
    expect(read('package.json')).toContain('MZINGA_CONFIG_PATH=src/payload.config.ts')
    expect(read('src/server.ts')).toContain('process.env.MZINGA_SECRET')
    expect(read('node_modules/x.js')).toBe('process.env.PAYLOAD_SECRET')
  })

  it('writes MZINGA_SECRET to .env', async () => {
    await renameProjectEnvVariables(projectDir)
    await writeEnvFile({
      databaseUri: 'mongodb://127.0.0.1/project',
      payloadSecret: 'generated',
      projectDir,
      template: { name: 'blank', type: 'starter', url: 'unused' },
    })
    expect(read('.env')).toBe('DATABASE_URI=mongodb://127.0.0.1/project\nMZINGA_SECRET=generated')
  })

  it('writes MZINGA_SECRET to .env without a .env.example', async () => {
    fs.rmSync(path.join(projectDir, '.env.example'))
    await writeEnvFile({
      databaseUri: 'mongodb://127.0.0.1/project',
      payloadSecret: 'generated',
      projectDir,
      template: { name: 'blank', type: 'starter', url: 'unused' },
    })
    expect(read('.env')).toBe('MONGODB_URI=mongodb://127.0.0.1/project\nMZINGA_SECRET=generated')
  })
})

describe('mzingaVersion', () => {
  it('is the version of create-mzinga-app', () => {
    const { version } = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8'),
    )
    expect(mzingaVersion).toBe(`^${version}`)
  })
})
