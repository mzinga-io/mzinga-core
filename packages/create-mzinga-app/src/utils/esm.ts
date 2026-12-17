// degit and @sindresorhus/slugify are ESM-only. TypeScript (module Node16) only accepts them
// as dynamic imports from this CommonJS package; at runtime Node >= 22.12 loads them either way.
export const cloneTemplate = async (src: string, dest: string): Promise<void> => {
  const { default: degit } = await import('degit')
  await degit(src).clone(dest)
}

export const slugify = async (text: string): Promise<string> =>
  (await import('@sindresorhus/slugify')).default(text)
