import * as util from 'node:util'

type Format = 'bold' | 'dim' | 'green' | 'red' | 'underline' | 'yellow'

/**
 * `util.styleText` (Node >= 20.12): colours only when the output supports them and honours
 * NO_COLOR / FORCE_COLOR. Typed here because the workspace's root @types/node predates it.
 */
export const styleText = (
  util as unknown as { styleText: (format: Format, text: string) => string }
).styleText
