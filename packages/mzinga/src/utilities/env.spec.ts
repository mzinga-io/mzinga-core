import {
  findDeprecatedEnv,
  publicEnv,
  readEnv,
  reportDeprecatedEnv,
  resetEnvDeprecationWarnings,
  warnDeprecatedEnvOnce,
} from './env'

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

describe('findDeprecatedEnv', () => {
  it('lists renamed server variables, public variables and the Zitadel names', () => {
    expect(
      findDeprecatedEnv({
        MZINGA_SECRET: 'new',
        PAYLOAD_ANALYZE_BUNDLE: 'true',
        PAYLOAD_CONFIG_PATH: 'old.ts',
        PAYLOAD_DROP_DATABASE: 'true',
        PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN: 'true',
        PAYLOAD_PUBLIC_SERVER_URL: 'http://localhost:3000',
        PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'client',
        PAYLOAD_URL: 'not read by Mzinga',
      }),
    ).toStrictEqual([
      { name: 'PAYLOAD_ANALYZE_BUNDLE', replacement: 'MZINGA_ANALYZE_BUNDLE' },
      { name: 'PAYLOAD_CONFIG_PATH', replacement: 'MZINGA_CONFIG_PATH' },
      { name: 'PAYLOAD_DROP_DATABASE', replacement: 'MZINGA_DROP_DATABASE' },
      {
        name: 'PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN',
        replacement: 'MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN',
      },
      { name: 'PAYLOAD_PUBLIC_SERVER_URL', replacement: 'MZINGA_PUBLIC_SERVER_URL' },
      { name: 'PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID', replacement: 'MZINGA_PUBLIC_OIDC_CLIENT_ID' },
    ])
  })

  it('ignores empty variables', () => {
    expect(findDeprecatedEnv({ PAYLOAD_PUBLIC_A: '', PAYLOAD_SECRET: '' })).toStrictEqual([])
  })
})

describe('reportDeprecatedEnv', () => {
  beforeEach(() => resetEnvDeprecationWarnings())

  const env = {
    PAYLOAD_CONFIG_PATH: 'old.ts',
    PAYLOAD_PUBLIC_SERVER_URL: 'http://localhost:3000',
  }

  it('logs one warning that names each variable and its replacement', () => {
    const logger = { warn: jest.fn() }
    reportDeprecatedEnv(logger, env)
    expect(logger.warn).toHaveBeenCalledTimes(1)
    const message: string = logger.warn.mock.calls[0][0]
    expect(message).toContain('PAYLOAD_CONFIG_PATH -> MZINGA_CONFIG_PATH')
    expect(message).toContain('PAYLOAD_PUBLIC_SERVER_URL -> MZINGA_PUBLIC_SERVER_URL')
    expect(message).toContain('Mzinga 3.0')
  })

  it('logs nothing when no deprecated variable is set', () => {
    const logger = { warn: jest.fn() }
    expect(reportDeprecatedEnv(logger, { MZINGA_SECRET: 'x' })).toStrictEqual([])
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('reports each variable once, and the reads that follow do not warn again', () => {
    const logger = { warn: jest.fn() }
    reportDeprecatedEnv(logger, env)
    expect(reportDeprecatedEnv(logger, env)).toStrictEqual([])
    expect(readEnv('CONFIG_PATH', logger, env)).toBe('old.ts')
    expect(warnDeprecatedEnvOnce('PAYLOAD_PUBLIC_SERVER_URL', 'x', logger)).toBe(false)
    expect(logger.warn).toHaveBeenCalledTimes(1)
  })

  it('leaves out the names a read already warned about', () => {
    const logger = { warn: jest.fn() }
    readEnv('CONFIG_PATH', logger, env)
    expect(reportDeprecatedEnv(logger, env)).toStrictEqual([
      { name: 'PAYLOAD_PUBLIC_SERVER_URL', replacement: 'MZINGA_PUBLIC_SERVER_URL' },
    ])
    expect(logger.warn).toHaveBeenCalledTimes(2)
  })
})
