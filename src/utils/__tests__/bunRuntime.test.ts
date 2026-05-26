import { describe, expect, test } from 'bun:test'
import { canUseBunGc } from '../bunRuntime.js'

describe('canUseBunGc', () => {
  test('returns false when Bun runtime is unavailable', () => {
    expect(canUseBunGc(undefined)).toBe(false)
  })

  test('returns false when Bun.gc is missing', () => {
    expect(canUseBunGc({})).toBe(false)
  })

  test('returns true when Bun.gc is a function', () => {
    expect(
      canUseBunGc({
        gc: () => {},
      }),
    ).toBe(true)
  })
})
