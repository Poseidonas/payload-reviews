import type { Field } from 'payload'

import type { ResolvedConfig } from './types.js'

/**
 * The two fields the aggregate is written to on a product. Both are read only
 * in the admin panel, because the rows underneath decide them.
 */
export const productRatingFields = (config: ResolvedConfig): Field[] => [
  {
    name: config.averageFieldName,
    type: 'number',
    admin: {
      position: 'sidebar',
      readOnly: true,
    },
    index: true,
    label: 'Rating',
  },
  {
    name: config.countFieldName,
    type: 'number',
    admin: {
      position: 'sidebar',
      readOnly: true,
    },
    defaultValue: 0,
    index: true,
    label: 'Reviews',
  },
]

export const reviewFields = (config: ResolvedConfig): Field[] => [
  {
    name: 'product',
    type: 'relationship',
    index: true,
    label: 'Product',
    relationTo: config.productsSlug,
    required: true,
  },
  {
    name: 'rating',
    type: 'number',
    index: true,
    label: 'Rating',
    max: config.maxRating,
    min: 1,
    required: true,
  },
  {
    name: 'title',
    type: 'text',
    label: 'Title',
    maxLength: config.titleMaxLength,
  },
  {
    name: 'body',
    type: 'textarea',
    label: 'Review',
    maxLength: config.bodyMaxLength,
  },
  {
    name: 'authorName',
    type: 'text',
    label: 'Author',
    maxLength: config.nameMaxLength,
  },
  {
    name: 'authorEmail',
    type: 'email',
    admin: {
      position: 'sidebar',
    },
    index: true,
    label: 'Author email',
  },
  {
    name: 'customer',
    type: 'relationship',
    admin: {
      position: 'sidebar',
    },
    index: true,
    label: 'Customer',
    relationTo: config.customersSlug,
  },
  {
    name: 'status',
    type: 'select',
    admin: {
      position: 'sidebar',
    },
    defaultValue: config.startingStatus,
    index: true,
    label: 'Status',
    options: [
      { label: 'Pending', value: 'pending' },
      { label: 'Approved', value: 'approved' },
      { label: 'Rejected', value: 'rejected' },
    ],
    required: true,
  },
  {
    name: 'verifiedPurchase',
    type: 'checkbox',
    admin: {
      position: 'sidebar',
      readOnly: true,
    },
    defaultValue: false,
    index: true,
    label: 'Verified purchase',
  },
]
