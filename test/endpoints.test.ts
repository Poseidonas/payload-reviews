import { describe, expect, it } from 'vitest'

import { resolveConfig } from '../src/config.js'
import { rebuildEndpoint } from '../src/endpoints.js'
import { createFake, request, review } from './fake.js'

const config = resolveConfig()

describe('rebuildEndpoint', () => {
  it('is a POST on a path no collection shadows', () => {
    const endpoint = rebuildEndpoint(config)

    expect(endpoint.method).toBe('post')
    expect(endpoint.path).toBe('/product-reviews/rebuild')
  })

  it('refuses an anonymous call when no secret is configured', async () => {
    const fake = createFake({ products: [] })
    const response = await rebuildEndpoint(config).handler(request(fake))

    expect(response.status).toBe(401)
  })

  it('accepts a signed in user', async () => {
    const fake = createFake({ products: [] })
    const response = await rebuildEndpoint(config).handler(request(fake, { id: 'u1' }))

    expect(response.status).toBe(200)
  })

  it('accepts the configured secret as a bearer token', async () => {
    const withSecret = resolveConfig({ rebuildSecret: 'letmein' })
    const fake = createFake({ products: [] })
    const response = await rebuildEndpoint(withSecret).handler(
      request(fake, null, { headers: { authorization: 'Bearer letmein' } }),
    )

    expect(response.status).toBe(200)
  })

  it('refuses a wrong secret', async () => {
    const withSecret = resolveConfig({ rebuildSecret: 'letmein' })
    const fake = createFake({ products: [] })
    const response = await rebuildEndpoint(withSecret).handler(
      request(fake, null, { headers: { authorization: 'Bearer wrong!' } }),
    )

    expect(response.status).toBe(401)
  })

  it('refuses a secret of the wrong length', async () => {
    const withSecret = resolveConfig({ rebuildSecret: 'letmein' })
    const fake = createFake({ products: [] })
    const response = await rebuildEndpoint(withSecret).handler(
      request(fake, null, { headers: { authorization: 'Bearer letmeinandmore' } }),
    )

    expect(response.status).toBe(401)
  })

  it('reports how many products it rebuilt', async () => {
    const fake = createFake({
      products: [{ id: 'p1' }, { id: 'p2' }],
      reviews: [review({ id: 'r1', rating: 3 })],
    })
    const response = await rebuildEndpoint(config).handler(request(fake, { id: 'u1' }))

    await expect(response.json()).resolves.toEqual({ rebuilt: 2 })
    expect(fake.store.products?.[0]).toMatchObject({ ratingAverage: 3, ratingCount: 1 })
  })
})
