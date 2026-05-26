import type { AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS } from '../../services/analytics/index.js'
import { getAgentContext } from '../agentContext.js'
import { getInitialSettings } from '../settings/settings.js'
import { isEnvTruthy } from '../envUtils.js'

export type APIProvider =
  | 'firstParty'
  | 'bedrock'
  | 'vertex'
  | 'foundry'
  | 'openai'
  | 'gemini'
  | 'grok'

export const AGENT_PROVIDER_OVERRIDE_ENV_VAR = 'CLAUDE_CODE_PROVIDER_OVERRIDE'

export const AGENT_PROVIDER_VALUES = [
  'anthropic',
  'bedrock',
  'vertex',
  'foundry',
  'openai',
  'gemini',
  'grok',
] as const

export function getAgentProvider(raw: unknown): APIProvider | undefined {
  if (typeof raw !== 'string') {
    return undefined
  }

  switch (raw.trim().toLowerCase()) {
    case 'anthropic':
    case 'firstparty':
      return 'firstParty'
    case 'bedrock':
    case 'vertex':
    case 'foundry':
    case 'openai':
    case 'gemini':
    case 'grok':
      return raw.trim().toLowerCase() as Exclude<APIProvider, 'firstParty'>
    default:
      return undefined
  }
}

export function getEffectiveProvider(agentProvider?: unknown): APIProvider {
  return getAgentProvider(agentProvider) ?? getAPIProvider()
}

export function formatProviderOverride(provider: APIProvider): string {
  return provider === 'firstParty' ? 'anthropic' : provider
}

export function getAPIProvider(): APIProvider {
  const agentProvider = getAgentContext()?.provider
  if (agentProvider) return agentProvider

  const envOverride = getAgentProvider(
    process.env[AGENT_PROVIDER_OVERRIDE_ENV_VAR],
  )
  if (envOverride) return envOverride

  const modelType = getInitialSettings().modelType
  if (modelType === 'openai') return 'openai'
  if (modelType === 'gemini') return 'gemini'
  if (modelType === 'grok') return 'grok'

  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_BEDROCK)) return 'bedrock'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_VERTEX)) return 'vertex'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_FOUNDRY)) return 'foundry'

  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_OPENAI)) return 'openai'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_GEMINI)) return 'gemini'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_GROK)) return 'grok'

  return 'firstParty'
}

export function getAPIProviderForStatsig(): AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS {
  return getAPIProvider() as AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS
}

/**
 * Check if ANTHROPIC_BASE_URL is a first-party Anthropic API URL.
 * Returns true if not set (default API) or points to api.anthropic.com
 * (or api-staging.anthropic.com for ant users).
 */
export function isFirstPartyAnthropicBaseUrl(): boolean {
  const baseUrl = process.env.ANTHROPIC_BASE_URL
  // TODO: 这里会有问题, 只配置了 openai 协议的用户, 按理说会为 true 导致问题
  if (!baseUrl) {
    return true
  }
  try {
    const host = new URL(baseUrl).host
    const allowedHosts = ['api.anthropic.com']
    if (process.env.USER_TYPE === 'ant') {
      allowedHosts.push('api-staging.anthropic.com')
    }
    return allowedHosts.includes(host)
  } catch {
    return false
  }
}
