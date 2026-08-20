import type { Payload, PayloadRequest } from 'payload'

export type Doc = Record<string, unknown>

export type FakeStore = Record<string, Doc[]>

export type Fake = {
  counts: { collection: string; where: Doc }[]
  logs: { level: string; message: unknown }[]
  payload: Payload
  store: FakeStore
  updates: { collection: string; data: Doc; id: unknown }[]
}

const values = (doc: Doc, field: string): unknown[] => {
  if (!field.includes('.')) {
    return [doc[field]]
  }

  const [head, ...rest] = field.split('.')
  const branch = doc[head ?? '']
  const tail = rest.join('.')

  if (Array.isArray(branch)) {
    return branch.flatMap((entry) =>
      entry && typeof entry === 'object' ? values(entry as Doc, tail) : [],
    )
  }

  return branch && typeof branch === 'object' ? values(branch as Doc, tail) : []
}

const identifier = (value: unknown): string =>
  value && typeof value === 'object' && 'id' in value
    ? String((value as { id: unknown }).id)
    : String(value)

const compare = (found: unknown[], condition: Doc): boolean => {
  if ('equals' in condition) {
    return found.some((value) => identifier(value) === identifier(condition.equals))
  }

  if ('not_equals' in condition) {
    return found.every((value) => identifier(value) !== identifier(condition.not_equals))
  }

  if ('in' in condition) {
    const wanted = (condition.in as unknown[]).map(String)

    return found.some((value) => wanted.includes(String(value)))
  }

  if ('exists' in condition) {
    const present = found.some((value) => value !== undefined && value !== null && value !== '')

    return present === (condition.exists === true)
  }

  return true
}

const matches = (doc: Doc, where: Doc): boolean => {
  if (Array.isArray(where.and)) {
    return (where.and as Doc[]).every((clause) => matches(doc, clause))
  }

  if (Array.isArray(where.or)) {
    return (where.or as Doc[]).some((clause) => matches(doc, clause))
  }

  return Object.entries(where).every(([field, condition]) =>
    compare(values(doc, field), condition as Doc),
  )
}

export const createFake = (
  seed: FakeStore = {},
  options: { failUpdates?: string[]; pageSize?: number } = {},
): Fake => {
  const store: FakeStore = {}

  for (const [slug, docs] of Object.entries(seed)) {
    store[slug] = docs.map((doc) => ({ ...doc }))
  }

  const counts: { collection: string; where: Doc }[] = []
  const logs: { level: string; message: unknown }[] = []
  const updates: { collection: string; data: Doc; id: unknown }[] = []
  const pageSize = options.pageSize ?? 100

  const payload = {
    count: ({ collection, where }: { collection: string; where?: Doc }) => {
      counts.push({ collection, where: where ?? {} })

      const docs = (store[collection] ?? []).filter((doc) => (where ? matches(doc, where) : true))

      return Promise.resolve({ totalDocs: docs.length })
    },
    find: ({ collection, page, where }: { collection: string; page?: number; where?: Doc }) => {
      const docs = (store[collection] ?? []).filter((doc) => (where ? matches(doc, where) : true))
      const current = page ?? 1
      const start = (current - 1) * pageSize

      return Promise.resolve({
        docs: docs.slice(start, start + pageSize),
        hasNextPage: start + pageSize < docs.length,
      })
    },
    findByID: ({ collection, id }: { collection: string; id: number | string }) =>
      Promise.resolve(
        (store[collection] ?? []).find((doc) => String(doc.id) === String(id)) ?? null,
      ),
    logger: {
      error: (message: unknown) => logs.push({ level: 'error', message }),
      info: (message: unknown) => logs.push({ level: 'info', message }),
      warn: (message: unknown) => logs.push({ level: 'warn', message }),
    },
    update: ({ collection, data, id }: { collection: string; data: Doc; id: number | string }) => {
      updates.push({ collection, data, id })

      if ((options.failUpdates ?? []).includes(String(id))) {
        return Promise.reject(new Error(`refusing to write ${String(id)}`))
      }

      const docs = store[collection] ?? []
      const index = docs.findIndex((doc) => String(doc.id) === String(id))

      if (index === -1) {
        return Promise.reject(new Error(`no document ${String(id)} in ${collection}`))
      }

      const next = { ...docs[index], ...data }

      docs[index] = next

      return Promise.resolve(next)
    },
  }

  return { counts, logs, payload: payload as unknown as Payload, store, updates }
}

export const review = (values: Partial<Doc> & { id: string }): Doc => ({
  product: 'p1',
  rating: 5,
  status: 'approved',
  ...values,
})

export const order = (values: Partial<Doc> & { id: string }): Doc => ({
  items: [{ product: 'p1', quantity: 1 }],
  status: 'processing',
  ...values,
})

export const request = (
  fake: Fake,
  user: Doc | null = null,
  extras: { headers?: Record<string, string> } = {},
): PayloadRequest =>
  ({
    context: {},
    headers: new Headers(extras.headers ?? {}),
    payload: fake.payload,
    query: {},
    user,
  }) as unknown as PayloadRequest
