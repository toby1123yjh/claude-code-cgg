import type {
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { ModelMessage } from 'ai'
import type { AssistantMessage, UserMessage } from '../../../types/message.js'
import { safeParseJSON } from '../../../utils/json.js'
import type { SystemPrompt } from '../../../utils/systemPromptType.js'
import { stripStaleGeminiThoughts } from './continuity.js'
import {
  GEMINI_THOUGHT_SIGNATURE_FIELD,
  type GeminiContent,
  type GeminiGenerateContentRequest,
  type GeminiPart,
} from './types.js'

export function anthropicMessagesToGeminiModelMessages(
  messages: (UserMessage | AssistantMessage)[],
  systemPrompt: SystemPrompt,
): ModelMessage[] {
  const result: ModelMessage[] = []
  const toolNamesById = new Map<string, string>()
  const normalizedMessages = stripStaleGeminiThoughts(messages)
  const systemText = systemPromptToText(systemPrompt)

  if (systemText) {
    result.push({
      role: 'system',
      content: systemText,
    })
  }

  for (const msg of normalizedMessages) {
    switch (msg.type) {
      case 'user':
        result.push(
          ...convertInternalUserMessageToGeminiModelMessages(
            msg,
            toolNamesById,
          ),
        )
        break
      case 'assistant':
        result.push(
          ...convertInternalAssistantMessageToGeminiModelMessages(
            msg,
            toolNamesById,
          ),
        )
        break
      default:
        break
    }
  }

  return result
}

export function anthropicMessagesToGemini(
  messages: (UserMessage | AssistantMessage)[],
  systemPrompt: SystemPrompt,
): Pick<GeminiGenerateContentRequest, 'contents' | 'systemInstruction'> {
  const contents: GeminiContent[] = []
  const toolNamesById = new Map<string, string>()
  const normalizedMessages = stripStaleGeminiThoughts(messages)

  for (const msg of normalizedMessages) {
    if (msg.type === 'assistant') {
      const content = convertInternalAssistantMessage(msg)
      if (content.parts.length > 0) {
        contents.push(content)
      }

      const assistantContent = msg.message.content
      if (Array.isArray(assistantContent)) {
        for (const block of assistantContent) {
          if (typeof block !== 'string' && block.type === 'tool_use') {
            toolNamesById.set(block.id, block.name)
          }
        }
      }
      continue
    }

    if (msg.type === 'user') {
      const content = convertInternalUserMessage(msg, toolNamesById)
      if (content.parts.length > 0) {
        contents.push(content)
      }
    }
  }

  const systemText = systemPromptToText(systemPrompt)

  return {
    contents,
    ...(systemText
      ? {
          systemInstruction: {
            parts: [{ text: systemText }],
          },
        }
      : {}),
  }
}

function convertInternalUserMessageToGeminiModelMessages(
  msg: UserMessage,
  toolNamesById: ReadonlyMap<string, string>,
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
      if (block.text.length > 0) {
        userParts.push({
          type: 'text',
          text: block.text,
        })
      }
      continue
    }

    if (block.type === 'tool_result') {
      toolResults.push(
        convertToolResultToGeminiModelPart(
          block as BetaToolResultBlockParam,
          toolNamesById,
        ),
      )
      continue
    }

    if (block.type === 'image') {
      const imagePart = convertImageBlockToGeminiModelPart(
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

function systemPromptToText(systemPrompt: SystemPrompt): string {
  if (!systemPrompt || systemPrompt.length === 0) return ''
  return systemPrompt.filter(Boolean).join('\n\n')
}

function convertInternalUserMessage(
  msg: UserMessage,
  toolNamesById: ReadonlyMap<string, string>,
): GeminiContent {
  const content = msg.message.content

  if (typeof content === 'string') {
    return {
      role: 'user',
      parts: createTextGeminiParts(content),
    }
  }

  if (!Array.isArray(content)) {
    return { role: 'user', parts: [] }
  }

  return {
    role: 'user',
    parts: content.flatMap(block =>
      convertUserContentBlockToGeminiParts(block as unknown as string | Record<string, unknown>, toolNamesById),
    ),
  }
}

function convertToolResultToGeminiModelPart(
  block: BetaToolResultBlockParam,
  toolNamesById: ReadonlyMap<string, string>,
): Record<string, unknown> {
  const normalizedContent = normalizeToolResultContent(block.content)
  const output =
    typeof normalizedContent === 'string'
      ? block.is_error
        ? {
            type: 'error-text',
            value: normalizedContent,
          }
        : {
            type: 'text',
            value: normalizedContent,
          }
      : block.is_error
        ? {
            type: 'error-json',
            value: normalizedContent,
          }
        : {
            type: 'json',
            value: normalizedContent,
          }

  return {
    type: 'tool-result',
    toolCallId: block.tool_use_id,
    toolName: toolNamesById.get(block.tool_use_id) ?? block.tool_use_id,
    output,
  }
}

function convertUserContentBlockToGeminiParts(
  block: string | Record<string, unknown>,
  toolNamesById: ReadonlyMap<string, string>,
): GeminiPart[] {
  if (typeof block === 'string') {
    return createTextGeminiParts(block)
  }

  if (block.type === 'text') {
    return createTextGeminiParts(block.text)
  }

  if (block.type === 'tool_result') {
    const toolResult = block as unknown as BetaToolResultBlockParam
    return [
      {
        functionResponse: {
          name: toolNamesById.get(toolResult.tool_use_id) ?? toolResult.tool_use_id,
          response: toolResultToResponseObject(toolResult),
        },
      },
    ]
  }

  // 将 Anthropic image 块转换为 Gemini inlineData
  if (block.type === 'image') {
    const source = block.source as Record<string, unknown> | undefined
    if (source?.type === 'base64' && typeof source.data === 'string') {
      const mediaType = (source.media_type as string) || 'image/png'
      return [
        {
          inlineData: {
            mimeType: mediaType,
            data: source.data,
          },
        },
      ]
    }
    // url 类型的图片，Gemini 不直接支持，转为文本描述
    if (source?.type === 'url' && typeof source.url === 'string') {
      return createTextGeminiParts(`[image: ${source.url}]`)
    }
  }

  return []
}

function convertImageBlockToGeminiModelPart(
  block: Record<string, unknown>,
): Record<string, unknown> | null {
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

function convertInternalAssistantMessage(msg: AssistantMessage): GeminiContent {
  const content = msg.message.content

  if (typeof content === 'string') {
    return {
      role: 'model',
      parts: createTextGeminiParts(content),
    }
  }

  if (!Array.isArray(content)) {
    return { role: 'model', parts: [] }
  }

  const parts: GeminiPart[] = []
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push(...createTextGeminiParts(block))
      continue
    }

    if (block.type === 'text') {
      parts.push(
        ...createTextGeminiParts(
          block.text,
          getGeminiThoughtSignature(block as unknown as Record<string, unknown>),
        ),
      )
      continue
    }

    if (block.type === 'thinking') {
      const thinkingPart = createThinkingGeminiPart(
        block.thinking,
        block.signature,
      )
      if (thinkingPart) {
        parts.push(thinkingPart)
      }
      continue
    }

    if (block.type === 'tool_use') {
      const toolUse = block as unknown as BetaToolUseBlock
      parts.push({
        functionCall: {
          name: toolUse.name,
          args: normalizeToolUseInput(toolUse.input),
        },
        ...(getGeminiThoughtSignature(block as unknown as Record<string, unknown>) && {
          thoughtSignature: getGeminiThoughtSignature(block as unknown as Record<string, unknown>),
        }),
      })
    }
  }

  return { role: 'model', parts }
}

function convertInternalAssistantMessageToGeminiModelMessages(
  msg: AssistantMessage,
  toolNamesById: Map<string, string>,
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
      if (block.text.length > 0) {
        parts.push({
          type: 'text',
          text: block.text,
          ...getGeminiModelProviderOptions(
            getGeminiThoughtSignature(block as unknown as Record<string, unknown>),
          ),
        })
      }
      continue
    }

    if (block.type === 'thinking') {
      if (block.thinking.length > 0) {
        parts.push({
          type: 'reasoning',
          text: block.thinking,
          ...getGeminiModelProviderOptions(block.signature),
        })
      }
      continue
    }

    if (block.type === 'tool_use') {
      const toolUse = block as unknown as BetaToolUseBlock
      toolNamesById.set(toolUse.id, toolUse.name)
      parts.push({
        type: 'tool-call',
        toolCallId: toolUse.id,
        toolName: toolUse.name,
        input: normalizeToolUseInput(toolUse.input),
        ...getGeminiModelProviderOptions(
          getGeminiThoughtSignature(block as unknown as Record<string, unknown>),
        ),
      })
    }
  }

  return [
    {
      role: 'assistant',
      content: parts.length > 0 ? (parts as any) : '',
    },
  ]
}

