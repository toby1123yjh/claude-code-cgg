import { normalizeOpenAIModelId } from './modelMapping.js'

export type OpenAIReasoningEffort =
  | 'none'
  | 'minimal'
  | 'low'
  | 'medium'
  | 'high'
  | 'xhigh'

export type OpenAIReasoningSummary = 'auto' | 'detailed'

export type OpenAITextVerbosity = 'low' | 'medium' | 'high'

export interface OpenAIRequestOptionDefaults {
  reasoningEffort?: OpenAIReasoningEffort
  reasoningSummary?: OpenAIReasoningSummary
  store?: boolean
  textVerbosity?: OpenAITextVerbosity
}

export interface OpenAIModelPolicy {
  defaultRequestOptions: OpenAIRequestOptionDefaults
  isReasoningModel: boolean
  normalizedModel: string
}

export function isOfficialOpenAIReasoningModel(model: string): boolean {
  const normalizedModel = normalizeOpenAIModelId(model).toLowerCase()
  return (
    normalizedModel.startsWith('gpt-5') &&
    !normalizedModel.startsWith('gpt-5-chat')
  )
}

function getDefaultTextVerbosity(model: string): OpenAITextVerbosity {
  const normalizedModel = normalizeOpenAIModelId(model).toLowerCase()

  if (normalizedModel.includes('codex')) {
    return 'medium'
  }

  return 'low'
}

export function getOpenAIModelPolicy(model: string): OpenAIModelPolicy {
  const normalizedModel = normalizeOpenAIModelId(model)
  const isReasoningModel = isOfficialOpenAIReasoningModel(normalizedModel)

  if (!isReasoningModel) {
    return {
      defaultRequestOptions: {},
      isReasoningModel,
      normalizedModel,
    }
  }

  return {
    defaultRequestOptions: {
      reasoningEffort: 'xhigh',
      reasoningSummary: 'auto',
      store: false,
      textVerbosity: getDefaultTextVerbosity(normalizedModel),
    },
    isReasoningModel,
    normalizedModel,
  }
}
