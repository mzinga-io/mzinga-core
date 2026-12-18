import fs from 'node:fs/promises'
import path from 'path'

/**
 * Old variable names the templates may still use, and their Mzinga names.
 * Renamed everywhere in the project, so the code and the `.env` file agree.
 */
const RENAMES: [RegExp, string][] = [
  [/\bPAYLOAD_SECRET(?:_KEY)?\b/g, 'MZINGA_SECRET'],
  [/\bPAYLOAD_CONFIG_PATH\b/g, 'MZINGA_CONFIG_PATH'],
]

const TEXT_FILE = /(?:\.[cm]?[jt]sx?|\.json|\.ya?ml|\.md|\.example|^Dockerfile|^\.env.*)$/

const SKIPPED_DIRS = new Set(['.git', 'build', 'dist', 'node_modules'])

/** Replaces the old variable names in a text. */
export const renameEnvVariables = (text: string): string =>
  RENAMES.reduce((result, [pattern, name]) => result.replace(pattern, name), text)

const listFiles = async (dir: string): Promise<string[]> => {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : listFiles(fullPath)
      return entry.isFile() && TEXT_FILE.test(entry.name) ? [fullPath] : []
    }),
  )
  return nested.flat()
}

/**
 * Renames the old `PAYLOAD_*` variables (`PAYLOAD_SECRET`,
 * `PAYLOAD_CONFIG_PATH`) to their `MZINGA_*` names in the project's text
 * files. Returns the files it changed.
 */
export async function renameProjectEnvVariables(projectDir: string): Promise<string[]> {
  const changed: string[] = []
  for (const file of await listFiles(projectDir)) {
    const content = await fs.readFile(file, 'utf8')
    const renamed = renameEnvVariables(content)
    if (renamed !== content) {
      await fs.writeFile(file, renamed)
      changed.push(file)
    }
  }
  return changed
}
