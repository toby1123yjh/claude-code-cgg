import { beforeEach, describe, expect, mock, test } from 'bun:test'

let lastChatModel: string | null = null

mock.module('../client.js', () => ({
  getGeminiProvider: () => {
    const provider = ((model: string) => {
      lastChatModel = model
      return `google:${model}`
    }) as any
    provider.chat = (model: string) => {
      lastChatModel = model
      return `google:${model}`
    }
    return provider
  },
}))

describe('buildGeminiTransportArgs', () => {
  beforeEach(() => {
    lastChatModel = null
  })

  test('uses Google AI SDK chat model transport', async () => {
    const { buildGeminiTransportArgs } = await import('../transport.js')

    const args = buildGeminiTransportArgs({
      maxOutputTokens: 4096,
      messages: [],
      model: 'gemini-2.5-pro',
      requestOptions: {
        thinkingConfig: {
          includeThoughts: true,
        },
      },
      signal: new AbortController().signal,
      toolChoice: undefined,
      tools: {},
    })

    expect(lastChatModel).toBe('gemini-2.5-pro')
    expect(args.model as any).toBe('google:gemini-2.5-pro')
    expect(args.maxOutputTokens).toBe(4096)
  })

  test('passes Gemini-native provider options and temperature override through', async () => {
    const { buildGeminiTransportArgs } = await import('../transport.js')

    const args = buildGeminiTransportArgs({
      maxOutputTokens: 2048,
      messages: [],
      model: 'gemini-2.5-pro',
      requestOptions: {
        thinkingConfig: {
          includeThoughts: true,
          thinkingBudget: 1024,
          thinkingLevel: 'high',
        },
      },
      signal: new AbortController().signal,
      temperatureOverride: 0.4,
      toolChoice: undefined,
      tools: {},
    })

    expect(args.providerOptions).toEqual({
      google: {
        thinkingConfig: {
          includeThoughts: true,
          thinkingBudget: 1024,
          thinkingLevel: 'high',
        },
      },
    })
    expect(args.temperature).toBe(0.4)
  })

  test('passes tool set and tool choice through to AI SDK', async () => {
    const { buildGeminiTransportArgs } = await import('../transport.js')

    const args = buildGeminiTransportArgs({
      maxOutputTokens: 1024,
      messages: [],
      model: 'gemini-2.5-pro',
      requestOptions: {},
      signal: new AbortController().signal,
      toolChoice: { type: 'tool', toolName: 'bash' },
      tools: {
        bash: {
          description: 'Run shell commands',
          inputSchema: {
            jsonSchema: async () => ({
              properties: {
                command: { type: 'string' },
              },
              required: ['command'],
              type: 'object',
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
