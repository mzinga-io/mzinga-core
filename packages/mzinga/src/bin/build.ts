import loadConfig from '../config/load'

export const build = async (): Promise<void> => {
  const config = await loadConfig() // Will throw its own error if it fails

  await config.admin.bundler.build(config)
}

// when build.js is launched directly
if (module.id === require.main.id) {
  build().catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
