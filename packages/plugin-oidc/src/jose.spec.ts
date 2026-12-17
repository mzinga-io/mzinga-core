describe('jose loading', () => {
  afterEach(() => {
    jest.resetModules()
    jest.dontMock('jose')
  })

  it('is not loaded when the plugin is imported, only on the first bearer token', () => {
    // Stands in for runtimes that can't require() an ES module.
    jest.doMock('jose', () => {
      throw new Error('jose loaded')
    })
    jest.isolateModules(() => {
      expect(() => require('./index')).not.toThrow()
      const { loadJose } = require('./jose')
      expect(() => loadJose()).toThrow('jose loaded')
    })
  })
})
