import { describe, expect, test } from 'bun:test'
import { normalizeOpenAIResponsesStream } from '../streamNormalizer'

async function* createOpenAIResponsesStream() {
  yield {
    id: 'response-1',
    type: 'text-start',
  }
  yield {
    id: 'response-1',
    text: 'hello',
    type: 'text-delta',
  }
  yield {
    id: 'response-1',
    type: 'text-end',
  }
  yield {
    finishReason: 'stop',
    totalUsage: {
      inputTokenDetails: {
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
      inputTokens: 10,
      outputTokenDetails: {
        reasoningTokens: 0,
      },
      outputTokens: 5,
    },
    type: 'finish',
  }
}

async function* createInterleavedOpenAIResponsesStream() {
  yield {
    id: 'reasoning-1',
    type: 'reasoning-start',
  }
  yield {
    id: 'reasoning-1',
    text: 'plan',
    type: 'reasoning-delta',
  }
  yield {
    id: 'reasoning-1',
    type: 'reasoning-end',
  }
  yield {
    id: 'text-1',
    type: 'text-start',
  }
  yield {
    id: 'text-1',
    text: 'looking at results',
    type: 'text-delta',
  }
  yield {
    id: 'tool-1',
    toolName: 'code_search',
    type: 'tool-input-start',
  }
  yield {
    delta: '{"query":"foo"}',
    id: 'tool-1',
    type: 'tool-input-delta',
  }
  yield {
    input: { query: 'foo' },
    toolCallId: 'tool-1',
    toolName: 'code_search',
    type: 'tool-call',
  }
  yield {
    finishReason: 'stop',
    totalUsage: {
      inputTokenDetails: {
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
      inputTokens: 10,
      outputTokenDetails: {
        reasoningTokens: 0,
      },
      outputTokens: 5,
    },
    type: 'finish',
  }
}

describe('openai stream normalizer', () => {
  test('emits a stable internal event sequence', async () => {
    const eventTypes = []

    for await (const event of normalizeOpenAIResponsesStream(
      createOpenAIResponsesStream() as any,
      'gpt-5.4',
    )) {
      eventTypes.push(event.type)
    }

    expect(eventTypes).toEqual([
      'message_start',
      'content_block_start',
      'content_block_delta',
      'content_block_stop',
      'message_delta',
      'message_stop',
    ])
  })

  test('closes text blocks before opening tool blocks in interleaved streams', async () => {
    const eventTypes = []

    for await (const event of normalizeOpenAIResponsesStream(
      createInterleavedOpenAIResponsesStream() as any,
      'gpt-5.4',
    )) {
      eventTypes.push(event.type)
    }

    expect(eventTypes).toEqual([
      'message_start',
      'content_block_start',
      'content_block_delta',
      'content_block_stop',
      'content_block_start',
      'content_block_delta',
      'content_block_stop',
      'content_block_start',
      'content_block_delta',
      'content_block_stop',
      'message_delta',
      'message_stop',
    ])
  })
})
