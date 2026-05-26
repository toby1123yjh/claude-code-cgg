import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'

const createOpenAISpy = mock((options: Record<string, unknown>) => ({
  options,
  responses: (model: string) => `responses:${model}`,
}))
const getProxyFetchOptionsSpy = mock(() => ({
  dispatcher: 'proxy-dispatcher',
}))
const getBoundPreconnectSpy = mock(() => ((input: string) => input) as any)
const actualProxyModule = await import('src/utils/proxy.ts')
const actualFetchPreconnectModule = await import('src/utils/fetchPreconnect.ts')

mock.module('@ai-sdk/openai', () => ({
  createOpenAI: createOpenAISpy,
}))

mock.module('src/utils/proxy.js', () => ({
  ...actualProxyModule,
  getProxyFetchOptions: getProxyFetchOptionsSpy,
}))

mock.module('src/utils/fetchPreconnect.js', () => ({
  ...actualFetchPreconnectModule,
  getBoundPreconnect: getBoundPreconnectSpy,
}))

describe('getOpenAIProvider', () => {
  const originalEnv = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
    OPENAI_ORG_ID: process.env.OPENAI_ORG_ID,
    OPENAI_PROJECT_ID: process.env.OPENAI_PROJECT_ID,
  }

  beforeEach(async () => {
    process.env.OPENAI_API_KEY = 'test-key'
    process.env.OPENAI_BASE_URL = 'https://openai.example/v1'
    process.env.OPENAI_ORG_ID = 'org_123'
    process.env.OPENAI_PROJECT_ID = 'proj_456'

    createOpenAISpy.mockClear()
    getProxyFetchOptionsSpy.mockClear()
    getBoundPreconnectSpy.mockClear()

    const { clearOpenAIProviderCache } = await import('../client.js')
    clearOpenAIProviderCache()
  })

  afterEach(async () => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }

    const { clearOpenAIProviderCache } = await import('../client.js')
    clearOpenAIProviderCache()
  })

  test('caches provider instances when fetchOverride is omitted', async () => {
    const { getOpenAIProvider } = await import('../client.js')

    const first = getOpenAIProvider()
    const second = getOpenAIProvider()

    expect(first).toBe(second)
    expect(createOpenAISpy).toHaveBeenCalledTimes(1)
  })

  test('builds provider config from env and wraps fetch with proxy options', async () => {
    const fetchImpl = mock(async () => new Response(null, { status: 204 })) as any
    fetchImpl.preconnect = mock(() => undefined)

    const { getOpenAIProvider } = await import('../client.js')
    getOpenAIProvider({ fetchOverride: fetchImpl })

    expect(createOpenAISpy).toHaveBeenCalledTimes(1)
    const createArgs = createOpenAISpy.mock.calls[0]![0] as Record<string, any>

    expect(createArgs.apiKey).toBe('test-key')
    expect(createArgs.baseURL).toBe('https://openai.example/v1')
    expect(createArgs.organization).toBe('org_123')
    expect(createArgs.project).toBe('proj_456')
    expect(typeof createArgs.fetch).toBe('function')
    expect(createArgs.fetch.preconnect).toBeDefined()

    await createArgs.fetch('https://example.com', {
      method: 'POST',
      headers: { 'x-test': '1' },
    })

    expect(getProxyFetchOptionsSpy).toHaveBeenCalledWith({
      forAnthropicAPI: false,
    })
    expect(fetchImpl).toHaveBeenCalledWith('https://example.com', {
      dispatcher: 'proxy-dispatcher',
      method: 'POST',
      headers: { 'x-test': '1' },
    })
    expect(getBoundPreconnectSpy).toHaveBeenCalled()
  })
})
