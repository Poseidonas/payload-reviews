import { describe, expect, it } from 'vitest'

import { resolveConfig } from '../src/config.js'
import { duplicateQuery } from '../src/duplicate.js'
import { prepareReview, recountAfterChange, recountAfterDelete } from '../src/hooks.js'
import { createFake, order, request, review } from './fake.js'
import type { Doc, Fake } from './fake.js'
import type { ResolvedConfig } from '../src/types.js'

const config = resolveConfig()

const runPrepare = async (
  fake: Fake,
  data: Doc,
  options: {
    config?: ResolvedConfig
    operation?: string
    originalDoc?: Doc
    user?: Doc | null
  } = {},
): Promise<Doc> => {
  const hook = prepareReview(options.config ?? config) as unknown as (
    args: Record<string, unknown>,
  ) => Promise<Doc>

  return await hook({
    data,
    operation: options.operation ?? 'create',
    originalDoc: options.originalDoc,
    req: request(fake, options.user ?? null),
  })
}

const runAfterChange = async (
  fake: Fake,
  doc: Doc,
  previousDoc?: Doc,
  configOverride = config,
): Promise<void> => {
  const hook = recountAfterChange(configOverride) as unknown as (
    args: Record<string, unknown>,
  ) => Promise<unknown>

  await hook({ doc, previousDoc, req: request(fake) })
}

const runAfterDelete = async (fake: Fake, doc: Doc, configOverride = config): Promise<void> => {
  const hook = recountAfterDelete(configOverride) as unknown as (
    args: Record<string, unknown>,
  ) => Promise<unknown>

  await hook({ doc, req: request(fake) })
}

