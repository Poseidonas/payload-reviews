import type { Payload, PayloadRequest } from 'payload'

import type { RatingAggregate, ResolvedConfig } from './types.js'

const countApproved = async (
  payload: Payload,
  config: ResolvedConfig,
  product: number | string,
  rating: number,
  req?: PayloadRequest,
): Promise<number> => {
  const result = await payload.count({
    collection: config.reviewsSlug,
    overrideAccess: true,
    where: {
      and: [
        { product: { equals: product } },
        { rating: { equals: rating } },
        { status: { equals: 'approved' } },
      ],
    },
    ...(req ? { req } : {}),
  })

  return result.totalDocs
}

/**
 * The aggregate of a product, counted from the approved rows every time. One
 * count query per possible rating, so the answer is exact whatever the volume
 * and no running total can drift away from the rows underneath it.
 */
export const productRating = async (
  payload: Payload,
  config: ResolvedConfig,
  product: number | string,
  req?: PayloadRequest,
): Promise<RatingAggregate> => {
  let count = 0
  let total = 0

  for (let rating = 1; rating <= config.maxRating; rating += 1) {
    const found = await countApproved(payload, config, product, rating, req)

    count += found
    total += found * rating
  }

  return {
    average: count === 0 ? null : Math.round((total / count) * 100) / 100,
    count,
  }
}

/**
 * Recounts a product and writes the result onto it. Returns what was counted
 * even when `writeAggregate` is off and nothing was written.
 */
export const writeProductRating = async (
  payload: Payload,
  config: ResolvedConfig,
  product: number | string,
  req?: PayloadRequest,
): Promise<RatingAggregate> => {
  const aggregate = await productRating(payload, config, product, req)

  if (!config.writeAggregate) {
    return aggregate
  }

  await payload.update({
    id: product,
    collection: config.productsSlug,
    data: {
      [config.averageFieldName]: aggregate.average,
      [config.countFieldName]: aggregate.count,
    },
    depth: 0,
    overrideAccess: true,
    ...(req ? { req } : {}),
  })

  return aggregate
}

/**
 * Recounts every product. This is the answer to an aggregate that somehow went
 * out of step: an import, a restore, or a write that failed while the row it
 * was counting survived.
 */
export const rebuildProductRatings = async (
  payload: Payload,
  config: ResolvedConfig,
  req?: PayloadRequest,
): Promise<number> => {
  let page = 1
  let rebuilt = 0
  let more = true

  while (more) {
    const result = await payload.find({
      collection: config.productsSlug,
      depth: 0,
      limit: 100,
      overrideAccess: true,
      page,
      ...(req ? { req } : {}),
    })

    for (const doc of result.docs) {
      const id = (doc as { id?: number | string }).id

      if (id === undefined) {
        continue
      }

      try {
        await writeProductRating(payload, config, id, req)
        rebuilt += 1
      } catch (error) {
        payload.logger.error(
          `payload-reviews: could not rebuild the rating of product ${String(id)}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    }

    more = result.hasNextPage === true
    page += 1
  }

  return rebuilt
}
