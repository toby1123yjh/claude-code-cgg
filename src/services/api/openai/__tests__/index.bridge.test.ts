import { describe, expect, test } from 'bun:test'

describe('openai index bridge', () => {
  test('legacy openai index file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../index.ts', import.meta.url),
    ).text()

    expect(source).toContain('assembleOpenAIFinalAssistantOutputs')
    expect(source).toContain('queryModelOpenAI')
    expect(source).toContain("from '../../provider-adapters/openai/index.js'")
  })
})
