import type { SanitizedConfig } from 'mzinga/config'
// @ts-expect-error
import type { InlineConfig } from 'vite'

import { getViteConfig } from '../config'

type BuildAdminType = (options: {
  mzingaConfig: SanitizedConfig
  viteConfig: InlineConfig
}) => Promise<void>
export const buildAdmin: BuildAdminType = async ({ mzingaConfig, viteConfig: viteConfigArg }) => {
  const vite = await import('vite')
  const viteConfig = await getViteConfig(mzingaConfig)

  try {
    await vite.build(viteConfig)
  } catch (e) {
    console.error(e)
    throw new Error('Error: there was an error building the vite prod config.')
  }
}
