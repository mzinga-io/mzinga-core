import { exec } from 'node:child_process'
import fs from 'node:fs/promises'
import { promisify } from 'node:util'
import path from 'path'

import type { CliArgs, DbDetails, PackageManager, ProjectTemplate } from '../types'

import { cloneTemplate } from '../utils/esm'
import { readJson, writeJson } from '../utils/json'
import { error, info, success, warning } from '../utils/log'
import { styleText } from '../utils/style'
import { configurePayloadConfig } from './configure-mzinga-config'
import { renameProjectEnvVariables } from './rename-env-variables'

const execAsync = promisify(exec)

async function createOrFindProjectDir(projectDir: string): Promise<void> {
  await fs.mkdir(projectDir, { recursive: true })
}

async function installDeps(args: {
  cliArgs: CliArgs
  packageManager: PackageManager
  projectDir: string
}): Promise<boolean> {
  const { cliArgs, packageManager, projectDir } = args
  if (cliArgs['--no-deps']) {
    return true
  }
  let installCmd = 'npm install --legacy-peer-deps'

  if (packageManager === 'yarn') {
    installCmd = 'yarn'
  } else if (packageManager === 'pnpm') {
    installCmd = 'pnpm install'
  }

  try {
    // Fixed command, no user input: a shell resolves npm.cmd/yarn.cmd/pnpm.cmd on Windows.
    await execAsync(installCmd, {
      cwd: path.resolve(projectDir),
      maxBuffer: 64 * 1024 * 1024,
    })
    return true
  } catch (err: unknown) {
    console.log({ err })
    return false
  }
}

export async function createProject(args: {
  cliArgs: CliArgs
  dbDetails?: DbDetails
  packageManager: PackageManager
  projectDir: string
  projectName: string
  template: ProjectTemplate
}): Promise<void> {
  const { cliArgs, dbDetails, packageManager, projectDir, projectName, template } = args

  await createOrFindProjectDir(projectDir)

  console.log(`\n  Creating project in ${styleText('green', path.resolve(projectDir))}\n`)
  if ('url' in template) {
    await cloneTemplate(template.url, projectDir)
  }

  await updatePackageJSON({ projectDir, projectName })
  if (template.type === 'starter') await renameProjectEnvVariables(projectDir)
  await configurePayloadConfig({ dbDetails, projectDir })

  // Remove the template's yarn.lock: the dependencies changed.
  await fs.rm(path.resolve(projectDir, 'yarn.lock'), { force: true })

  if (!cliArgs['--no-deps']) info('Installing dependencies...')
  const result = await installDeps({ cliArgs, packageManager, projectDir })
  if (result) {
    success('Dependencies installed')
  } else {
    error('Error installing dependencies')
  }
}

export async function updatePackageJSON(args: {
  projectDir: string
  projectName: string
}): Promise<void> {
  const { projectDir, projectName } = args
  const packageJsonPath = path.resolve(projectDir, 'package.json')
  try {
    const packageObj = await readJson(packageJsonPath)
    packageObj.name = projectName
    await writeJson(packageJsonPath, packageObj)
  } catch (err: unknown) {
    warning('Unable to update name in package.json')
  }
}
