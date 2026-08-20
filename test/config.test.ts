import { describe, expect, it } from 'vitest'

import { resolveConfig, signedIn } from '../src/config.js'

describe('resolveConfig', () => {
  it('fills in the documented defaults', () => {
    expect(resolveConfig()).toMatchObject({
      averageFieldName: 'ratingAverage',
      bodyMaxLength: 4000,
      countFieldName: 'ratingCount',
      customersSlug: 'users',
      disabled: false,
      maxRating: 5,
      nameMaxLength: 80,
      oneReviewPerCustomer: true,
      ordersSlug: 'orders',
      productsSlug: 'products',
      purchaseStatuses: ['processing', 'completed'],
      rebuildEndpointPath: '/product-reviews/rebuild',
      rebuildSecret: '',
      reviewsSlug: 'reviews',
      startingStatus: 'pending',
      titleMaxLength: 120,
      writeAggregate: true,
    })
  })

  it('defaults the admin rule to any signed in user', () => {
    expect(resolveConfig().adminAccess).toBe(signedIn)
  })

  it('defaults the create rule to allowing anyone', () => {
    const allowed = resolveConfig().createAccess({} as never)

    expect(allowed).toBe(true)
  })

  it('keeps the rules it is given', () => {
    const rule = (): boolean => false

    expect(resolveConfig({ adminAccess: rule, createAccess: rule })).toMatchObject({
      adminAccess: rule,
      createAccess: rule,
    })
  })

  it('ignores a rule that is not a function', () => {
    expect(resolveConfig({ adminAccess: 'yes' as never }).adminAccess).toBe(signedIn)
  })

  it('rejects a zero or negative maxRating', () => {
    expect(resolveConfig({ maxRating: 0 }).maxRating).toBe(5)
    expect(resolveConfig({ maxRating: -3 }).maxRating).toBe(5)
  })

  it('accepts a ten point scale', () => {
    expect(resolveConfig({ maxRating: 10 }).maxRating).toBe(10)
  })

  it('truncates a fractional length instead of storing it', () => {
    expect(resolveConfig({ titleMaxLength: 120.9 }).titleMaxLength).toBe(120)
  })

  it('falls back when a slug is given as an empty string', () => {
    expect(resolveConfig({ productsSlug: '', reviewsSlug: '' })).toMatchObject({
      productsSlug: 'products',
      reviewsSlug: 'reviews',
    })
  })

  it('gives the rebuild path a leading slash', () => {
    expect(resolveConfig({ rebuildEndpointPath: 'jobs/rebuild' }).rebuildEndpointPath).toBe(
      '/jobs/rebuild',
    )
  })

  it('keeps the purchase statuses it is given', () => {
    expect(resolveConfig({ purchaseStatuses: ['completed'] }).purchaseStatuses).toEqual([
      'completed',
    ])
  })

  it('falls back when the purchase statuses are empty or unusable', () => {
    expect(resolveConfig({ purchaseStatuses: [] }).purchaseStatuses).toEqual([
      'processing',
      'completed',
    ])
    expect(resolveConfig({ purchaseStatuses: [1, 2] as never }).purchaseStatuses).toEqual([
      'processing',
      'completed',
    ])
  })

  it('accepts a starting status of approved for a shop that does not moderate', () => {
    expect(resolveConfig({ startingStatus: 'approved' }).startingStatus).toBe('approved')
  })

  it('refuses a starting status it does not know', () => {
    expect(resolveConfig({ startingStatus: 'published' as never }).startingStatus).toBe('pending')
  })

  it('resolves to the same values when handed its own output', () => {
    const once = resolveConfig({ maxRating: 10, reviewsSlug: 'opinions' })

    expect(resolveConfig(once)).toEqual(once)
  })
})
