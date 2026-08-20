import { timingSafeEqual } from 'node:crypto'
import type { Endpoint, PayloadRequest } from 'payload'

import { rebuildProductRatings } from './aggregate.js'
import type { ResolvedConfig } from './types.js'

const secretMatches = (given: string, expected: string): boolean => {
  const left = Buffer.from(given)
  const right = Buffer.from(expected)

  return left.length === right.length && timingSafeEqual(left, right)
}

const authorised = (req: PayloadRequest, config: ResolvedConfig): boolean => {
  if (req.user) {
    return true
  }

  if (!config.rebuildSecret) {
    return false
  }

  const header = req.headers?.get('authorization') ?? ''
  const prefix = 'Bearer '

  return header.startsWith(prefix) && secretMatches(header.slice(prefix.length), config.rebuildSecret)
}

export const rebuildEndpoint = (config: ResolvedConfig): Endpoint => ({
  handler: async (req) => {
    if (!authorised(req, config)) {
      return Response.json({ message: 'Not allowed to rebuild ratings.' }, { status: 401 })
    }

    try {
      const rebuilt = await rebuildProductRatings(req.payload, config)

      return Response.json({ rebuilt })
    } catch (error) {
      req.payload.logger.error({
        err: error,
        msg: 'payload-reviews: the rating rebuild did not finish',
      })

      return Response.json({ message: 'The rating rebuild did not finish.' }, { status: 500 })
    }
  },
  method: 'post',
  path: config.rebuildEndpointPath,
})
