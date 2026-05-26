import { createOpenAI, type OpenAIProvider } from '@ai-sdk/openai'
import { getProxyFetchOptions } from 'src/utils/proxy.js'
import { getBoundPreconnect } from 'src/utils/fetchPreconnect.js'

let cachedProvider: OpenAIProvider | null = null

function createOpenAIFetch(fetchImpl: typeof fetch): typeof fetch {
  const wrappedFetch = ((
    input: URL | RequestInfo,
    init?: RequestInit | BunFetchRequestInit,
  ) => {
    const proxyOptions = getProxyFetchOptions({ forAnthropicAPI: false })
    return fetchImpl(input, {
      ...proxyOptions,
      ...init,
    } as RequestInit)
  }) as typeof fetch

  const sourceFetch = fetchImpl as typeof fetch & {
    preconnect?: typeof fetch.preconnect
  }
  const defaultFetch = fetch as typeof fetch & {
    preconnect?: typeof fetch.preconnect
  }
  const preconnect = getBoundPreconnect(sourceFetch, defaultFetch)
  if (preconnect) {
    wrappedFetch.preconnect = preconnect
  }

  return wrappedFetch
}

export function getOpenAIProvider(options?: {
  fetchOverride?: typeof fetch
}): OpenAIProvider {
  if (cachedProvider && !options?.fetchOverride) {
    return cachedProvider
  }

  const baseURL = process.env.OPENAI_BASE_URL
  const provider = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY || '',
    ...(baseURL && { baseURL }),
    ...(process.env.OPENAI_ORG_ID && { organization: process.env.OPENAI_ORG_ID }),
    ...(process.env.OPENAI_PROJECT_ID && {
      project: process.env.OPENAI_PROJECT_ID,
    }),
    fetch: createOpenAIFetch(options?.fetchOverride ?? fetch),
  })

  if (!options?.fetchOverride) {
    cachedProvider = provider
  }

  return provider
}

export function clearOpenAIProviderCache(): void {
  cachedProvider = null
}
