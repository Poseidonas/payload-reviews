import { APIError } from 'payload'
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
  PayloadRequest,
} from 'payload'

import { writeProductRating } from './aggregate.js'
import { duplicateExists } from './duplicate.js'
import { reviewIdentity } from './identity.js'
import { normaliseEmail, relationshipID, sanitiseText, wholeNumber } from './text.js'
import type { ResolvedConfig, ReviewDocument } from './types.js'
import { verifyPurchase } from './verify.js'

const identityFields = ['authorEmail', 'customer', 'product']

const isAdmin = async (config: ResolvedConfig, req: PayloadRequest): Promise<boolean> => {
  try {
    const allowed = await config.adminAccess({ req } as Parameters<ResolvedConfig['adminAccess']>[0])

    return allowed === true
  } catch {
    return false
  }
}

/**
 * Caps the text a review carries, settles its status and its verified purchase
 * flag, and refuses a second review of the same product by the same person.
 */
export const prepareReview = (
  config: ResolvedConfig,
): CollectionBeforeChangeHook<ReviewDocument> => {
  const hook: CollectionBeforeChangeHook<ReviewDocument> = async ({
    data,
    operation,
    originalDoc,
    req,
  }) => {
    if (config.disabled) {
      return data
    }

    const next: Record<string, unknown> = { ...data }

    if ('authorName' in data) {
      next.authorName = sanitiseText(data.authorName, config.nameMaxLength)
    }

    if ('title' in data) {
      next.title = sanitiseText(data.title, config.titleMaxLength)
    }

    if ('body' in data) {
      next.body = sanitiseText(data.body, config.bodyMaxLength, { multiline: true })
    }

    if ('authorEmail' in data) {
      next.authorEmail = normaliseEmail(data.authorEmail)
    }

    if ('rating' in data) {
      next.rating = wholeNumber(data.rating)
    }

    if (operation === 'create' && !(await isAdmin(config, req))) {
      next.status = config.startingStatus
    }

    const merged = { ...(originalDoc ?? {}), ...next } as ReviewDocument
    const product = relationshipID(merged.product)
    const touched = operation === 'create' || identityFields.some((field) => field in data)

    if (product === null || !touched) {
      return next
    }

    const identity = reviewIdentity(merged)

    if (config.oneReviewPerCustomer) {
      const exclude = originalDoc ? relationshipID(originalDoc.id) : null
      const already = await duplicateExists(
        req.payload,
        config,
        { exclude, identity, product },
        req,
      )

      if (already) {
        throw new APIError('This product has already been reviewed by this customer.', 400)
      }
    }

    next.verifiedPurchase = await verifyPurchase(req.payload, config, { identity, product }, req)

    return next
  }

  return hook
}

const recount = async (
  config: ResolvedConfig,
  req: PayloadRequest,
  products: (null | number | string)[],
): Promise<void> => {
  const seen = new Set<string>()

  for (const product of products) {
    if (product === null || seen.has(String(product))) {
      continue
    }

    seen.add(String(product))

    try {
      await writeProductRating(req.payload, config, product, req)
    } catch (error) {
      req.payload.logger.error(
        `payload-reviews: could not update the rating of product ${String(product)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
  }
}

/**
 * Recounts the product every time a review is written, whatever changed. The
 * aggregate is never adjusted by a delta, so it cannot drift away from the rows.
 */
export const recountAfterChange = (
  config: ResolvedConfig,
): CollectionAfterChangeHook<ReviewDocument> => {
  const hook: CollectionAfterChangeHook<ReviewDocument> = async ({ doc, previousDoc, req }) => {
    if (config.disabled) {
      return doc
    }

    await recount(config, req, [relationshipID(doc.product), relationshipID(previousDoc?.product)])

    return doc
  }

  return hook
}

export const recountAfterDelete = (
  config: ResolvedConfig,
): CollectionAfterDeleteHook<ReviewDocument> => {
  const hook: CollectionAfterDeleteHook<ReviewDocument> = async ({ doc, req }) => {
    if (config.disabled) {
      return doc
    }

    await recount(config, req, [relationshipID(doc.product)])

    return doc
  }

  return hook
}
