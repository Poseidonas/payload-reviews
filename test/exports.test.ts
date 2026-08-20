import { describe, expect, it } from 'vitest'

import {
  productRating,
  purchaseQuery,
  rebuildProductRatings,
  reviewIdentity,
  verifyPurchase,
  writeProductRating,
} from '../src/index.js'
import { resolveConfig } from '../src/config.js'
import { createFake, order, review } from './fake.js'

describe('the exported surface', () => {
  it('counts a product with the documented defaults and no options', async () => {
    const fake = createFake({ reviews: [review({ id: 'r1', rating: 4 })] })

    await expect(productRating(fake.payload, 'p1')).resolves.toEqual({ average: 4, count: 1 })
  })

  it('takes the options as its last argument', async () => {
    const fake = createFake({ reviews: [review({ id: 'r1', rating: 9 })] })

    await expect(productRating(fake.payload, 'p1', { maxRating: 10 })).resolves.toEqual({
      average: 9,
      count: 1,
    })
  })

  it('writes the aggregate onto the product', async () => {
    const fake = createFake({
      products: [{ id: 'p1' }],
      reviews: [review({ id: 'r1', rating: 3 })],
    })

    await writeProductRating(fake.payload, 'p1')

    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: 3, ratingCount: 1 })
  })

  it('rebuilds every product', async () => {
    const fake = createFake({ products: [{ id: 'p1' }, { id: 'p2' }], reviews: [] })

    await expect(rebuildProductRatings(fake.payload)).resolves.toBe(2)
  })

  it('verifies a purchase from the identity of a review', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1' })],
    })
    const identity = reviewIdentity({ authorEmail: 'Buyer@Example.com' })

    await expect(verifyPurchase(fake.payload, { identity, product: 'p1' })).resolves.toBe(true)
  })

  it('narrows the purchase query to the statuses given', () => {
    const where = purchaseQuery(
      resolveConfig({ purchaseStatuses: ['completed'] }),
      { customer: 'u1', email: null },
      'p1',
    )

    expect((where.and as { status: { in: string[] } }[])[0]?.status.in).toEqual(['completed'])
  })
})
