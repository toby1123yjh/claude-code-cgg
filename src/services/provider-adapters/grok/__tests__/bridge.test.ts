import { describe, expect, mock, test } from 'bun:test'

const queryModelGrok = mock(async function* () {
  yield { type: 'mock-stream', provider: 'grok-legacy' }
})

mock.module('../../../api/grok/index.js', () => ({
  queryModelGrok,
}))

const { queryGrokBridge } = await import('../bridge')

function createQueryArgs() {
  return {
    messages: [],
    options: {
      model: 'grok-test-model',
    },
    provider: 'grok',
    signal: new AbortController().signal,
    systemPrompt: [],
    thinkingConfig: { type: 'disabled' },
    tools: [],
  } as any
}

describe('queryGrokBridge', () => {
  test('delegates to the legacy grok implementation', async () => {
    const events = []

    for await (const event of queryGrokBridge(createQueryArgs())) {
      events.push(event)
    }

    expect(queryModelGrok).toHaveBeenCalledTimes(1)
    expect(events).toEqual([{ type: 'mock-stream', provider: 'grok-legacy' }])
  })
})
