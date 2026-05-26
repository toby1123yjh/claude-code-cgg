import { describe, expect, test } from 'bun:test'
import {
  adaptGeminiStreamToAnthropic,
  adaptGeminiTextStreamToAnthropic,
} from '../streamAdapter.js'
import type { TextStreamPart } from 'ai'
import type { GeminiStreamChunk } from '../types.js'

function mockStream(
  chunks: GeminiStreamChunk[],
): AsyncIterable<GeminiStreamChunk> {
  return {
    [Symbol.asyncIterator]() {
      let index = 0
      return {
        async next() {
          if (index >= chunks.length) {
            return { done: true, value: undefined }
          }
          return { done: false, value: chunks[index++] }
        },
      }
    },
  }
}

async function collectEvents(chunks: GeminiStreamChunk[]) {
  const events: any[] = []
  for await (const event of adaptGeminiStreamToAnthropic(
    mockStream(chunks),
    'gemini-2.5-flash',
  )) {
    events.push(event)
  }
  return events
}

function mockTextStream(
  parts: TextStreamPart<any>[],
): AsyncIterable<TextStreamPart<any>> {
  return {
    [Symbol.asyncIterator]() {
      let index = 0
      return {
        async next() {
          if (index >= parts.length) {
            return { done: true, value: undefined }
          }
          return { done: false, value: parts[index++] }
        },
      }
    },
  }
}

async function collectTextStreamEvents(parts: TextStreamPart<any>[]) {
  const events: any[] = []
  for await (const event of adaptGeminiTextStreamToAnthropic(
    mockTextStream(parts),
    'gemini-2.5-pro',
  )) {
    events.push(event)
  }
  return events
}