describe('prepareReview', () => {
  it('caps the title, the body and the name', async () => {
    const fake = createFake({ orders: [], reviews: [] })
    const long = 'x'.repeat(5000)

    const data = await runPrepare(fake, {
      authorName: long,
      body: long,
      product: 'p1',
      rating: 5,
      title: long,
    })

    expect(String(data.title)).toHaveLength(120)
    expect(String(data.body)).toHaveLength(4000)
    expect(String(data.authorName)).toHaveLength(80)
  })

  it('honours custom caps', async () => {
    const fake = createFake({ orders: [], reviews: [] })
    const short = resolveConfig({ bodyMaxLength: 10, titleMaxLength: 5 })

    const data = await runPrepare(
      fake,
      { body: 'y'.repeat(50), product: 'p1', title: 'x'.repeat(50) },
      { config: short },
    )

    expect(String(data.title)).toHaveLength(5)
    expect(String(data.body)).toHaveLength(10)
  })

  it('stores the text as it was written, escaping nothing', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, { body: '<script>alert(1)</script>', product: 'p1' })

    expect(data.body).toBe('<script>alert(1)</script>')
  })

  it('lower cases the address', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, { authorEmail: 'Buyer@Example.COM', product: 'p1' })

    expect(data.authorEmail).toBe('buyer@example.com')
  })

  it('rounds a fractional rating to a whole star', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, { product: 'p1', rating: 4.6 })

    expect(data.rating).toBe(5)
  })

  it('gives a new review the starting status, whatever was asked for', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, { product: 'p1', rating: 5, status: 'approved' })

    expect(data.status).toBe('pending')
  })

  it('lets somebody the admin rule accepts set the status', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, { product: 'p1', status: 'approved' }, { user: { id: 'u1' } })

    expect(data.status).toBe('approved')
  })

  it('leaves the status of an update alone', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(
      fake,
      { status: 'approved' },
      { operation: 'update', originalDoc: review({ id: 'r1', status: 'pending' }) },
    )

    expect(data.status).toBe('approved')
  })

  it('marks a review whose order carries the product as verified', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1' })],
      reviews: [],
    })

    const data = await runPrepare(fake, {
      authorEmail: 'Buyer@Example.com',
      product: 'p1',
      rating: 5,
    })

    expect(data.verifiedPurchase).toBe(true)
  })

  it('leaves a review with no matching order unverified', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, {
      authorEmail: 'buyer@example.com',
      product: 'p1',
      rating: 5,
    })

    expect(data.verifiedPurchase).toBe(false)
  })

  it('overwrites a verified flag the client sent', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, {
      authorEmail: 'buyer@example.com',
      product: 'p1',
      verifiedPurchase: true,
    })

    expect(data.verifiedPurchase).toBe(false)
  })

  it('recomputes the flag when the product changes', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1', items: [{ product: 'p2' }] })],
      reviews: [],
    })

    const data = await runPrepare(
      fake,
      { product: 'p2' },
      {
        operation: 'update',
        originalDoc: review({ authorEmail: 'buyer@example.com', id: 'r1' }),
      },
    )

    expect(data.verifiedPurchase).toBe(true)
  })

  it('leaves the flag alone when only the body changes', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(
      fake,
      { body: 'edited' },
      { operation: 'update', originalDoc: review({ id: 'r1', verifiedPurchase: true }) },
    )

    expect(data.verifiedPurchase).toBeUndefined()
    expect(fake.counts).toHaveLength(0)
  })

  it('refuses a second review of the same product by the same address', async () => {
    const fake = createFake({
      orders: [],
      reviews: [review({ authorEmail: 'buyer@example.com', id: 'r1' })],
    })

    await expect(
      runPrepare(fake, { authorEmail: 'buyer@example.com', product: 'p1', rating: 5 }),
    ).rejects.toThrow('already been reviewed')
  })

  it('refuses a second review by the same customer', async () => {
    const fake = createFake({ orders: [], reviews: [review({ customer: 'u1', id: 'r1' })] })

    await expect(
      runPrepare(fake, { customer: 'u1', product: 'p1', rating: 5 }),
    ).rejects.toThrow('already been reviewed')
  })

  it('counts a rejected review as already reviewed', async () => {
    const fake = createFake({
      orders: [],
      reviews: [review({ authorEmail: 'buyer@example.com', id: 'r1', status: 'rejected' })],
    })

    await expect(
      runPrepare(fake, { authorEmail: 'buyer@example.com', product: 'p1' }),
    ).rejects.toThrow('already been reviewed')
  })

  it('allows a review of another product by the same person', async () => {
    const fake = createFake({
      orders: [],
      reviews: [review({ authorEmail: 'buyer@example.com', id: 'r1' })],
    })

    const data = await runPrepare(fake, { authorEmail: 'buyer@example.com', product: 'p2' })

    expect(data.product).toBe('p2')
  })

  it('allows a review by somebody who has not reviewed this product', async () => {
    const fake = createFake({
      orders: [],
      reviews: [review({ authorEmail: 'other@example.com', id: 'r1' })],
    })

    const data = await runPrepare(fake, { authorEmail: 'buyer@example.com', product: 'p1' })

    expect(data.verifiedPurchase).toBe(false)
  })

  it('does not count the review being edited as its own duplicate', async () => {
    const fake = createFake({
      orders: [],
      reviews: [review({ authorEmail: 'buyer@example.com', id: 'r1' })],
    })

    const data = await runPrepare(
      fake,
      { product: 'p1' },
      {
        operation: 'update',
        originalDoc: review({ authorEmail: 'buyer@example.com', id: 'r1' }),
      },
    )

    expect(data.product).toBe('p1')
  })

  it('allows a second review when the rule is turned off', async () => {
    const many = resolveConfig({ oneReviewPerCustomer: false })
    const fake = createFake({
      orders: [],
      reviews: [review({ authorEmail: 'buyer@example.com', id: 'r1' })],
    })

    const data = await runPrepare(
      fake,
      { authorEmail: 'buyer@example.com', product: 'p1' },
      { config: many },
    )

    expect(data.verifiedPurchase).toBe(false)
  })

  it('allows any number of anonymous reviews, having nobody to compare', async () => {
    const fake = createFake({ orders: [], reviews: [review({ id: 'r1' })] })

    const data = await runPrepare(fake, { product: 'p1', rating: 5 })

    expect(data.verifiedPurchase).toBe(false)
  })

  it('does nothing when disabled', async () => {
    const off = resolveConfig({ disabled: true })
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(
      fake,
      { product: 'p1', status: 'approved', title: 'x'.repeat(500) },
      { config: off },
    )

    expect(data.status).toBe('approved')
    expect(String(data.title)).toHaveLength(500)
  })

  it('leaves a review with no product alone', async () => {
    const fake = createFake({ orders: [], reviews: [] })

    const data = await runPrepare(fake, { title: 'no product' })

    expect(data.verifiedPurchase).toBeUndefined()
  })
})

