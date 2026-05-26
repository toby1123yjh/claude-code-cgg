import {
  isGeminiMainSessionTargetModel,
  normalizeGeminiModelId,
} from './modelMapping.js'

export type GeminiThinkingLevel = 'low' | 'medium' | 'high' | 'max'

export interface GeminiRequestOptionDefaults {
  thinkingConfig?: {
    includeThoughts?: boolean
    thinkingBudget?: number
    thinkingLevel?: GeminiThinkingLevel
  }
}

export interface GeminiModelPolicy {
  continuityProfile?: 'default' | 'mainSessionStrong'
  defaultRequestOptions: GeminiRequestOptionDefaults
  isMainSessionTargetModel?: boolean
  normalizedModel: string
  promptProfile?: 'default' | 'mainSessionStrong'
  supportsThinking: boolean
}

export function isGemini25Model(model: string): boolean {
  return normalizeGeminiModelId(model).toLowerCase().startsWith('gemini-2.5')
}

export function getGeminiModelPolicy(model: string): GeminiModelPolicy {
  const normalizedModel = normalizeGeminiModelId(model)
  const isMainSessionTarget = isGeminiMainSessionTargetModel(normalizedModel)
  const supportsThinking =
    isMainSessionTarget || isGemini25Model(normalizedModel)

  return {
    continuityProfile: isMainSessionTarget ? 'mainSessionStrong' : 'default',
    defaultRequestOptions: supportsThinking
      ? {
          thinkingConfig: {
            includeThoughts: true,
          },
        }
      : {},
    isMainSessionTargetModel: isMainSessionTarget,
    normalizedModel,
    promptProfile: isMainSessionTarget ? 'mainSessionStrong' : 'default',
    supportsThinking,
  }
}
