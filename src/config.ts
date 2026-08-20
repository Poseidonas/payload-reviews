import type { Access } from 'payload'

import type { ResolvedConfig, ReviewStatus, ReviewsConfig } from './types.js'

const statuses: ReviewStatus[] = ['approved', 'pending', 'rejected']

const positiveInteger = (value: unknown, fallback: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback
  }

  const rounded = Math.trunc(value)

  return rounded > 0 ? rounded : fallback
}

const text = (value: unknown, fallback: string): string =>
  typeof value === 'string' ? value : fallback

const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback

const path = (value: unknown, fallback: string): string => {
  const given = text(value, fallback) || fallback

  return given.startsWith('/') ? given : `/${given}`
}

const rule = (value: unknown, fallback: Access): Access =>
  typeof value === 'function' ? (value as Access) : fallback

const words = (value: unknown, fallback: string[]): string[] => {
  if (!Array.isArray(value)) {
    return fallback
  }

  const kept = value.filter((entry): entry is string => typeof entry === 'string' && entry !== '')

  return kept.length > 0 ? kept : fallback
}

const status = (value: unknown): ReviewStatus =>
  statuses.includes(value as ReviewStatus) ? (value as ReviewStatus) : 'pending'

/**
 * The default rule for reading unapproved reviews and for moderating. A package
 * cannot know a host's role model, so it asks only that somebody is signed in.
 */
export const signedIn: Access = ({ req }) => Boolean(req.user)

const anyone: Access = () => true

export const resolveConfig = (incoming: ReviewsConfig = {}): ResolvedConfig => ({
  adminAccess: rule(incoming.adminAccess, signedIn),
  averageFieldName: text(incoming.averageFieldName, 'ratingAverage') || 'ratingAverage',
  bodyMaxLength: positiveInteger(incoming.bodyMaxLength, 4000),
  countFieldName: text(incoming.countFieldName, 'ratingCount') || 'ratingCount',
  createAccess: rule(incoming.createAccess, anyone),
  customersSlug: text(incoming.customersSlug, 'users') || 'users',
  disabled: incoming.disabled === true,
  maxRating: positiveInteger(incoming.maxRating, 5),
  nameMaxLength: positiveInteger(incoming.nameMaxLength, 80),
  oneReviewPerCustomer: flag(incoming.oneReviewPerCustomer, true),
  ordersSlug: text(incoming.ordersSlug, 'orders') || 'orders',
  productsSlug: text(incoming.productsSlug, 'products') || 'products',
  purchaseStatuses: words(incoming.purchaseStatuses, ['processing', 'completed']),
  rebuildEndpointPath: path(incoming.rebuildEndpointPath, '/product-reviews/rebuild'),
  rebuildSecret: text(incoming.rebuildSecret, ''),
  reviewsSlug: text(incoming.reviewsSlug, 'reviews') || 'reviews',
  startingStatus: status(incoming.startingStatus),
  titleMaxLength: positiveInteger(incoming.titleMaxLength, 120),
  writeAggregate: flag(incoming.writeAggregate, true),
})
