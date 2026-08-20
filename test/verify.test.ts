import { describe, expect, it } from 'vitest'

import { resolveConfig } from '../src/config.js'
import { hasIdentity, reviewIdentity } from '../src/identity.js'
import { purchaseQuery, verifyPurchase } from '../src/verify.js'
import { createFake, order } from './fake.js'

const config = resolveConfig()

describe('reviewIdentity', () => {
  it('reads both halves', () => {
    expect(reviewIdentity({ authorEmail: 'Buyer@Example.com', customer: 'u1' })).toEqual({
      customer: 'u1',
      email: 'buyer@example.com',
    })
  })

  it('reads the id out of a populated customer', () => {
    expect(reviewIdentity({ customer: { email: 'x@example.com', id: 'u1' } }).customer).toBe('u1')
  })

  it('is empty for an anonymous review', () => {
    expect(hasIdentity(reviewIdentity({}))).toBe(false)
  })

  it('counts either half as an identity', () => {
    expect(hasIdentity(reviewIdentity({ customer: 'u1' }))).toBe(true)
    expect(hasIdentity(reviewIdentity({ authorEmail: 'a@example.com' }))).toBe(true)
  })
})

describe('purchaseQuery', () => {
  it('asks for a paid order carrying the product', () => {
    expect(purchaseQuery(config, { customer: 'u1', email: null }, 'p1')).toEqual({
      and: [
        { status: { in: ['processing', 'completed'] } },
        { 'items.product': { equals: 'p1' } },
        { or: [{ customer: { equals: 'u1' } }] },
      ],
    })
  })

  it('accepts either the customer or the address', () => {
    const where = purchaseQuery(config, { customer: 'u1', email: 'a@example.com' }, 'p1')
    const owner = (where.and as { or: unknown[] }[])[2]?.or

    expect(owner).toHaveLength(2)
  })

  it('narrows to the statuses configured', () => {
    const where = purchaseQuery(
      resolveConfig({ purchaseStatuses: ['completed'] }),
      { customer: 'u1', email: null },
      'p1',
    )

    expect((where.and as { status: { in: string[] } }[])[0]?.status.in).toEqual(['completed'])
  })
})

describe('verifyPurchase', () => {
  const identity = { customer: null, email: 'buyer@example.com' }

  it('verifies a customer whose paid order carries the product', async () => {
    const fake = createFake({ orders: [order({ customerEmail: 'buyer@example.com', id: 'o1' })] })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      true,
    )
  })

  it('verifies a signed in customer whose order carries no address at all', async () => {
    const fake = createFake({ orders: [order({ customer: 'u1', id: 'o1' })] })

    await expect(
      verifyPurchase(fake.payload, config, {
        identity: { customer: 'u1', email: null },
        product: 'p1',
      }),
    ).resolves.toBe(true)
  })

  it('reads the customer through a populated relationship on the order', async () => {
    const fake = createFake({ orders: [order({ customer: { id: 'u1' }, id: 'o1' })] })

    await expect(
      verifyPurchase(fake.payload, config, {
        identity: { customer: 'u1', email: null },
        product: 'p1',
      }),
    ).resolves.toBe(true)
  })

  it('refuses when the order is for another product', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1', items: [{ product: 'p2' }] })],
    })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      false,
    )
  })

  it('finds the product on any line of the order', async () => {
    const fake = createFake({
      orders: [
        order({
          customerEmail: 'buyer@example.com',
          id: 'o1',
          items: [{ product: 'p2' }, { product: 'p1' }],
        }),
      ],
    })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      true,
    )
  })

  it('refuses a cancelled order', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1', status: 'cancelled' })],
    })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      false,
    )
  })

  it('refuses a refunded order', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1', status: 'refunded' })],
    })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      false,
    )
  })

  it('accepts a completed order', async () => {
    const fake = createFake({
      orders: [order({ customerEmail: 'buyer@example.com', id: 'o1', status: 'completed' })],
    })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      true,
    )
  })

  it('refuses an order that belongs to somebody else', async () => {
    const fake = createFake({ orders: [order({ customerEmail: 'other@example.com', id: 'o1' })] })

    await expect(verifyPurchase(fake.payload, config, { identity, product: 'p1' })).resolves.toBe(
      false,
    )
  })

  it('refuses a review with no identity without asking the database', async () => {
    const fake = createFake({ orders: [order({ id: 'o1' })] })

    await expect(
      verifyPurchase(fake.payload, config, {
        identity: { customer: null, email: null },
        product: 'p1',
      }),
    ).resolves.toBe(false)
    expect(fake.counts).toHaveLength(0)
  })

  it('asks the orders collection exactly once', async () => {
    const fake = createFake({ orders: [] })

    await verifyPurchase(fake.payload, config, { identity, product: 'p1' })

    expect(fake.counts).toHaveLength(1)
    expect(fake.counts[0]?.collection).toBe('orders')
  })
})
