import { publicEnv, readEnv, resetEnvDeprecationWarnings } from './env'

describe('readEnv', () => {
  beforeEach(() => resetEnvDeprecationWarnings())

  it('prefers MZINGA_* over PAYLOAD_*', () => {
    const logger = { warn: jest.fn() }
    const env = { MZINGA_CONFIG_PATH: 'new.ts', PAYLOAD_CONFIG_PATH: 'old.ts' }
    expect(readEnv('CONFIG_PATH', logger, env)).toBe('new.ts')
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('falls back to PAYLOAD_* with one warning per name', () => {
    const logger = { warn: jest.fn() }
    const env = { MZINGA_SECRET: '', PAYLOAD_SECRET: 'legacy' }
    expect(readEnv('SECRET', logger, env)).toBe('legacy')
    expect(readEnv('SECRET', logger, env)).toBe('legacy')
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn.mock.calls[0][0]).toContain('MZINGA_SECRET')
  })

  it('returns undefined when neither is set', () => {
    expect(readEnv('TS_OUTPUT_PATH', { warn: jest.fn() }, {})).toBeUndefined()
  })
})

describe('publicEnv', () => {
  it('exposes public variables under both prefixes, the MZINGA_PUBLIC_ value first', () => {
    expect(
      publicEnv({
        MZINGA_PUBLIC_A: 'new',
        MZINGA_SECRET: 'never',
        PAYLOAD_PUBLIC_A: 'old',
        PAYLOAD_PUBLIC_B: 'b',
        PAYLOAD_SECRET: 'never',
      }),
    ).toEqual({
      MZINGA_PUBLIC_A: 'new',
      MZINGA_PUBLIC_B: 'b',
      PAYLOAD_PUBLIC_A: 'new',
      PAYLOAD_PUBLIC_B: 'b',
    })
  })
})
