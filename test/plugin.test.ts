import type { CollectionConfig, Config, Field, Payload } from 'payload'

import { describe, expect, it, vi } from 'vitest'

import { reviewsPlugin } from '../src/index.js'

const productsCollection: CollectionConfig = {
  slug: 'products',
  fields: [{ name: 'title', type: 'text' }],
}

const ordersCollection: CollectionConfig = { slug: 'orders', fields: [] }

const baseConfig = (collections: CollectionConfig[]): Config => ({ collections }) as Config

const nameOf = (field: Field): string => {
  const named = field as { name?: unknown }

  return typeof named.name === 'string' ? named.name : ''
}

const fieldNames = (config: Config, slug: string): string[] =>
  (config.collections?.find((entry) => entry.slug === slug)?.fields ?? []).map(nameOf)

const withPlugin = (
  collections = [productsCollection, ordersCollection],
  options = {},
): Config => reviewsPlugin(options)(baseConfig(collections))

describe('reviewsPlugin', () => {
  it('adds the reviews collection', () => {
    expect(withPlugin().collections?.map((entry) => entry.slug)).toEqual([
      'products',
      'orders',
      'reviews',
    ])
  })

  it('adds the aggregate fields to the products collection', () => {
    expect(fieldNames(withPlugin(), 'products')).toEqual([
      'title',
      'ratingAverage',
      'ratingCount',
    ])
  })

  it('honours custom aggregate field names', () => {
    const result = withPlugin(undefined, { averageFieldName: 'stars', countFieldName: 'votes' })

    expect(fieldNames(result, 'products')).toEqual(['title', 'stars', 'votes'])
  })

  it('leaves a field the products collection already has alone', () => {
    const existing: CollectionConfig = {
      slug: 'products',
      fields: [{ name: 'ratingAverage', type: 'number' }],
    }

    expect(fieldNames(withPlugin([existing, ordersCollection]), 'products')).toEqual([
      'ratingAverage',
      'ratingCount',
    ])
  })

  it('indexes the average so a storefront can sort on it', () => {
    const field = withPlugin()
      .collections?.find((entry) => entry.slug === 'products')
      ?.fields.find((candidate) => nameOf(candidate) === 'ratingAverage')

    expect(field).toMatchObject({ index: true })
  })

  it('honours a custom reviews slug', () => {
    const result = withPlugin(undefined, { reviewsSlug: 'opinions' })

    expect(result.collections?.map((entry) => entry.slug)).toContain('opinions')
  })

  it('adds the rebuild endpoint', () => {
    expect(withPlugin().endpoints?.map((endpoint) => endpoint.path)).toEqual([
      '/product-reviews/rebuild',
    ])
  })

  it('keeps endpoints the host already declared', () => {
    const input = baseConfig([productsCollection, ordersCollection])

    input.endpoints = [{ handler: () => new Response(), method: 'get', path: '/health' }]

    const result = reviewsPlugin()(input)

    expect(result.endpoints).toHaveLength(2)
    expect(result.endpoints?.[0]?.path).toBe('/health')
  })

  it('leaves other collections untouched', () => {
    const carts: CollectionConfig = { slug: 'carts', fields: [{ name: 'items', type: 'text' }] }
    const result = withPlugin([productsCollection, ordersCollection, carts])

    expect(fieldNames(result, 'carts')).toEqual(['items'])
  })

  it('still adds everything when disabled, so the database keeps its shape', () => {
    const result = withPlugin(undefined, { disabled: true })

    expect(fieldNames(result, 'products')).toContain('ratingAverage')
    expect(result.collections?.map((entry) => entry.slug)).toContain('reviews')
  })

  it('reports a missing products collection on startup', async () => {
    const result = withPlugin([ordersCollection])
    const logger = { error: vi.fn() }

    await result.onInit?.({ logger } as unknown as Payload)

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('products'))
  })

  it('reports a missing orders collection on startup', async () => {
    const result = withPlugin([productsCollection])
    const logger = { error: vi.fn() }

    await result.onInit?.({ logger } as unknown as Payload)

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('verified purchase'))
  })

  it('reports a reviews collection that already exists rather than replacing it', async () => {
    const existing: CollectionConfig = { slug: 'reviews', fields: [] }
    const result = withPlugin([productsCollection, ordersCollection, existing])
    const logger = { error: vi.fn() }

    expect(result.collections?.filter((entry) => entry.slug === 'reviews')).toHaveLength(1)

    await result.onInit?.({ logger } as unknown as Payload)

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('already exists'))
  })

  it('reports an endpoint path a collection would shadow', async () => {
    const result = withPlugin(undefined, { rebuildEndpointPath: '/products/rebuild' })
    const logger = { error: vi.fn() }

    await result.onInit?.({ logger } as unknown as Payload)

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('/products/rebuild'))
  })

  it('reports a path the reviews collection itself would shadow', async () => {
    const result = withPlugin(undefined, { rebuildEndpointPath: '/reviews/rebuild' })
    const logger = { error: vi.fn() }

    await result.onInit?.({ logger } as unknown as Payload)

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('/reviews/rebuild'))
  })

  it('keeps the onInit the host already declared', async () => {
    const input = baseConfig([ordersCollection])
    const existing = vi.fn()

    input.onInit = existing

    const result = reviewsPlugin()(input)

    await result.onInit?.({ logger: { error: vi.fn() } } as unknown as Payload)

    expect(existing).toHaveBeenCalled()
  })

  it('adds no onInit when there is nothing to report', () => {
    expect(withPlugin().onInit).toBeUndefined()
  })
})
