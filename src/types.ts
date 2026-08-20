import type { Access } from 'payload'

/**
 * The three states a review moves through. Only `approved` is publicly readable.
 */
export type ReviewStatus = 'approved' | 'pending' | 'rejected'

/**
 * A review as this package reads it. Every field is optional because a review
 * can be written by hand in the admin panel as well as through the API.
 */
export type ReviewDocument = {
  [key: string]: unknown
  authorEmail?: unknown
  customer?: unknown
  id: number | string
  product?: unknown
  rating?: unknown
  status?: unknown
}

/**
 * Who a review belongs to. A review carries a customer, an address, or both.
 */
export type ReviewIdentity = {
  customer: null | number | string
  email: null | string
}

/**
 * The aggregate held on a product, always derived from the approved rows and
 * never from a running total.
 */
export type RatingAggregate = {
  average: null | number
  count: number
}

export type ReviewsConfig = {
  /**
   * Access rule for reading every review, whatever its status, and for setting
   * the status field. Defaults to any authenticated user, which is the only
   * thing a package can assume about a role model it cannot see. Pass your own
   * rule if your customers sign in.
   */
  adminAccess?: Access
  /**
   * Field on the product holding the mean rating. Defaults to 'ratingAverage'.
   */
  averageFieldName?: string
  /**
   * Highest number of characters kept in the body of a review. Defaults to 4000.
   */
  bodyMaxLength?: number
  /**
   * Access rule for writing a review. Defaults to allowing anyone, because a
   * shop that only takes reviews from customers who signed in is the exception.
   */
  createAccess?: Access
  /**
   * Field on the product holding how many approved reviews it has.
   * Defaults to 'ratingCount'.
   */
  countFieldName?: string
  /**
   * Slug of the customers collection a review's `customer` points at.
   * Defaults to 'users'.
   */
  customersSlug?: string
  /**
   * Stops verifying, aggregating and refusing duplicates while leaving every
   * field in place, so that an existing database keeps its shape.
   */
  disabled?: boolean
  /**
   * Highest rating that can be given. Defaults to 5.
   */
  maxRating?: number
  /**
   * Highest number of characters kept in the author name. Defaults to 80.
   */
  nameMaxLength?: number
  /**
   * Refuses a second review of the same product by the same customer or the
   * same address. Defaults to true.
   */
  oneReviewPerCustomer?: boolean
  /**
   * Slug of the orders collection the verified purchase flag is computed from.
   * Defaults to 'orders'.
   */
  ordersSlug?: string
  /**
   * Slug of the products collection. Defaults to 'products'.
   */
  productsSlug?: string
  /**
   * Order statuses that count as a purchase. Defaults to `['processing', 'completed']`,
   * the two states of the ecommerce plugin that mean money was taken and kept.
   */
  purchaseStatuses?: string[]
  /**
   * Path of the endpoint that rebuilds every product's aggregate.
   * Defaults to '/product-reviews/rebuild'. It must not start with a collection
   * slug, because Payload resolves the first segment to a collection first.
   */
  rebuildEndpointPath?: string
  /**
   * Secret accepted by that endpoint as `Authorization: Bearer <secret>`.
   * Empty means only a signed in user may call it.
   */
  rebuildSecret?: string
  /**
   * Slug of the collection this package adds. Defaults to 'reviews'.
   */
  reviewsSlug?: string
  /**
   * Status a new review is given. Defaults to 'pending'.
   */
  startingStatus?: ReviewStatus
  /**
   * Highest number of characters kept in the title. Defaults to 120.
   */
  titleMaxLength?: number
  /**
   * Whether the aggregate is written onto the product. Defaults to true.
   * With it off the fields are still added and `productRating` still answers,
   * but nothing writes to your products collection.
   */
  writeAggregate?: boolean
}

export type ResolvedConfig = Omit<Required<ReviewsConfig>, 'adminAccess' | 'createAccess'> & {
  adminAccess: Access
  createAccess: Access
}
