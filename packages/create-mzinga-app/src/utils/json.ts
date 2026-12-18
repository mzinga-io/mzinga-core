import fs from 'node:fs/promises'

export const readJson = async <T = any>(file: string): Promise<T> =>
  JSON.parse(await fs.readFile(file, 'utf8')) as T

export const writeJson = async (file: string, data: unknown): Promise<void> => {
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`)
}
