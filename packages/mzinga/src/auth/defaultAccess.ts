import type { MzingaRequest } from '../express/types'

export default ({ req: { user } }: { req: MzingaRequest }): boolean => Boolean(user)
