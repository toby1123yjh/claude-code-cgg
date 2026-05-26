import type {
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { ModelMessage } from 'ai'
import type {
  ChatCompletionAssistantMessageParam,
  ChatCompletionMessageParam,
  ChatCompletionSystemMessageParam,
  ChatCompletionToolMessageParam,
  ChatCompletionUserMessageParam,
} from 'openai/resources/chat/completions/completions.mjs'
import type { AssistantMessage, UserMessage } from '../../../types/message.js'
import type { SystemPrompt } from '../../../utils/systemPromptType.js'
import { normalizeOpenAIToolResult } from './toolTranslator.js'
import {
  deriveOpenAIWorkingState,
  formatOpenAIWorkingState,
} from './workingState.js'

export interface ConvertMessagesOptions {
  enableThinking?: boolean
}

export function buildOpenAIResponsesMessages(
  messages: (UserMessage | AssistantMessage)[],
  systemPrompt: SystemPrompt,
): ModelMessage[] {
  const result: ModelMessage[] = []
  const toolNameById = new Map<string, string>()
  const workingState = deriveOpenAIWorkingState(messages)

  const systemText = systemPromptToText(systemPrompt)
  if (systemText) {
    result.push({
      role: 'system',
      content: systemText,
    })
  }
  if (workingState) {
    result.push({
      role: 'system',
      content: formatOpenAIWorkingState(workingState),
    })
  }

  for (const msg of messages) {
    switch (msg.type) {
      case 'user':
        result.push(...convertInternalUserMessageToResponses(msg, toolNameById))
        break
      case 'assistant':
        result.push(
          ...convertInternalAssistantMessageToResponses(msg, toolNameById),
        )
        break
      default:
        break
    }
  }

  return result
}

export function buildOpenAIChatMessages(
  messages: (UserMessage | AssistantMessage)[],
  systemPrompt: SystemPrompt,
  options?: ConvertMessagesOptions,
): ChatCompletionMessageParam[] {
  const result: ChatCompletionMessageParam[] = []
  const enableThinking = options?.enableThinking ?? false
  const workingState = deriveOpenAIWorkingState(messages)
  const toolNameById = new Map<string, string>()

  const systemText = systemPromptToText(systemPrompt)
  if (systemText) {
    result.push({
      role: 'system',
      content: systemText,
    } satisfies ChatCompletionSystemMessageParam)
  }
  if (workingState) {
    result.push({
      role: 'system',
      content: formatOpenAIWorkingState(workingState),
    } satisfies ChatCompletionSystemMessageParam)
  }

  const turnBoundaries = new Set<number>()
  if (enableThinking) {
    let hasSeenAssistant = false
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i]
      if (msg.type === 'assistant') {
        hasSeenAssistant = true
      }
      if (msg.type === 'user' && hasSeenAssistant) {
        const content = msg.message.content
        const startsNewUserTurn =
          typeof content === 'string'
            ? content.length > 0
            : Array.isArray(content) &&
              content.some(
                (b: any) =>
                  typeof b === 'string' ||
                  (b &&
                    typeof b === 'object' &&
                    'type' in b &&
                    b.type !== 'tool_result'),
              )
        if (startsNewUserTurn) {
          turnBoundaries.add(i)
        }
      }
    }
  }

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    switch (msg.type) {
      case 'user':
        result.push(...convertInternalUserMessage(msg, toolNameById))
        break
      case 'assistant': {
        const preserveReasoning =
          enableThinking && !isBeforeAnyTurnBoundary(i, turnBoundaries)
        result.push(
          ...convertInternalAssistantMessage(
            msg,
            preserveReasoning,
            toolNameById,
          ),
        )
        break
      }
      default:
        break
    }
  }

  return result
}

function systemPromptToText(systemPrompt: SystemPrompt): string {
  if (!systemPrompt || systemPrompt.length === 0) return ''
  return systemPrompt.filter(Boolean).join('\n\n')
}

function isBeforeAnyTurnBoundary(i: number, boundaries: Set<number>): boolean {
  for (const b of boundaries) {
    if (i < b) return true
  }
  return false
}

