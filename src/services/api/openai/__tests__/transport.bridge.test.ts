import { describe, expect, test } from 'bun:test'

describe('transport bridge', () => {
  test('legacy transport file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../transport.ts', import.meta.url),
    ).text()

    expect(source).toContain(
      "from '../../provider-adapters/openai/transport.js'",
    )
    expect(source).toContain('buildOpenAITransportArgs')
    expect(source).toContain('streamOpenAIResponse')
  })
})