describe('duplicateQuery', () => {
  it('excludes the review being edited', () => {
    const where = duplicateQuery({ customer: null, email: 'a@example.com' }, 'p1', 'r1')

    expect(where.and).toHaveLength(3)
  })

  it('has nothing to exclude on a new review', () => {
    const where = duplicateQuery({ customer: null, email: 'a@example.com' }, 'p1', null)

    expect(where.and).toHaveLength(2)
  })
})

describe('recountAfterChange', () => {
  it('recounts the product of the review', async () => {
    const fake = createFake({
      products: [{ id: 'p1' }],
      reviews: [review({ id: 'r1', rating: 4 })],
    })

    await runAfterChange(fake, review({ id: 'r1', rating: 4 }))

    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: 4, ratingCount: 1 })
  })

  it('recounts both products when a review is moved', async () => {
    const fake = createFake({
      products: [{ id: 'p1' }, { id: 'p2' }],
      reviews: [review({ id: 'r1', product: 'p2', rating: 2 })],
    })

    await runAfterChange(fake, review({ id: 'r1', product: 'p2', rating: 2 }), review({ id: 'r1' }))

    expect(fake.store.products?.[0]).toMatchObject({ ratingCount: 0 })
    expect(fake.store.products?.[1]).toMatchObject({ ratingCount: 1 })
  })

  it('recounts one product when nothing moved', async () => {
    const fake = createFake({ products: [{ id: 'p1' }], reviews: [] })

    await runAfterChange(fake, review({ id: 'r1' }), review({ id: 'r1' }))

    expect(fake.updates).toHaveLength(1)
  })

  it('takes an approved review out of the average when it is rejected', async () => {
    const fake = createFake({
      products: [{ id: 'p1', ratingAverage: 5, ratingCount: 1 }],
      reviews: [review({ id: 'r1', status: 'rejected' })],
    })

    await runAfterChange(fake, review({ id: 'r1', status: 'rejected' }), review({ id: 'r1' }))

    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: null, ratingCount: 0 })
  })

  it('logs and carries on when the product cannot be written', async () => {
    const fake = createFake({ products: [], reviews: [] })

    await runAfterChange(fake, review({ id: 'r1' }))

    expect(fake.logs.some((entry) => entry.level === 'error')).toBe(true)
  })

  it('does nothing when disabled', async () => {
    const fake = createFake({ products: [{ id: 'p1' }], reviews: [] })

    await runAfterChange(fake, review({ id: 'r1' }), undefined, resolveConfig({ disabled: true }))

    expect(fake.updates).toHaveLength(0)
  })
})

describe('recountAfterDelete', () => {
  it('recounts the product the deleted review belonged to', async () => {
    const fake = createFake({
      products: [{ id: 'p1', ratingAverage: 5, ratingCount: 1 }],
      reviews: [],
    })

    await runAfterDelete(fake, review({ id: 'r1' }))

    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: null, ratingCount: 0 })
  })

  it('does nothing when disabled', async () => {
    const fake = createFake({ products: [{ id: 'p1' }], reviews: [] })

    await runAfterDelete(fake, review({ id: 'r1' }), resolveConfig({ disabled: true }))

    expect(fake.updates).toHaveLength(0)
  })
})