function convertInternalUserMessage(
  msg: UserMessage,
  toolNameById: Map<string, string>,
): ChatCompletionMessageParam[] {
  const result: ChatCompletionMessageParam[] = []
  const content = msg.message.content

  if (typeof content === 'string') {
    result.push({
      role: 'user',
      content,
    } satisfies ChatCompletionUserMessageParam)
  } else if (Array.isArray(content)) {
    const textParts: string[] = []
    const toolResults: BetaToolResultBlockParam[] = []
    const imageParts: Array<{
      type: 'image_url'
      image_url: { url: string }
    }> = []

    for (const block of content) {
      if (typeof block === 'string') {
        textParts.push(block)
      } else if (block.type === 'text') {
        textParts.push(block.text)
      } else if (block.type === 'tool_result') {
        toolResults.push(block as BetaToolResultBlockParam)
      } else if (block.type === 'image') {
        const imagePart = convertImageBlockToOpenAI(
          block as unknown as Record<string, unknown>,
        )
        if (imagePart) {
          imageParts.push(imagePart)
        }
      }
    }

    for (const toolResult of toolResults) {
      result.push(convertToolResult(toolResult, toolNameById))
    }

    if (imageParts.length > 0) {
      const multiContent: Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      > = []
      if (textParts.length > 0) {
        multiContent.push({ type: 'text', text: textParts.join('\n') })
      }
      multiContent.push(...imageParts)
      result.push({
        role: 'user',
        content: multiContent,
      } satisfies ChatCompletionUserMessageParam)
    } else if (textParts.length > 0) {
      result.push({
        role: 'user',
        content: textParts.join('\n'),
      } satisfies ChatCompletionUserMessageParam)
    }
  }

  return result
}

function convertToolResult(
  block: BetaToolResultBlockParam,
  toolNameById: Map<string, string>,
): ChatCompletionToolMessageParam {
  const normalizedToolResult = normalizeOpenAIToolResult(
    block,
    toolNameById.get(block.tool_use_id),
  )

  return {
    role: 'tool',
    tool_call_id: normalizedToolResult.toolCallId,
    content: normalizedToolResult.content,
  } satisfies ChatCompletionToolMessageParam
}

function convertInternalAssistantMessage(
  msg: AssistantMessage,
  preserveReasoning = false,
  toolNameById?: Map<string, string>,
): ChatCompletionMessageParam[] {
  const content = msg.message.content

  if (typeof content === 'string') {
    return [
      {
        role: 'assistant',
        content,
      } satisfies ChatCompletionAssistantMessageParam,
    ]
  }

  if (!Array.isArray(content)) {
    return [
      {
        role: 'assistant',
        content: '',
      } satisfies ChatCompletionAssistantMessageParam,
    ]
  }

  const textParts: string[] = []
  const toolCalls: NonNullable<
    ChatCompletionAssistantMessageParam['tool_calls']
  > = []
  const reasoningParts: string[] = []

  for (const block of content) {
    if (typeof block === 'string') {
      textParts.push(block)
    } else if (block.type === 'text') {
      textParts.push(block.text)
    } else if (block.type === 'tool_use') {
      const toolUse = block as BetaToolUseBlock
      toolNameById?.set(toolUse.id, toolUse.name)
      toolCalls.push({
        id: toolUse.id,
        type: 'function',
        function: {
          name: toolUse.name,
          arguments:
            typeof toolUse.input === 'string'
              ? toolUse.input
              : JSON.stringify(toolUse.input),
        },
      })
    } else if (block.type === 'thinking' && preserveReasoning) {
      const thinkingText = (block as unknown as Record<string, unknown>)
        .thinking
      if (typeof thinkingText === 'string' && thinkingText) {
        reasoningParts.push(thinkingText)
      }
    }
  }

  const result: ChatCompletionAssistantMessageParam = {
    role: 'assistant',
    content: textParts.length > 0 ? textParts.join('\n') : null,
    ...(toolCalls.length > 0 && { tool_calls: toolCalls }),
    ...(reasoningParts.length > 0 && {
      reasoning_content: reasoningParts.join('\n'),
    }),
  }

  return [result]
}

