import type { APIProvider } from '../../utils/model/providers.js'
import type { ProviderAdapter, ThirdPartyProvider } from './types.js'
import { geminiProviderAdapter } from './gemini/index.js'
import { grokProviderAdapter } from './grok/index.js'
import { openaiProviderAdapter } from './openai/index.js'

function unsupportedProviderError(provider: APIProvider): Error {
  if (provider === 'firstParty') {
    return new Error(
      'firstParty provider must stay on the Anthropic runtime path',
    )
  }
  return new Error(
    `provider adapters only support openai, gemini, and grok (received ${provider})`,
  )
}

export function isThirdPartyProvider(
  provider: APIProvider,
): provider is ThirdPartyProvider {
  return provider === 'openai' || provider === 'gemini' || provider === 'grok'
}

export function assertThirdPartyProvider(
  provider: APIProvider,
): asserts provider is ThirdPartyProvider {
  if (!isThirdPartyProvider(provider)) {
    throw unsupportedProviderError(provider)
  }
}

const providerAdapters: Record<ThirdPartyProvider, ProviderAdapter> = {
  openai: openaiProviderAdapter,
  gemini: geminiProviderAdapter,
  grok: grokProviderAdapter,
}

export function getProviderAdapter(
  provider: ThirdPartyProvider,
): ProviderAdapter {
  return providerAdapters[provider]
}