function createTextGeminiParts(
  value: unknown,
  thoughtSignature?: string,
): GeminiPart[] {
  if (typeof value !== 'string' || value.length === 0) {
    return []
  }

  return [
    {
      text: value,
      ...(thoughtSignature && { thoughtSignature }),
    },
  ]
}

function createThinkingGeminiPart(
  value: unknown,
  thoughtSignature?: string,
): GeminiPart | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return undefined
  }

  return {
    text: value,
    thought: true,
    ...(thoughtSignature && { thoughtSignature }),
  }
}

function normalizeToolUseInput(input: unknown): Record<string, unknown> {
  if (typeof input === 'string') {
    const parsed = safeParseJSON(input)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    return parsed === null ? {} : { value: parsed }
  }

  if (input && typeof input === 'object' && !Array.isArray(input)) {
    return input as Record<string, unknown>
  }

  return input === undefined ? {} : { value: input }
}

function toolResultToResponseObject(
  block: BetaToolResultBlockParam,
): Record<string, unknown> {
  const result = normalizeToolResultContent(block.content)
  if (
    result &&
    typeof result === 'object' &&
    !Array.isArray(result)
  ) {
    return block.is_error ? { ...(result as Record<string, unknown>), is_error: true } : result as Record<string, unknown>
  }

  return {
    result,
    ...(block.is_error ? { is_error: true } : {}),
  }
}

function normalizeToolResultContent(content: unknown): unknown {
  if (typeof content === 'string') {
    const parsed = safeParseJSON(content)
    return parsed ?? content
  }

  if (Array.isArray(content)) {
    const text = content
      .map(part => {
        if (typeof part === 'string') return part
        if (
          part &&
          typeof part === 'object' &&
          'text' in part &&
          typeof part.text === 'string'
        ) {
          return part.text
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')

    const parsed = safeParseJSON(text)
    return parsed ?? text
  }

  return content ?? ''
}

function getGeminiThoughtSignature(block: Record<string, unknown>): string | undefined {
  const signature = block[GEMINI_THOUGHT_SIGNATURE_FIELD]
  return typeof signature === 'string' && signature.length > 0
    ? signature
    : undefined
}

function getGeminiModelProviderOptions(
  thoughtSignature: string | undefined,
): { providerOptions: { google: { thoughtSignature: string } } } | undefined {
  if (!thoughtSignature) {
    return undefined
  }

  return {
    providerOptions: {
      google: {
        thoughtSignature,
      },
    },
  }
}
