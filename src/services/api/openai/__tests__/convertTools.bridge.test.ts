import { describe, expect, test } from 'bun:test'

describe('convertTools bridge', () => {
  test('legacy convertTools file stays a thin bridge into provider-adapters', async () => {
    const source = await Bun.file(
      new URL('../convertTools.ts', import.meta.url),
    ).text()

    expect(source).toContain('buildOpenAIChatToolChoice')
    expect(source).toContain('buildOpenAIToolChoice')
    expect(source).toContain('buildOpenAIToolSchemas')
    expect(source).toContain('buildOpenAIToolSet')
    expect(source).toContain(
      "from '../../provider-adapters/openai/toolTranslator.js'",
    )
  })
})
