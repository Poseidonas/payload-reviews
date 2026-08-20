import type { Access, CollectionConfig } from 'payload'

import { reviewFields } from './fields.js'
import { prepareReview, recountAfterChange, recountAfterDelete } from './hooks.js'
import type { ResolvedConfig } from './types.js'

/**
 * Reading is public but narrowed: anyone the admin rule does not accept sees
 * approved reviews and nothing else, whether they ask through the REST API,
 * GraphQL or the local API with access checks on.
 */
export const approvedOnlyRead = (config: ResolvedConfig): Access => {
  const access: Access = async (args) => {
    const allowed = await config.adminAccess(args)

    return allowed === true ? true : { status: { equals: 'approved' } }
  }

  return access
}

export const reviewsCollection = (config: ResolvedConfig): CollectionConfig => ({
  slug: config.reviewsSlug,
  access: {
    create: config.createAccess,
    delete: config.adminAccess,
    read: approvedOnlyRead(config),
    update: config.adminAccess,
  },
  admin: {
    defaultColumns: ['product', 'rating', 'status', 'verifiedPurchase', 'createdAt'],
    group: 'Ecommerce',
    useAsTitle: 'title',
  },
  fields: reviewFields(config),
  hooks: {
    afterChange: [recountAfterChange(config)],
    afterDelete: [recountAfterDelete(config)],
    beforeChange: [prepareReview(config)],
  },
  labels: {
    plural: 'Reviews',
    singular: 'Review',
  },
  timestamps: true,
})