describe('adaptGeminiStreamToAnthropic', () => {
  test('converts text chunks', async () => {
    const events = await collectEvents([
      {
        candidates: [
          {
            content: {
              parts: [{ text: 'Hello' }],
            },
          },
        ],
      },
      {
        candidates: [
          {
            content: {
              parts: [{ text: ' world' }],
            },
            finishReason: 'STOP',
          },
        ],
      },
    ])

    const textDeltas = events.filter(
      event =>
        event.type === 'content_block_delta' && event.delta.type === 'text_delta',
    )

    expect(events[0].type).toBe('message_start')
    expect(textDeltas).toHaveLength(2)
    expect(textDeltas[0].delta.text).toBe('Hello')
    expect(textDeltas[1].delta.text).toBe(' world')

    const messageDelta = events.find(event => event.type === 'message_delta')
    expect(messageDelta.delta.stop_reason).toBe('end_turn')
  })

  test('converts thinking chunks and signatures', async () => {
    const events = await collectEvents([
      {
        candidates: [
          {
            content: {
              parts: [{ text: 'Think', thought: true }],
            },
          },
        ],
      },
      {
        candidates: [
          {
            content: {
              parts: [{ thought: true, thoughtSignature: 'sig-123' }],
            },
            finishReason: 'STOP',
          },
        ],
      },
    ])

    const blockStart = events.find(event => event.type === 'content_block_start')
    expect(blockStart.content_block.type).toBe('thinking')

    const signatureDelta = events.find(
      event =>
        event.type === 'content_block_delta' &&
        event.delta.type === 'signature_delta',
    )
    expect(signatureDelta.delta.signature).toBe('sig-123')
  })

  test('converts function calls to tool_use blocks', async () => {
    const events = await collectEvents([
      {
        candidates: [
          {
            content: {
              parts: [
                {
                  functionCall: {
                    name: 'bash',
                    args: { command: 'ls' },
                  },
                  thoughtSignature: 'sig-tool',
                },
              ],
            },
            finishReason: 'STOP',
          },
        ],
      },
    ])

    const blockStart = events.find(event => event.type === 'content_block_start')
    expect(blockStart.content_block.type).toBe('tool_use')
    expect(blockStart.content_block.name).toBe('bash')

    const signatureDelta = events.find(
      event =>
        event.type === 'content_block_delta' &&
        event.delta.type === 'signature_delta',
    )
    expect(signatureDelta.delta.signature).toBe('sig-tool')

    const inputDelta = events.find(
      event =>
        event.type === 'content_block_delta' &&
        event.delta.type === 'input_json_delta',
    )
    expect(inputDelta.delta.partial_json).toBe('{"command":"ls"}')

    const messageDelta = events.find(event => event.type === 'message_delta')
    expect(messageDelta.delta.stop_reason).toBe('tool_use')
  })

  test('maps usage metadata into output tokens', async () => {
    const events = await collectEvents([
      {
        candidates: [
          {
            content: {
              parts: [{ text: 'Hello' }],
            },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: {
          promptTokenCount: 10,
          candidatesTokenCount: 5,
          thoughtsTokenCount: 2,
        },
      },
    ])

    const messageStart = events.find(event => event.type === 'message_start')
    expect(messageStart.message.usage.input_tokens).toBe(10)

    const messageDelta = events.find(event => event.type === 'message_delta')
    expect(messageDelta.usage.output_tokens).toBe(7)
  })
})

describe('adaptGeminiTextStreamToAnthropic', () => {
  test('converts reasoning and text deltas with thought signatures', async () => {
    const events = await collectTextStreamEvents([
      { type: 'start' },
      {
        type: 'reasoning-start',
        id: 'reasoning-1',
        providerMetadata: { google: { thoughtSignature: 'sig-123' } },
      },
      {
        type: 'reasoning-delta',
        id: 'reasoning-1',
        text: 'Think',
        providerMetadata: { google: { thoughtSignature: 'sig-123' } },
      },
      { type: 'reasoning-end', id: 'reasoning-1' },
      {
        type: 'text-start',
        id: 'text-1',
        providerMetadata: { google: { thoughtSignature: 'sig-123' } },
      },
      {
        type: 'text-delta',
        id: 'text-1',
        text: 'Answer',
        providerMetadata: { google: { thoughtSignature: 'sig-123' } },
      },
      { type: 'text-end', id: 'text-1' },
      {
        type: 'finish-step',
        finishReason: 'stop',
        providerMetadata: undefined,
        rawFinishReason: 'STOP',
        response: {} as any,
        usage: {
          inputTokenDetails: {
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            noCacheTokens: 10,
          },
          inputTokens: 10,
          outputTokenDetails: {
            reasoningTokens: 2,
            textTokens: 5,
          },
          outputTokens: 7,
          totalTokens: 17,
        },
      },
      {
        type: 'finish',
        finishReason: 'stop',
        rawFinishReason: 'STOP',
        totalUsage: {
          inputTokenDetails: {
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            noCacheTokens: 10,
          },
          inputTokens: 10,
          outputTokenDetails: {
            reasoningTokens: 2,
            textTokens: 5,
          },
          outputTokens: 7,
          totalTokens: 17,
        },
      },
    ])

    const signatureDelta = events.find(
      event =>
        event.type === 'content_block_delta' &&
        event.delta.type === 'signature_delta',
    )
    expect(signatureDelta.delta.signature).toBe('sig-123')

    const messageDelta = events.find(event => event.type === 'message_delta')
    expect(messageDelta.delta.stop_reason).toBe('end_turn')
    expect(messageDelta.usage.output_tokens).toBe(7)
  })

  test('converts tool calls into tool_use blocks and preserves stop_reason', async () => {
    const events = await collectTextStreamEvents([
      { type: 'start' },
      {
        type: 'tool-call',
        input: { command: 'ls' },
        toolCallId: 'call-1',
        toolName: 'bash',
        providerMetadata: { google: { thoughtSignature: 'sig-tool' } },
      } as any,
      {
        type: 'finish-step',
        finishReason: 'tool-calls',
        providerMetadata: undefined,
        rawFinishReason: 'STOP',
        response: {} as any,
        usage: {
          inputTokenDetails: {
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            noCacheTokens: 5,
          },
          inputTokens: 5,
          outputTokenDetails: {
            reasoningTokens: 0,
            textTokens: 3,
          },
          outputTokens: 3,
          totalTokens: 8,
        },
      },
      {
        type: 'finish',
        finishReason: 'tool-calls',
        rawFinishReason: 'STOP',
        totalUsage: {
          inputTokenDetails: {
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            noCacheTokens: 5,
          },
          inputTokens: 5,
          outputTokenDetails: {
            reasoningTokens: 0,
            textTokens: 3,
          },
          outputTokens: 3,
          totalTokens: 8,
        },
      },
    ])

    const toolStart = events.find(event => event.type === 'content_block_start')
    expect(toolStart.content_block.type).toBe('tool_use')
    expect(toolStart.content_block.name).toBe('bash')

    const signatureDelta = events.find(
      event =>
        event.type === 'content_block_delta' &&
        event.delta.type === 'signature_delta',
    )
    expect(signatureDelta.delta.signature).toBe('sig-tool')

    const inputDelta = events.find(
      event =>
        event.type === 'content_block_delta' &&
        event.delta.type === 'input_json_delta',
    )
    expect(inputDelta.delta.partial_json).toBe('{"command":"ls"}')

    const messageDelta = events.find(event => event.type === 'message_delta')
    expect(messageDelta.delta.stop_reason).toBe('tool_use')
  })
})
