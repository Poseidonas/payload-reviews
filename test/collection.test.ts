import type { Access } from 'payload'

import { describe, expect, it } from 'vitest'

import { approvedOnlyRead, reviewsCollection } from '../src/collection.js'
import { resolveConfig } from '../src/config.js'
import { createFake, request } from './fake.js'

const config = resolveConfig()

describe('approvedOnlyRead', () => {
  it('narrows an anonymous reader to approved reviews', async () => {
    const fake = createFake()
    const allowed = await approvedOnlyRead(config)({ req: request(fake) } as never)

    expect(allowed).toEqual({ status: { equals: 'approved' } })
  })

  it('opens every review to somebody the admin rule accepts', async () => {
    const fake = createFake()
    const allowed = await approvedOnlyRead(config)({ req: request(fake, { id: 'u1' }) } as never)

    expect(allowed).toBe(true)
  })

  it('narrows a reader the admin rule answers with a query for', async () => {
    const constrained: Access = () => ({ id: { equals: 'x' } })
    const allowed = await approvedOnlyRead(resolveConfig({ adminAccess: constrained }))(
      {} as never,
    )

    expect(allowed).toEqual({ status: { equals: 'approved' } })
  })

  it('narrows a reader the admin rule refuses', async () => {
    const refuse: Access = () => false
    const allowed = await approvedOnlyRead(resolveConfig({ adminAccess: refuse }))({} as never)

    expect(allowed).toEqual({ status: { equals: 'approved' } })
  })
})

describe('reviewsCollection', () => {
  it('is built on the configured slug', () => {
    expect(reviewsCollection(config).slug).toBe('reviews')
    expect(reviewsCollection(resolveConfig({ reviewsSlug: 'opinions' })).slug).toBe('opinions')
  })

  it('carries every documented field', () => {
    const names = reviewsCollection(config).fields.map((field) =>
      'name' in field ? field.name : '',
    )

    expect(names).toEqual([
      'product',
      'rating',
      'title',
      'body',
      'authorName',
      'authorEmail',
      'customer',
      'status',
      'verifiedPurchase',
    ])
  })

  it('stores the body as text, never as rich text', () => {
    const body = reviewsCollection(config).fields.find(
      (field) => 'name' in field && field.name === 'body',
    )

    expect(body).toMatchObject({ maxLength: 4000, type: 'textarea' })
  })

  it('caps the rating to the scale', () => {
    const rating = reviewsCollection(resolveConfig({ maxRating: 10 })).fields.find(
      (field) => 'name' in field && field.name === 'rating',
    )

    expect(rating).toMatchObject({ max: 10, min: 1, required: true })
  })

  it('requires a product', () => {
    const product = reviewsCollection(config).fields.find(
      (field) => 'name' in field && field.name === 'product',
    )

    expect(product).toMatchObject({ relationTo: 'products', required: true })
  })

  it('offers the three moderation states', () => {
    const status = reviewsCollection(config).fields.find(
      (field) => 'name' in field && field.name === 'status',
    ) as undefined | { defaultValue: string; options: { value: string }[] }

    expect(status?.options.map((option) => option.value)).toEqual([
      'pending',
      'approved',
      'rejected',
    ])
    expect(status?.defaultValue).toBe('pending')
  })

  it('starts a review approved when the shop does not moderate', () => {
    const status = reviewsCollection(resolveConfig({ startingStatus: 'approved' })).fields.find(
      (field) => 'name' in field && field.name === 'status',
    ) as undefined | { defaultValue: string }

    expect(status?.defaultValue).toBe('approved')
  })

  it('shows the verified flag as read only', () => {
    const flag = reviewsCollection(config).fields.find(
      (field) => 'name' in field && field.name === 'verifiedPurchase',
    )

    expect(flag).toMatchObject({ defaultValue: false, type: 'checkbox' })
  })

  it('indexes what is queried', () => {
    const indexed = reviewsCollection(config)
      .fields.filter((field) => 'index' in field && field.index === true)
      .map((field) => ('name' in field ? field.name : ''))

    expect(indexed).toEqual([
      'product',
      'rating',
      'authorEmail',
      'customer',
      'status',
      'verifiedPurchase',
    ])
  })

  it('leaves creating to the create rule and everything else to the admin rule', () => {
    const collection = reviewsCollection(config)

    expect(collection.access?.create).toBe(config.createAccess)
    expect(collection.access?.delete).toBe(config.adminAccess)
    expect(collection.access?.update).toBe(config.adminAccess)
  })

  it('carries the three hooks', () => {
    const hooks = reviewsCollection(config).hooks

    expect(hooks?.beforeChange).toHaveLength(1)
    expect(hooks?.afterChange).toHaveLength(1)
    expect(hooks?.afterDelete).toHaveLength(1)
  })

  it('keeps timestamps, which is where the created date comes from', () => {
    expect(reviewsCollection(config).timestamps).toBe(true)
  })
})
