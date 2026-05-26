import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { ToolChoice, ToolSet } from 'ai'
import type { ChatCompletionTool } from 'openai/resources/chat/completions/completions.mjs'
import {
  buildOpenAIChatToolChoice,
  buildOpenAIToolChoice,
  buildOpenAIToolSchemas,
  buildOpenAIToolSet,
} from '../../provider-adapters/openai/toolTranslator.js'

export function anthropicToolsToOpenAI(
  tools: BetaToolUnion[],
): ChatCompletionTool[] {
  return buildOpenAIToolSchemas(tools)
}

export function anthropicToolsToOpenAIToolSet(tools: BetaToolUnion[]): ToolSet {
  return buildOpenAIToolSet(tools)
}

export function anthropicToolChoiceToOpenAI(
  toolChoice: unknown,
): string | { type: 'function'; function: { name: string } } | undefined {
  return buildOpenAIChatToolChoice(toolChoice)
}

export function anthropicToolChoiceToOpenAIToolChoice(
  toolChoice: unknown,
): ToolChoice<Record<string, unknown>> | undefined {
  return buildOpenAIToolChoice(toolChoice)
}
