import { describe, expect, it } from 'vitest'

import { normaliseEmail, relationshipID, sanitiseText, wholeNumber } from '../src/text.js'

const bell = String.fromCharCode(7)
const nul = String.fromCharCode(0)
const del = String.fromCharCode(127)

describe('sanitiseText', () => {
  it('trims the value', () => {
    expect(sanitiseText('  good  ', 100)).toBe('good')
  })

  it('cuts to the length given', () => {
    expect(sanitiseText('abcdefghij', 4)).toBe('abcd')
  })

  it('trims again after cutting, so a cut never ends in a space', () => {
    expect(sanitiseText('abc defgh', 4)).toBe('abc')
  })

  it('turns line breaks into spaces in a single line value', () => {
    expect(sanitiseText('one\ntwo', 100)).toBe('one two')
  })

  it('keeps line breaks in a multiline value', () => {
    expect(sanitiseText('one\ntwo', 100, { multiline: true })).toBe('one\ntwo')
  })

  it('removes control characters', () => {
    expect(sanitiseText(`a${bell}b${nul}c${del}`, 100)).toBe('abc')
  })

  it('removes a carriage return from a multiline value', () => {
    expect(sanitiseText('one\r\ntwo', 100, { multiline: true })).toBe('one\ntwo')
  })

  it('keeps a tab in a multiline value', () => {
    expect(sanitiseText('a\tb', 100, { multiline: true })).toBe('a\tb')
  })

  it('leaves markup exactly as it was written, escaping nothing', () => {
    expect(sanitiseText('<b>bold</b> & <script>', 100)).toBe('<b>bold</b> & <script>')
  })

  it('returns null for a value that is not a string', () => {
    expect(sanitiseText(42, 100)).toBeNull()
    expect(sanitiseText(undefined, 100)).toBeNull()
    expect(sanitiseText({ text: 'x' }, 100)).toBeNull()
  })

  it('returns an empty string for whitespace only', () => {
    expect(sanitiseText('   ', 100)).toBe('')
  })
})

describe('normaliseEmail', () => {
  it('lower cases and trims', () => {
    expect(normaliseEmail('  Buyer@Example.COM ')).toBe('buyer@example.com')
  })

  it('refuses a value that is not an address', () => {
    expect(normaliseEmail('buyer')).toBeNull()
    expect(normaliseEmail('')).toBeNull()
    expect(normaliseEmail(42)).toBeNull()
  })
})

describe('relationshipID', () => {
  it('accepts a string id', () => {
    expect(relationshipID('p1')).toBe('p1')
  })

  it('accepts a numeric id', () => {
    expect(relationshipID(7)).toBe(7)
  })

  it('reads the id out of a populated relationship', () => {
    expect(relationshipID({ id: 'p1', title: 'Chair' })).toBe('p1')
  })

  it('returns null for nothing usable', () => {
    expect(relationshipID(null)).toBeNull()
    expect(relationshipID('')).toBeNull()
    expect(relationshipID({})).toBeNull()
  })
})

describe('wholeNumber', () => {
  it('rounds to the nearest whole star', () => {
    expect(wholeNumber(4.4)).toBe(4)
    expect(wholeNumber(4.5)).toBe(5)
  })

  it('returns null for a value that is not a number', () => {
    expect(wholeNumber('5')).toBeNull()
    expect(wholeNumber(Number.NaN)).toBeNull()
  })
})
