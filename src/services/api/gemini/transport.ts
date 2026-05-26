import { streamText, type ModelMessage, type ToolChoice, type ToolSet } from 'ai'
import type { GoogleGenerativeAIProviderOptions } from '@ai-sdk/google'
import type { GeminiRequestOptions } from './requestOptions.js'
import { getGeminiProvider } from './client.js'

export type GeminiTransportParams = {
  maxOutputTokens: number
  messages: ModelMessage[]
  model: string
  requestOptions: GeminiRequestOptions
  signal: AbortSignal
  temperatureOverride?: number
  toolChoice?: ToolChoice<ToolSet>
  tools: ToolSet
  fetchOverride?: typeof fetch
}

function normalizeGoogleThinkingLevel(
  thinkingLevel: GeminiRequestOptions['thinkingConfig'] extends infer T
    ? T extends { thinkingLevel?: infer L }
      ? L
      : never
    : never,
): GoogleGenerativeAIProviderOptions['thinkingConfig'] extends infer T
  ? T extends { thinkingLevel?: infer L }
    ? L
    : never
  : never {
  if (thinkingLevel === 'max') {
    return 'high'
  }

  return thinkingLevel as GoogleGenerativeAIProviderOptions['thinkingConfig'] extends infer T
    ? T extends { thinkingLevel?: infer L }
      ? L
      : never
    : never
}

function normalizeGoogleProviderOptions(
  requestOptions: GeminiRequestOptions,
): GoogleGenerativeAIProviderOptions | undefined {
  const {
    temperature: _unusedTemperature,
    thinkingConfig,
    ...rest
  } = requestOptions
  const googleOptions: GoogleGenerativeAIProviderOptions = {
    ...rest,
    ...(thinkingConfig && {
      thinkingConfig: {
        ...(thinkingConfig.includeThoughts !== undefined && {
          includeThoughts: thinkingConfig.includeThoughts,
        }),
        ...(thinkingConfig.thinkingBudget !== undefined && {
          thinkingBudget: thinkingConfig.thinkingBudget,
        }),
        ...(thinkingConfig.thinkingLevel !== undefined && {
          thinkingLevel: normalizeGoogleThinkingLevel(
            thinkingConfig.thinkingLevel,
          ),
        }),
      },
    }),
  }

  return Object.keys(googleOptions).length > 0 ? googleOptions : undefined
}

export function buildGeminiTransportArgs(params: GeminiTransportParams) {
  const provider = getGeminiProvider({
    fetchOverride: params.fetchOverride,
  })
  const googleProviderOptions = normalizeGoogleProviderOptions(
    params.requestOptions,
  )
  const temperature =
    params.temperatureOverride ?? params.requestOptions.temperature

  return {
    abortSignal: params.signal,
    maxOutputTokens: params.maxOutputTokens,
    messages: params.messages,
    model: provider.chat(params.model),
    maxRetries: 0,
    ...(googleProviderOptions && {
      providerOptions: {
        google: googleProviderOptions,
      },
    }),
    ...(temperature !== undefined && {
      temperature,
    }),
    ...(Object.keys(params.tools).length > 0 && {
      toolChoice: params.toolChoice,
      tools: params.tools,
    }),
  }
}

export function streamGeminiResponse(
  params: GeminiTransportParams,
): ReturnType<typeof streamText<ToolSet>> {
  return streamText(buildGeminiTransportArgs(params))
}
