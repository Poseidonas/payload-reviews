import type { CollectionConfig, Config, Field, Payload, PayloadRequest } from 'payload'

import {
  productRating as countRating,
  rebuildProductRatings as rebuildRatings,
  writeProductRating as writeRating,
} from './aggregate.js'
import { reviewsCollection } from './collection.js'
import { resolveConfig } from './config.js'
import { rebuildEndpoint } from './endpoints.js'
import { productRatingFields } from './fields.js'
import type {
  RatingAggregate,
  ResolvedConfig,
  ReviewIdentity,
  ReviewsConfig,
} from './types.js'
import { verifyPurchase as checkPurchase } from './verify.js'

export { reviewIdentity } from './identity.js'
export { purchaseQuery } from './verify.js'
export type {
  RatingAggregate,
  ReviewDocument,
  ReviewIdentity,
  ReviewStatus,
  ReviewsConfig,
} from './types.js'

/**
 * Counts a product from its approved reviews without writing anything.
 * Pass the same options you passed to the plugin.
 */
export const productRating = (
  payload: Payload,
  product: number | string,
  config: ReviewsConfig = {},
  req?: PayloadRequest,
): Promise<RatingAggregate> => countRating(payload, resolveConfig(config), product, req)

/**
 * Counts a product and writes the result onto it.
 */
export const writeProductRating = (
  payload: Payload,
  product: number | string,
  config: ReviewsConfig = {},
  req?: PayloadRequest,
): Promise<RatingAggregate> => writeRating(payload, resolveConfig(config), product, req)

/**
 * Recounts every product. Returns how many were written.
 */
export const rebuildProductRatings = (
  payload: Payload,
  config: ReviewsConfig = {},
  req?: PayloadRequest,
): Promise<number> => rebuildRatings(payload, resolveConfig(config), req)

/**
 * Whether this person has an order that counts as paid carrying this product.
 */
export const verifyPurchase = (
  payload: Payload,
  args: { identity: ReviewIdentity; product: number | string },
  config: ReviewsConfig = {},
  req?: PayloadRequest,
): Promise<boolean> => checkPurchase(payload, resolveConfig(config), args, req)

const nameOf = (field: Field): string => {
  const named = field as { name?: unknown }

  return typeof named.name === 'string' ? named.name : ''
}

const withRatingFields = (
  collection: CollectionConfig,
  config: ResolvedConfig,
): CollectionConfig => {
  const existing = collection.fields.map(nameOf)
  const additions = productRatingFields(config).filter(
    (field) => !existing.includes(nameOf(field)),
  )

  return additions.length === 0
    ? collection
    : { ...collection, fields: [...collection.fields, ...additions] }
}

const shadowedByCollection = (path: string, slugs: string[]): boolean => {
  const first = path.split('/')[1]

  return typeof first === 'string' && first !== '' && slugs.includes(first)
}

const reportProblems =
  (existing: Config['onInit'], problems: string[]): NonNullable<Config['onInit']> =>
  async (payload) => {
    if (existing) {
      await existing(payload)
    }

    for (const problem of problems) {
      payload.logger.error(`payload-reviews: ${problem}`)
    }
  }

export const reviewsPlugin =
  (incoming: ReviewsConfig = {}) =>
  (incomingConfig: Config): Config => {
    const config = resolveConfig(incoming)
    const collections = incomingConfig.collections ?? []
    const slugs = collections.map((collection) => collection.slug)

    const nextCollections = collections.map((collection) =>
      collection.slug === config.productsSlug ? withRatingFields(collection, config) : collection,
    )

    if (!slugs.includes(config.reviewsSlug)) {
      nextCollections.push(reviewsCollection(config))
    }

    const problems: string[] = []

    if (!slugs.includes(config.productsSlug)) {
      problems.push(
        `no collection with the slug ${config.productsSlug} was found, so nothing carries the aggregate rating.`,
      )
    }

    if (!slugs.includes(config.ordersSlug)) {
      problems.push(
        `no collection with the slug ${config.ordersSlug} was found, so no review can ever be marked a verified purchase.`,
      )
    }

    if (slugs.includes(config.reviewsSlug)) {
      problems.push(
        `a collection with the slug ${config.reviewsSlug} already exists, so this package added nothing. Give it another slug with reviewsSlug.`,
      )
    }

    if (shadowedByCollection(config.rebuildEndpointPath, [...slugs, config.reviewsSlug])) {
      problems.push(
        `the endpoint path ${config.rebuildEndpointPath} starts with a collection slug, so Payload routes it to that collection and never reaches the handler. Give it a first segment that is not a collection slug.`,
      )
    }

    const next: Config = {
      ...incomingConfig,
      collections: nextCollections,
      endpoints: [...(incomingConfig.endpoints ?? []), rebuildEndpoint(config)],
    }

    return problems.length === 0
      ? next
      : { ...next, onInit: reportProblems(incomingConfig.onInit, problems) }
  }
