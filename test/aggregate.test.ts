import { describe, expect, it } from 'vitest'

import { productRating, rebuildProductRatings, writeProductRating } from '../src/aggregate.js'
import { resolveConfig } from '../src/config.js'
import { createFake, review } from './fake.js'

const config = resolveConfig()

describe('productRating', () => {
  it('counts nothing for a product with no reviews', async () => {
    const fake = createFake({ reviews: [] })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toEqual({
      average: null,
      count: 0,
    })
  })

  it('averages the approved ratings', async () => {
    const fake = createFake({
      reviews: [
        review({ id: 'r1', rating: 5 }),
        review({ id: 'r2', rating: 4 }),
        review({ id: 'r3', rating: 3 }),
      ],
    })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toEqual({
      average: 4,
      count: 3,
    })
  })

  it('rounds the average to two decimals', async () => {
    const fake = createFake({
      reviews: [review({ id: 'r1', rating: 5 }), review({ id: 'r2', rating: 4 }), review({ id: 'r3', rating: 4 })],
    })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toMatchObject({
      average: 4.33,
    })
  })

  it('ignores a pending review', async () => {
    const fake = createFake({
      reviews: [review({ id: 'r1', rating: 5 }), review({ id: 'r2', rating: 1, status: 'pending' })],
    })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toEqual({
      average: 5,
      count: 1,
    })
  })

  it('ignores a rejected review', async () => {
    const fake = createFake({
      reviews: [review({ id: 'r1', rating: 5 }), review({ id: 'r2', rating: 1, status: 'rejected' })],
    })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toMatchObject({ count: 1 })
  })

  it('ignores a review of another product', async () => {
    const fake = createFake({
      reviews: [review({ id: 'r1', rating: 5 }), review({ id: 'r2', product: 'p2', rating: 1 })],
    })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toMatchObject({ count: 1 })
  })

  it('ignores a rating outside the scale', async () => {
    const fake = createFake({
      reviews: [review({ id: 'r1', rating: 5 }), review({ id: 'r2', rating: 9 })],
    })

    await expect(productRating(fake.payload, config, 'p1')).resolves.toMatchObject({ count: 1 })
  })

  it('asks one count query per point of the scale, whatever the volume', async () => {
    const fake = createFake({
      reviews: [...Array(40).keys()].map((index) =>
        review({ id: `r${index}`, rating: (index % 5) + 1 }),
      ),
    })

    const aggregate = await productRating(fake.payload, config, 'p1')

    expect(fake.counts).toHaveLength(5)
    expect(aggregate).toEqual({ average: 3, count: 40 })
  })

  it('follows a wider scale', async () => {
    const wide = resolveConfig({ maxRating: 10 })
    const fake = createFake({ reviews: [review({ id: 'r1', rating: 9 })] })

    await expect(productRating(fake.payload, wide, 'p1')).resolves.toEqual({
      average: 9,
      count: 1,
    })
    expect(fake.counts).toHaveLength(10)
  })
})

describe('writeProductRating', () => {
  it('writes both fields onto the product', async () => {
    const fake = createFake({
      products: [{ id: 'p1' }],
      reviews: [review({ id: 'r1', rating: 4 })],
    })

    await writeProductRating(fake.payload, config, 'p1')

    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: 4, ratingCount: 1 })
  })

  it('clears the average when the last approved review goes', async () => {
    const fake = createFake({
      products: [{ id: 'p1', ratingAverage: 4, ratingCount: 1 }],
      reviews: [],
    })

    await writeProductRating(fake.payload, config, 'p1')

    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: null, ratingCount: 0 })
  })

  it('honours custom field names', async () => {
    const custom = resolveConfig({ averageFieldName: 'stars', countFieldName: 'reviewTotal' })
    const fake = createFake({
      products: [{ id: 'p1' }],
      reviews: [review({ id: 'r1', rating: 4 })],
    })

    await writeProductRating(fake.payload, custom, 'p1')

    expect(fake.store.products?.[0]).toMatchObject({ reviewTotal: 1, stars: 4 })
  })

  it('counts without writing when the aggregate is turned off', async () => {
    const off = resolveConfig({ writeAggregate: false })
    const fake = createFake({
      products: [{ id: 'p1' }],
      reviews: [review({ id: 'r1', rating: 4 })],
    })

    await expect(writeProductRating(fake.payload, off, 'p1')).resolves.toEqual({
      average: 4,
      count: 1,
    })
    expect(fake.updates).toHaveLength(0)
  })
})

describe('rebuildProductRatings', () => {
  it('rebuilds every product', async () => {
    const fake = createFake({
      products: [{ id: 'p1' }, { id: 'p2' }],
      reviews: [review({ id: 'r1', rating: 4 }), review({ id: 'r2', product: 'p2', rating: 2 })],
    })

    await expect(rebuildProductRatings(fake.payload, config)).resolves.toBe(2)
    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: 4 })
    expect(fake.store.products?.[1]).toMatchObject({ ratingAverage: 2 })
  })

  it('reads every page', async () => {
    const fake = createFake(
      {
        products: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
        reviews: [],
      },
      { pageSize: 2 },
    )

    await expect(rebuildProductRatings(fake.payload, config)).resolves.toBe(3)
  })

  it('logs and carries on when one product cannot be written', async () => {
    const fake = createFake(
      { products: [{ id: 'p1' }, { id: 'p2' }], reviews: [] },
      { failUpdates: ['p1'] },
    )

    await expect(rebuildProductRatings(fake.payload, config)).resolves.toBe(1)
    expect(fake.logs.some((entry) => entry.level === 'error')).toBe(true)
  })

  it('reports nothing to do on a shop with no products', async () => {
    const fake = createFake({ products: [] })

    await expect(rebuildProductRatings(fake.payload, config)).resolves.toBe(0)
  })
})
