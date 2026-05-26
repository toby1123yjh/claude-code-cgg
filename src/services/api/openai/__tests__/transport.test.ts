import { beforeEach, describe, expect, mock, test } from 'bun:test'

let lastResponsesModel: string | null = null

mock.module('../../../provider-adapters/openai/client.js', () => ({
  getOpenAIProvider: () => ({
    responses: (model: string) => {
      lastResponsesModel = model
      return `responses:${model}`
    },
  }),
}))

describe('buildOpenAITransportArgs', () => {
  beforeEach(() => {
    lastResponsesModel = null
  })

  test('uses the OpenAI Responses model through AI SDK transport', async () => {
    const { buildOpenAITransportArgs } = await import(
      '../../../provider-adapters/openai/transport.js'
    )

    const args = buildOpenAITransportArgs({
      maxOutputTokens: 8192,
      messages: [],
      model: 'gpt-5',
      requestOptions: {
        reasoningEffort: 'medium',
        reasoningSummary: 'auto',
        store: false,
        textVerbosity: 'low',
      },
      signal: new AbortController().signal,
      toolChoice: undefined,
      tools: {},
    })

    expect(lastResponsesModel).toBe('gpt-5')
    expect(args.model as any).toBe('responses:gpt-5')
    expect(args.maxOutputTokens).toBe(8192)
  })

  test('passes provider-native OpenAI request options and omits temperature for reasoning defaults', async () => {
    const { buildOpenAITransportArgs } = await import(
      '../../../provider-adapters/openai/transport.js'
    )

    const args = buildOpenAITransportArgs({
      maxOutputTokens: 4096,
      messages: [],
      model: 'gpt-5',
      requestOptions: {
        reasoningEffort: 'medium',
        reasoningSummary: 'auto',
        store: false,
        textVerbosity: 'low',
      },
      signal: new AbortController().signal,
      temperatureOverride: 0.7,
      toolChoice: undefined,
      tools: {},
    })

    expect(args.providerOptions).toEqual({
      openai: {
        reasoningEffort: 'medium',
        reasoningSummary: 'auto',
        store: false,
        textVerbosity: 'low',
      },
    })
    expect(args.temperature).toBeUndefined()
  })

  test('keeps temperature override for non-reasoning models', async () => {
    const { buildOpenAITransportArgs } = await import(
      '../../../provider-adapters/openai/transport.js'
    )

    const args = buildOpenAITransportArgs({
      maxOutputTokens: 2048,
      messages: [],
      model: 'gpt-4o',
      requestOptions: {},
      signal: new AbortController().signal,
      temperatureOverride: 0.2,
      toolChoice: undefined,
      tools: {},
    })

    expect(args.temperature).toBe(0.2)
  })

  test('passes tool set and tool choice through to AI SDK', async () => {
    const { buildOpenAITransportArgs } = await import(
      '../../../provider-adapters/openai/transport.js'
    )

    const args = buildOpenAITransportArgs({
      maxOutputTokens: 1024,
      messages: [],
      model: 'gpt-5',
      requestOptions: {
        reasoningEffort: 'medium',
      },
      signal: new AbortController().signal,
      toolChoice: { type: 'tool', toolName: 'bash' },
      tools: {
        bash: {
          description: 'Run shell commands',
          inputSchema: {
            jsonSchema: async () => ({
              type: 'object',
              properties: {
                command: { type: 'string' },
              },
              required: ['command'],
            }),
          },
        },
      } as any,
    })

    expect(args.tools).toBeTruthy()
    expect(args.toolChoice).toEqual({
      type: 'tool',
      toolName: 'bash',
    })
  })
})
