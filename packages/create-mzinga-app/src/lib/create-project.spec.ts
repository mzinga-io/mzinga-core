import fs from 'node:fs'
import path from 'path'
import type { BundlerType, CliArgs, DbType, ProjectTemplate } from '../types'
import { createProject } from './create-project'
import { bundlerPackages, dbPackages, editorPackages, mzingaVersion } from './packages'
import { getValidTemplates } from './templates'

const projectDir = path.resolve(__dirname, './tmp')
describe('createProject', () => {
  beforeAll(() => {
    console.log = jest.fn()
  })

  beforeEach(() => {
    fs.rmSync(projectDir, { force: true, recursive: true })
  })
  afterEach(() => {
    fs.rmSync(projectDir, { force: true, recursive: true })
  })

  describe('#createProject', () => {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    const args = {
      _: ['project-name'],
      '--db': 'mongodb',
      '--no-deps': true,
    } as CliArgs
    const packageManager = 'yarn'

    it('creates starter project', async () => {
      const projectName = 'starter-project'
      const template = getValidTemplates().find((t) => t.name === 'blank')
      await createProject({
        cliArgs: args,
        projectName,
        projectDir,
        template,
        packageManager,
      })

      const packageJsonPath = path.resolve(projectDir, 'package.json')
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))

      // Check package name and description
      expect(packageJson.name).toEqual(projectName)
    })

    // mzinga-io/mzinga-core-plugin-template does not exist (yet): `-t plugin` can't work.
    it.skip('creates plugin template', async () => {
      const projectName = 'plugin'
      const template: ProjectTemplate = {
        name: 'plugin',
        type: 'plugin',
        url: 'https://github.com/mzinga-io/mzinga-core-plugin-template',
        description: 'Template for creating a Mzinga plugin',
      }
      await createProject({
        cliArgs: args,
        projectName,
        projectDir,
        template,
        packageManager,
      })

      const packageJsonPath = path.resolve(projectDir, 'package.json')
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))

      // Check package name and description
      expect(packageJson.name).toEqual(projectName)
    })

    describe('db adapters and bundlers', () => {
      const templates = getValidTemplates()

      it.each([
        ['blank', 'mongodb', 'webpack'],
        ['website', 'mongodb', 'webpack'],
        ['ecommerce', 'mongodb', 'webpack'],
      ])('update config and deps: %s, %s, %s', async (templateName, db, bundler) => {
        const projectName = 'starter-project'

        const template = templates.find((t) => t.name === templateName)

        await createProject({
          cliArgs: args,
          projectName,
          projectDir,
          template,
          packageManager,
          dbDetails: {
            dbUri: `${db}://localhost:27017/create-project-test`,
            type: db as DbType,
          },
        })

        const dbReplacement = dbPackages[db as DbType]
        const bundlerReplacement = bundlerPackages[bundler as BundlerType]
        const editorReplacement = editorPackages['slate']

        const packageJsonPath = path.resolve(projectDir, 'package.json')
        const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))

        // Check deps
        expect(packageJson.dependencies['mzinga']).toEqual(mzingaVersion)
        expect(packageJson.dependencies['payload']).toBeUndefined()
        expect(
          Object.keys(packageJson.dependencies).filter((n) => n.startsWith('@payloadcms/')),
        ).toHaveLength(0)
        expect(packageJson.dependencies[dbReplacement.packageName]).toEqual(dbReplacement.version)

        // Should only have one db adapter
        expect(
          Object.keys(packageJson.dependencies).filter((n) => n.startsWith('@mzinga/db-')),
        ).toHaveLength(1)

        expect(packageJson.dependencies[bundlerReplacement.packageName]).toEqual(
          bundlerReplacement.version,
        )
        expect(packageJson.dependencies[editorReplacement.packageName]).toEqual(
          editorReplacement.version,
        )

        // Website and ecommerce templates have their config in src/payload
        const payloadConfigPath = [
          'src/mzinga.config.ts',
          'src/mzinga/mzinga.config.ts',
          'src/payload.config.ts',
          'src/payload/payload.config.ts',
        ]
          .map((p) => path.resolve(projectDir, p))
          .find((p) => fs.existsSync(p))
        const content = fs.readFileSync(payloadConfigPath, 'utf-8')

        // Check payload.config.ts
        expect(content).not.toContain('// database-adapter-import')
        expect(content).toContain(dbReplacement.importReplacement)

        expect(content).not.toContain('// database-adapter-config-start')
        expect(content).not.toContain('// database-adapter-config-end')
        expect(content).toContain(dbReplacement.configReplacement.join('\n'))

        expect(content).not.toContain('// bundler-config-import')
        expect(content).toContain(bundlerReplacement.importReplacement)

        expect(content).not.toContain('// bundler-config')
        expect(content).toContain(bundlerReplacement.configReplacement)
      })
    })
  })

  describe('Templates', () => {
    it.todo('Verify that all templates are valid')
    // Loop through all templates.ts that should have replacement comments, and verify that they are present
  })
})
