import type { Response } from 'express'

import express from 'express'

import type { Config } from '../../../packages/mzinga/src/config/types'
import type { MzingaRequest } from '../../../packages/mzinga/src/express/types'

import { applicationEndpoint, rootEndpoint } from '../shared'

export const endpoints: Config['endpoints'] = [
  {
    path: `/${applicationEndpoint}`,
    method: 'post',
    handler: (req: MzingaRequest, res: Response): void => {
      res.json(req.body)
    },
  },
  {
    path: `/${applicationEndpoint}`,
    method: 'get',
    handler: (req: MzingaRequest, res: Response): void => {
      res.json({ message: 'Hello, world!' })
    },
  },
  {
    path: `/${applicationEndpoint}/i18n`,
    method: 'get',
    handler: (req: MzingaRequest, res: Response): void => {
      res.json({ message: req.t('general:backToDashboard') })
    },
  },
  {
    path: `/${rootEndpoint}`,
    method: 'get',
    root: true,
    handler: (req: MzingaRequest, res: Response): void => {
      res.json({ message: 'Hello, world!' })
    },
  },
  {
    path: `/${rootEndpoint}`,
    method: 'post',
    root: true,
    handler: [
      express.json({ type: 'application/json' }),
      (req: MzingaRequest, res: Response): void => {
        res.json(req.body)
      },
    ],
  },
]
