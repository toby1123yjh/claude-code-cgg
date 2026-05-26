import { describe, expect, test } from 'bun:test'

describe('modelMapping bridge', () => {
  test('legacy modelMapping file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../modelMapping.ts', import.meta.url),
    ).text()

    expect(source).toContain(
      "from '../../provider-adapters/openai/modelMapping.js'",
    )
    expect(source).toContain('normalizeOpenAIModelId')
    expect(source).toContain('resolveOpenAIModel')
  })
})
