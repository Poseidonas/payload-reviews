import { normaliseEmail, relationshipID } from './text.js'
import type { ReviewDocument, ReviewIdentity } from './types.js'

/**
 * Who a review belongs to. Both halves can be present, and at least one has to
 * be for the review to be matched against any order.
 */
export const reviewIdentity = (review: Partial<ReviewDocument>): ReviewIdentity => ({
  customer: relationshipID(review.customer),
  email: normaliseEmail(review.authorEmail),
})

export const hasIdentity = (identity: ReviewIdentity): boolean =>
  identity.customer !== null || identity.email !== null
