/**
 * @jest-environment node
 */
import { buildAdmin } from './build'

const run = jest.fn()
jest.mock('webpack', () => ({
  __esModule: true,
  default: (config: unknown, callback: (err: Error | null, stats?: unknown) => void) =>
    run(config, callback),
}))
jest.mock('../configs/prod', () => ({ getProdConfig: () => ({ mode: 'production' }) }))

const stats = (hasErrors: boolean) => ({ hasErrors: () => hasErrors, toString: () => 'stats' })

describe('buildAdmin', () => {
  beforeEach(() => {
    run.mockReset()
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('resolves once webpack has finished without errors', async () => {
    let finished = false
    run.mockImplementation((_config, callback) =>
      setTimeout(() => {
        finished = true
        callback(null, stats(false))
      }, 10),
    )
    await buildAdmin({ mzingaConfig: {} as never })
    expect(finished).toBe(true)
  })

  it('rejects when webpack reports compilation errors', async () => {
    run.mockImplementation((_config, callback) => callback(null, stats(true)))
    await expect(buildAdmin({ mzingaConfig: {} as never })).rejects.toThrow(
      'the admin UI build failed',
    )
  })

  it('rejects when webpack fails', async () => {
    run.mockImplementation((_config, callback) => callback(new Error('boom')))
    await expect(buildAdmin({ mzingaConfig: {} as never })).rejects.toThrow(
      'the admin UI build failed',
    )
  })
})
