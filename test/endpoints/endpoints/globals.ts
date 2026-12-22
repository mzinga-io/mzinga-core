import type { Response } from 'express'

import type { MzingaRequest } from '../../../packages/mzinga/src/express/types'
import type { GlobalConfig } from '../../../packages/mzinga/src/globals/config/types'

import { globalEndpoint } from '../shared'

export const globalEndpoints: GlobalConfig['endpoints'] = [
  {
    path: `/${globalEndpoint}`,
    method: 'post',
    handler: (req: MzingaRequest, res: Response): void => {
      res.json(req.body)
    },
  },
]
