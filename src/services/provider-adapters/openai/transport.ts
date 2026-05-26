import { streamText, type ModelMessage, type ToolChoice, type ToolSet } from 'ai'
import type { OpenAIResponsesProviderOptions } from '@ai-sdk/openai'
import { getOpenAIProvider } from './client.js'

export type OpenAITransportParams = {
  maxOutputTokens: number
  messages: ModelMessage[]
  model: string
  requestOptions: OpenAIResponsesProviderOptions
  signal: AbortSignal
  temperatureOverride?: number
  toolChoice?: ToolChoice<ToolSet>
  tools: ToolSet
  fetchOverride?: typeof fetch
}

export function buildOpenAITransportArgs(params: OpenAITransportParams) {
  const provider = getOpenAIProvider({
    fetchOverride: params.fetchOverride,
  })

  const shouldForwardTemperature =
    params.requestOptions.reasoningEffort == null ||
    params.requestOptions.reasoningEffort === 'none'

  return {
    abortSignal: params.signal,
    maxOutputTokens: params.maxOutputTokens,
    messages: params.messages,
    model: provider.responses(params.model),
    maxRetries: 0,
    providerOptions: {
      openai: params.requestOptions,
    },
    ...(shouldForwardTemperature &&
      params.temperatureOverride !== undefined && {
        temperature: params.temperatureOverride,
      }),
    ...(Object.keys(params.tools).length > 0 && {
      toolChoice: params.toolChoice,
      tools: params.tools,
    }),
  }
}

export function streamOpenAIResponse(
  params: OpenAITransportParams,
): ReturnType<typeof streamText<ToolSet>> {
  return streamText(buildOpenAITransportArgs(params))
}
