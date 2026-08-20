import type { Payload, PayloadRequest, Where } from 'payload'

import { hasIdentity } from './identity.js'
import type { ResolvedConfig, ReviewIdentity } from './types.js'

/**
 * The query that decides the verified purchase flag: an order that counts as
 * paid, belonging to this person, carrying this product on one of its lines.
 */
export const purchaseQuery = (
  config: ResolvedConfig,
  identity: ReviewIdentity,
  product: number | string,
): Where => {
  const owner: Where[] = []

  if (identity.customer !== null) {
    owner.push({ customer: { equals: identity.customer } })
  }

  if (identity.email !== null) {
    owner.push({ customerEmail: { equals: identity.email } })
  }

  return {
    and: [
      { status: { in: config.purchaseStatuses } },
      { 'items.product': { equals: product } },
      { or: owner },
    ],
  }
}

/**
 * Whether this person has an order that counts as paid carrying this product.
 * Somebody with neither a customer nor an address is never verified.
 */
export const verifyPurchase = async (
  payload: Payload,
  config: ResolvedConfig,
  args: { identity: ReviewIdentity; product: number | string },
  req?: PayloadRequest,
): Promise<boolean> => {
  if (!hasIdentity(args.identity)) {
    return false
  }

  const result = await payload.count({
    collection: config.ordersSlug,
    overrideAccess: true,
    where: purchaseQuery(config, args.identity, args.product),
    ...(req ? { req } : {}),
  })

  return result.totalDocs > 0
}
