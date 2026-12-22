import fs from 'fs'
import path from 'path'

type Matcher = ((directory: string) => string | undefined) | string | string[]

const isFile = (filePath: string): boolean => {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

/**
 * Walks up from `cwd` (default: the working directory) to the filesystem root and returns the
 * first match: the first of the given file names that exists as a file, or the first path a
 * matcher function returns. Replaces the `find-up` package, which is ESM-only from v6.
 */
export const findUpSync = (
  matcher: Matcher,
  { cwd = process.cwd() }: { cwd?: string } = {},
): string | undefined => {
  let directory = path.resolve(cwd)

  for (;;) {
    const found =
      typeof matcher === 'function'
        ? matcher(directory)
        : (Array.isArray(matcher) ? matcher : [matcher])
            .map((name) => path.join(directory, name))
            .find(isFile)

    if (found) {
      return path.resolve(directory, found)
    }

    const parent = path.dirname(directory)
    if (parent === directory) {
      return undefined
    }
    directory = parent
  }
}
