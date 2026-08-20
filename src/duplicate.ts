import type { Payload, PayloadRequest, Where } from 'payload'

import { hasIdentity } from './identity.js'
import type { ResolvedConfig, ReviewIdentity } from './types.js'

/**
 * The query that finds an earlier review of the same product by the same
 * person. Every status counts, so that a rejected review cannot be resubmitted
 * by writing it again.
 */
export const duplicateQuery = (
  identity: ReviewIdentity,
  product: number | string,
  exclude?: null | number | string,
): Where => {
  const owner: Where[] = []

  if (identity.customer !== null) {
    owner.push({ customer: { equals: identity.customer } })
  }

  if (identity.email !== null) {
    owner.push({ authorEmail: { equals: identity.email } })
  }

  return {
    and: [
      { product: { equals: product } },
      { or: owner },
      ...(exclude === undefined || exclude === null
        ? []
        : [{ id: { not_equals: exclude } } as Where]),
    ],
  }
}

export const duplicateExists = async (
  payload: Payload,
  config: ResolvedConfig,
  args: { exclude?: null | number | string; identity: ReviewIdentity; product: number | string },
  req?: PayloadRequest,
): Promise<boolean> => {
  if (!hasIdentity(args.identity)) {
    return false
  }

  const result = await payload.count({
    collection: config.reviewsSlug,
    overrideAccess: true,
    where: duplicateQuery(args.identity, args.product, args.exclude ?? null),
    ...(req ? { req } : {}),
  })

  return result.totalDocs > 0
}
