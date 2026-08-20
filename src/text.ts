const isControl = (code: number): boolean => (code < 32 && code !== 9 && code !== 10) || code === 127

const stripControl = (value: string): string =>
  Array.from(value, (character) =>
    isControl(character.charCodeAt(0)) ? '' : character,
  ).join('')

/**
 * Trims, removes control characters and cuts to length. Tabs and line breaks
 * survive in a multiline value. Nothing is escaped and nothing is turned into
 * markup: a review is stored as the text it was written as, and rendering it
 * safely is the storefront's job.
 */
export const sanitiseText = (
  value: unknown,
  maxLength: number,
  options: { multiline?: boolean } = {},
): null | string => {
  if (typeof value !== 'string') {
    return null
  }

  const collapsed = options.multiline === true ? value : value.replace(/[\r\n]+/g, ' ')
  const cleaned = stripControl(collapsed).trim()

  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned
}

/**
 * Lower cases and trims an address, so that the same person is the same person
 * whichever way they typed it.
 */
export const normaliseEmail = (value: unknown): null | string => {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim().toLowerCase()

  return trimmed.includes('@') ? trimmed : null
}

export const relationshipID = (value: unknown): null | number | string => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string' && value !== '') {
    return value
  }

  if (value && typeof value === 'object') {
    return relationshipID((value as { id?: unknown }).id)
  }

  return null
}

export const wholeNumber = (value: unknown): null | number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null
  }

  return Math.round(value)
}