function convertInternalUserMessageToResponses(
  msg: UserMessage,
  toolNameById: Map<string, string>,
): ModelMessage[] {
  const result: ModelMessage[] = []
  const content = msg.message.content

  if (typeof content === 'string') {
    result.push({
      role: 'user',
      content,
    })
    return result
  }

  if (!Array.isArray(content)) {
    return result
  }

  const toolResults: Array<Record<string, unknown>> = []
  const userParts: Array<Record<string, unknown>> = []

  for (const block of content) {
    if (typeof block === 'string') {
      userParts.push({
        type: 'text',
        text: block,
      })
      continue
    }

    if (block.type === 'text') {
      userParts.push({
        type: 'text',
        text: block.text,
      })
      continue
    }

    if (block.type === 'tool_result') {
      toolResults.push(
        convertToolResultToResponses(
          block as BetaToolResultBlockParam,
          toolNameById,
        ),
      )
      continue
    }

    if (block.type === 'image') {
      const imagePart = convertImageBlockToResponses(
        block as unknown as Record<string, unknown>,
      )
      if (imagePart) {
        userParts.push(imagePart)
      }
    }
  }

  if (toolResults.length > 0) {
    result.push({
      role: 'tool',
      content: toolResults as any,
    })
  }

  if (userParts.length === 1 && userParts[0]?.type === 'text') {
    result.push({
      role: 'user',
      content: userParts[0].text as string,
    })
  } else if (userParts.length > 0) {
    result.push({
      role: 'user',
      content: userParts as any,
    })
  }

  return result
}

function convertInternalAssistantMessageToResponses(
  msg: AssistantMessage,
  toolNameById: Map<string, string>,
): ModelMessage[] {
  const content = msg.message.content

  if (typeof content === 'string') {
    return [
      {
        role: 'assistant',
        content,
      },
    ]
  }

  if (!Array.isArray(content)) {
    return [
      {
        role: 'assistant',
        content: '',
      },
    ]
  }

  const parts: Array<Record<string, unknown>> = []

  for (const block of content) {
    if (typeof block === 'string') {
      parts.push({
        type: 'text',
        text: block,
      })
      continue
    }

    if (block.type === 'text') {
      parts.push({
        type: 'text',
        text: block.text,
      })
      continue
    }

    if (block.type === 'thinking') {
      const thinkingText = (block as unknown as Record<string, unknown>)
        .thinking
      if (typeof thinkingText === 'string' && thinkingText) {
        parts.push({
          type: 'reasoning',
          text: thinkingText,
        })
      }
      continue
    }

    if (block.type === 'tool_use') {
      const toolUse = block as BetaToolUseBlock
      toolNameById.set(toolUse.id, toolUse.name)
      parts.push({
        type: 'tool-call',
        input: parseToolCallInput(toolUse.input),
        toolCallId: toolUse.id,
        toolName: toolUse.name,
      })
    }
  }

  return [
    {
      role: 'assistant',
      content: parts as any,
    },
  ]
}

function convertToolResultToResponses(
  block: BetaToolResultBlockParam,
  toolNameById: Map<string, string>,
): Record<string, unknown> {
  const normalizedToolResult = normalizeOpenAIToolResult(
    block,
    toolNameById.get(block.tool_use_id),
  )

  return {
    type: 'tool-result',
    toolCallId: normalizedToolResult.toolCallId,
    toolName: toolNameById.get(normalizedToolResult.toolCallId) ?? 'unknown',
    output: normalizedToolResult.isError
      ? { type: 'error-text', value: normalizedToolResult.content }
      : { type: 'text', value: normalizedToolResult.content },
  }
}

function parseToolCallInput(input: unknown): unknown {
  if (typeof input !== 'string') {
    return input
  }

  try {
    return JSON.parse(input)
  } catch {
    return input
  }
}

function convertImageBlockToOpenAI(
  block: Record<string, unknown>,
): { type: 'image_url'; image_url: { url: string } } | null {
  const source = block.source as Record<string, unknown> | undefined
  if (!source) return null

  if (source.type === 'base64' && typeof source.data === 'string') {
    const mediaType = (source.media_type as string) || 'image/png'
    return {
      type: 'image_url',
      image_url: {
        url: `data:${mediaType};base64,${source.data}`,
      },
    }
  }

  if (source.type === 'url' && typeof source.url === 'string') {
    return {
      type: 'image_url',
      image_url: {
        url: source.url,
      },
    }
  }

  return null
}

function convertImageBlockToResponses(
  block: Record<string, unknown>,
): { image: string; mediaType?: string; type: 'image' } | null {
  const source = block.source as Record<string, unknown> | undefined
  if (!source) return null

  if (source.type === 'base64' && typeof source.data === 'string') {
    const mediaType = (source.media_type as string) || 'image/png'
    return {
      type: 'image',
      image: `data:${mediaType};base64,${source.data}`,
      mediaType,
    }
  }

  if (source.type === 'url' && typeof source.url === 'string') {
    return {
      type: 'image',
      image: source.url,
    }
  }

  return null
}
