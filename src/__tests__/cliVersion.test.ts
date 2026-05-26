import { describe, expect, test } from 'bun:test'
import { getMacroDefines } from '../../scripts/defines'
import { DEFAULT_CLI_VERSION } from '../constants/version'

describe('cli versioning', () => {
  test('uses the cgg cli version constant', () => {
    expect(DEFAULT_CLI_VERSION).toBe('2.1.88-cgg.0.1')
  })

  test('injects the cli version into build-time macros', () => {
    expect(JSON.parse(getMacroDefines()['MACRO.VERSION']!)).toBe(
      DEFAULT_CLI_VERSION,
    )
  })
})
