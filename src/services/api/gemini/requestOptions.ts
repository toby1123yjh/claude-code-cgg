import type { EffortValue } from '../../../utils/effort.js'
import { convertEffortValueToLevel } from '../../../utils/effort.js'
import type { ThinkingConfig } from '../../../utils/thinking.js'
import {
  getGeminiModelPolicy,
  type GeminiRequestOptionDefaults,
} from './modelPolicy.js'
import type { GeminiRuntimeContext } from './runtimeContext.js'

export interface GeminiRequestOptions extends GeminiRequestOptionDefaults {
  temperature?: number
}

export function buildGeminiRequestOptions(params: {
  configuredOptions?: GeminiRequestOptions
  effortValue?: EffortValue
  model: string
  runtimeContext?: GeminiRuntimeContext
  temperatureOverride?: number
  thinkingConfig?: ThinkingConfig
}): GeminiRequestOptions {
  const {
    configuredOptions,
    effortValue,
    model,
    runtimeContext,
    temperatureOverride,
    thinkingConfig,
  } = params
  const policy = getGeminiModelPolicy(model)
  const defaults = policy.defaultRequestOptions

  if (thinkingConfig?.type === 'disabled') {
    return {
      ...(temperatureOverride !== undefined && {
        temperature: temperatureOverride,
      }),
    }
  }

  const strongThinkingDefaults =
    policy.isMainSessionTargetModel && runtimeContext?.isAgenticQuery
      ? {
          includeThoughts: true,
          thinkingLevel: 'high' as const,
        }
      : undefined

  const derivedThinkingConfig: NonNullable<GeminiRequestOptions['thinkingConfig']> =
    {
      ...(strongThinkingDefaults && strongThinkingDefaults),
      ...(thinkingConfig !== undefined &&
        defaults.thinkingConfig?.includeThoughts !== undefined && {
          includeThoughts: defaults.thinkingConfig.includeThoughts,
        }),
      ...(thinkingConfig?.type === 'enabled' && {
        thinkingBudget: thinkingConfig.budgetTokens,
      }),
      ...(effortValue !== undefined && {
        thinkingLevel: convertEffortValueToLevel(effortValue),
      }),
    }

  const mergedThinkingConfig =
    configuredOptions?.thinkingConfig ||
    Object.keys(derivedThinkingConfig).length > 0 ||
    strongThinkingDefaults
      ? {
          ...defaults.thinkingConfig,
          ...derivedThinkingConfig,
          ...configuredOptions?.thinkingConfig,
        }
      : undefined

  return {
    ...(temperatureOverride !== undefined && {
      temperature: temperatureOverride,
    }),
    ...(mergedThinkingConfig && {
      thinkingConfig: mergedThinkingConfig,
    }),
  }
}
