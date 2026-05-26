import type { BetaRawMessageStreamEvent } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { TextStreamPart } from 'ai'
import { randomUUID } from 'crypto'
import type { GeminiPart, GeminiStreamChunk } from './types.js'
import { geminiUsageToAnthropicUsage } from './usage.js'

export async function* adaptGeminiStreamToAnthropic(
  stream: AsyncIterable<GeminiStreamChunk>,
  model: string,
): AsyncGenerator<BetaRawMessageStreamEvent, void> {
  const messageId = `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`
  let started = false
  let stopped = false
  let nextContentIndex = 0
  let openTextLikeBlock:
    | { index: number; type: 'text' | 'thinking' }
    | null = null
  let sawToolUse = false
  let finishReason: string | undefined
  let inputTokens = 0
  let outputTokens = 0

  for await (const chunk of stream) {
    const usage = chunk.usageMetadata
    if (usage) {
      inputTokens = usage.promptTokenCount ?? inputTokens
      outputTokens =
        (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0)
    }

    if (!started) {
      started = true
      yield {
        type: 'message_start',
        message: {
          id: messageId,
          type: 'message',
          role: 'assistant',
          content: [],
          model,
          stop_reason: null,
          stop_sequence: null,
          usage: {
            input_tokens: inputTokens,
            output_tokens: 0,
            cache_creation_input_tokens: 0,
            cache_read_input_tokens: 0,
          },
        },
      } as unknown as BetaRawMessageStreamEvent
    }
    const candidate = chunk.candidates?.[0]
    const parts = candidate?.content?.parts ?? []

    for (const part of parts) {
      if (part.functionCall) {
        if (openTextLikeBlock) {
          yield {
            type: 'content_block_stop',
            index: openTextLikeBlock.index,
          } as BetaRawMessageStreamEvent
          openTextLikeBlock = null
        }

        sawToolUse = true
        const toolIndex = nextContentIndex++
        const toolId = `toolu_${randomUUID().replace(/-/g, '').slice(0, 24)}`
        yield {
          type: 'content_block_start',
          index: toolIndex,
          content_block: {
            type: 'tool_use',
            id: toolId,
            name: part.functionCall.name || '',
            input: {},
          },
        } as BetaRawMessageStreamEvent

        if (part.thoughtSignature) {
          yield {
            type: 'content_block_delta',
            index: toolIndex,
            delta: {
              type: 'signature_delta',
              signature: part.thoughtSignature,
            },
          } as BetaRawMessageStreamEvent
        }

        if (part.functionCall.args && Object.keys(part.functionCall.args).length > 0) {
          yield {
            type: 'content_block_delta',
            index: toolIndex,
            delta: {
              type: 'input_json_delta',
              partial_json: JSON.stringify(part.functionCall.args),
            },
          } as BetaRawMessageStreamEvent
        }

        yield {
          type: 'content_block_stop',
          index: toolIndex,
        } as BetaRawMessageStreamEvent
        continue
      }

      const textLikeType = getTextLikeBlockType(part)
      if (textLikeType) {
        if (!openTextLikeBlock || openTextLikeBlock.type !== textLikeType) {
          if (openTextLikeBlock) {
            yield {
              type: 'content_block_stop',
              index: openTextLikeBlock.index,
            } as BetaRawMessageStreamEvent
          }

          openTextLikeBlock = {
            index: nextContentIndex++,
            type: textLikeType,
          }

          yield {
            type: 'content_block_start',
            index: openTextLikeBlock.index,
            content_block:
              textLikeType === 'thinking'
                ? {
                    type: 'thinking',
                    thinking: '',
                    signature: '',
                  }
                : {
                    type: 'text',
                    text: '',
                  },
          } as BetaRawMessageStreamEvent
        }

        if (part.text) {
          yield {
            type: 'content_block_delta',
            index: openTextLikeBlock.index,
            delta:
              textLikeType === 'thinking'
                ? {
                    type: 'thinking_delta',
                    thinking: part.text,
                  }
                : {
                    type: 'text_delta',
                    text: part.text,
                  },
          } as BetaRawMessageStreamEvent
        }

        if (part.thoughtSignature) {
          yield {
            type: 'content_block_delta',
            index: openTextLikeBlock.index,
            delta: {
              type: 'signature_delta',
              signature: part.thoughtSignature,
            },
          } as BetaRawMessageStreamEvent
        }

        continue
      }

      if (part.thoughtSignature && openTextLikeBlock) {
        yield {
          type: 'content_block_delta',
          index: openTextLikeBlock.index,
          delta: {
            type: 'signature_delta',
            signature: part.thoughtSignature,
          },
        } as BetaRawMessageStreamEvent
      }
    }

    if (candidate?.finishReason) {
      finishReason = candidate.finishReason
    }
  }

  if (!started) {
    return
  }

  if (openTextLikeBlock) {
    yield {
      type: 'content_block_stop',
      index: openTextLikeBlock.index,
    } as BetaRawMessageStreamEvent
  }

  if (!stopped) {
    yield {
      type: 'message_delta',
      delta: {
        stop_reason: mapGeminiFinishReason(finishReason, sawToolUse),
        stop_sequence: null,
      },
      usage: {
        output_tokens: outputTokens,
      },
    } as BetaRawMessageStreamEvent

    yield {
      type: 'message_stop',
    } as BetaRawMessageStreamEvent
    stopped = true
  }
}

function getTextLikeBlockType(
  part: GeminiPart,
): 'text' | 'thinking' | null {
  if (typeof part.text !== 'string') {
    return null
  }
  return part.thought ? 'thinking' : 'text'
}

function mapGeminiFinishReason(
  reason: string | undefined,
  sawToolUse: boolean,
): string {
  switch (reason) {
    case 'MAX_TOKENS':
      return 'max_tokens'
    case 'STOP':
    case 'FINISH_REASON_UNSPECIFIED':
    case 'SAFETY':
    case 'RECITATION':
    case 'BLOCKLIST':
    case 'PROHIBITED_CONTENT':
    case 'SPII':
    case 'MALFORMED_FUNCTION_CALL':
    default:
      return sawToolUse ? 'tool_use' : 'end_turn'
  }
}

function getGeminiThoughtSignatureFromProviderMetadata(
  providerMetadata: Record<string, unknown> | undefined,
): string | undefined {
  if (!providerMetadata) {
    return undefined
  }

  for (const key of ['google', 'google.generative-ai', 'vertex']) {
    const providerEntry = providerMetadata[key]
    if (!providerEntry || typeof providerEntry !== 'object') {
      continue
    }

    const thoughtSignature = (providerEntry as Record<string, unknown>)
      .thoughtSignature
    if (typeof thoughtSignature === 'string' && thoughtSignature.length > 0) {
      return thoughtSignature
    }
  }

  return undefined
}

function mapGeminiAISDKFinishReason(reason: string): string {
  switch (reason) {
    case 'tool-calls':
      return 'tool_use'
    case 'length':
      return 'max_tokens'
    case 'stop':
    default:
      return 'end_turn'
  }
}

export async function* adaptGeminiTextStreamToAnthropic(
  stream: AsyncIterable<TextStreamPart<any>>,
  model: string,
): AsyncGenerator<BetaRawMessageStreamEvent, void> {
  const messageId = `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`
  const openBlockIndices = new Set<number>()
  const signatureEmittedIndices = new Set<number>()
  const reasoningIndices = new Map<string, number>()
  const textIndices = new Map<string, number>()
  const toolInputBlocks = new Map<string, { contentIndex: number; name: string }>()

  let currentContentIndex = -1
  let pendingStopReason: string | null = null
  let started = false
  let usage = geminiUsageToAnthropicUsage(undefined)

  const emitSignatureDeltaIfPresent = function* (
    index: number,
    providerMetadata: Record<string, unknown> | undefined,
  ): Generator<BetaRawMessageStreamEvent, void> {
    if (signatureEmittedIndices.has(index)) {
      return
    }

    const thoughtSignature =
      getGeminiThoughtSignatureFromProviderMetadata(providerMetadata)
    if (!thoughtSignature) {
      return
    }

    signatureEmittedIndices.add(index)
    yield {
      type: 'content_block_delta',
      index,
      delta: {
        type: 'signature_delta',
        signature: thoughtSignature,
      },
    } as BetaRawMessageStreamEvent
  }

  const startMessage = (): BetaRawMessageStreamEvent =>
    ({
      type: 'message_start',
      message: {
        id: messageId,
        type: 'message',
        role: 'assistant',
        content: [],
        model,
        stop_reason: null,
        stop_sequence: null,
        usage,
      },
    }) as unknown as BetaRawMessageStreamEvent

  for await (const part of stream) {
    if (!started) {
      started = true
      yield startMessage()
    }

    switch (part.type) {
      case 'text-start': {
        currentContentIndex++
        textIndices.set(part.id, currentContentIndex)
        openBlockIndices.add(currentContentIndex)
        yield {
          type: 'content_block_start',
          index: currentContentIndex,
          content_block: {
            type: 'text',
            text: '',
          },
        } as BetaRawMessageStreamEvent

        for (const event of emitSignatureDeltaIfPresent(
          currentContentIndex,
          part.providerMetadata as Record<string, unknown> | undefined,
        )) {
          yield event
        }
        break
      }
      case 'text-delta': {
        const index = textIndices.get(part.id)
        if (index == null) break

        for (const event of emitSignatureDeltaIfPresent(
          index,
          part.providerMetadata as Record<string, unknown> | undefined,
        )) {
          yield event
        }

        yield {
          type: 'content_block_delta',
          index,
          delta: {
            type: 'text_delta',
            text: part.text,
          },
        } as BetaRawMessageStreamEvent
        break
      }
      case 'text-end': {
        const index = textIndices.get(part.id)
        if (index == null || !openBlockIndices.has(index)) break
        openBlockIndices.delete(index)
        yield {
          type: 'content_block_stop',
          index,
        } as BetaRawMessageStreamEvent
        break
      }
      case 'reasoning-start': {
        currentContentIndex++
        reasoningIndices.set(part.id, currentContentIndex)
        openBlockIndices.add(currentContentIndex)
        yield {
          type: 'content_block_start',
          index: currentContentIndex,
          content_block: {
            type: 'thinking',
            thinking: '',
            signature: '',
          },
        } as BetaRawMessageStreamEvent

        for (const event of emitSignatureDeltaIfPresent(
          currentContentIndex,
          part.providerMetadata as Record<string, unknown> | undefined,
        )) {
          yield event
        }
        break
      }
      case 'reasoning-delta': {
        const index = reasoningIndices.get(part.id)
        if (index == null) break

        for (const event of emitSignatureDeltaIfPresent(
          index,
          part.providerMetadata as Record<string, unknown> | undefined,
        )) {
          yield event
        }

        yield {
          type: 'content_block_delta',
          index,
          delta: {
            type: 'thinking_delta',
            thinking: part.text,
          },
        } as BetaRawMessageStreamEvent
        break
      }
      case 'reasoning-end': {
        const index = reasoningIndices.get(part.id)
        if (index == null || !openBlockIndices.has(index)) break
        openBlockIndices.delete(index)
        yield {
          type: 'content_block_stop',
          index,
        } as BetaRawMessageStreamEvent
        break
      }
      case 'tool-input-start': {
        currentContentIndex++
        toolInputBlocks.set(part.id, {
          contentIndex: currentContentIndex,
          name: part.toolName,
        })
        openBlockIndices.add(currentContentIndex)
        yield {
          type: 'content_block_start',
          index: currentContentIndex,
          content_block: {
            type: 'tool_use',
            id: part.id,
            name: part.toolName,
            input: {},
          },
        } as BetaRawMessageStreamEvent

        for (const event of emitSignatureDeltaIfPresent(
          currentContentIndex,
          part.providerMetadata as Record<string, unknown> | undefined,
        )) {
          yield event
        }
        break
      }
      case 'tool-input-delta': {
        const block = toolInputBlocks.get(part.id)
        if (!block) break

        for (const event of emitSignatureDeltaIfPresent(
          block.contentIndex,
          part.providerMetadata as Record<string, unknown> | undefined,
        )) {
          yield event
        }

        yield {
          type: 'content_block_delta',
          index: block.contentIndex,
          delta: {
            type: 'input_json_delta',
            partial_json: part.delta,
          },
        } as BetaRawMessageStreamEvent
        break
      }
      case 'tool-input-end': {
        const block = toolInputBlocks.get(part.id)
        if (!block || !openBlockIndices.has(block.contentIndex)) break
        openBlockIndices.delete(block.contentIndex)
        yield {
          type: 'content_block_stop',
          index: block.contentIndex,
        } as BetaRawMessageStreamEvent
        break
      }
      case 'tool-call': {
        const existingBlock = toolInputBlocks.get(part.toolCallId)
        const block = existingBlock ?? {
          contentIndex: ++currentContentIndex,
          name: part.toolName,
        }

        if (!existingBlock) {
          toolInputBlocks.set(part.toolCallId, block)
          openBlockIndices.add(block.contentIndex)
          yield {
            type: 'content_block_start',
            index: block.contentIndex,
            content_block: {
              type: 'tool_use',
              id: part.toolCallId,
              name: part.toolName,
              input: {},
            },
          } as BetaRawMessageStreamEvent

          for (const event of emitSignatureDeltaIfPresent(
            block.contentIndex,
            part.providerMetadata as Record<string, unknown> | undefined,
          )) {
            yield event
          }

          yield {
            type: 'content_block_delta',
            index: block.contentIndex,
            delta: {
              type: 'input_json_delta',
              partial_json: JSON.stringify(part.input),
            },
          } as BetaRawMessageStreamEvent
        } else {
          for (const event of emitSignatureDeltaIfPresent(
            block.contentIndex,
            part.providerMetadata as Record<string, unknown> | undefined,
          )) {
            yield event
          }
        }

        if (openBlockIndices.has(block.contentIndex)) {
          openBlockIndices.delete(block.contentIndex)
          yield {
            type: 'content_block_stop',
            index: block.contentIndex,
          } as BetaRawMessageStreamEvent
        }
        break
      }
      case 'finish-step': {
        usage = geminiUsageToAnthropicUsage(part.usage)
        pendingStopReason = mapGeminiAISDKFinishReason(part.finishReason)
        break
      }
      case 'finish': {
        usage = geminiUsageToAnthropicUsage(part.totalUsage)
        pendingStopReason = mapGeminiAISDKFinishReason(part.finishReason)
        break
      }
      default:
        break
    }
  }

  for (const index of openBlockIndices) {
    yield {
      type: 'content_block_stop',
      index,
    } as BetaRawMessageStreamEvent
  }

  if (started && pendingStopReason !== null) {
    yield {
      type: 'message_delta',
      delta: {
        stop_reason: pendingStopReason,
        stop_sequence: null,
      },
      usage,
    } as BetaRawMessageStreamEvent

    yield {
      type: 'message_stop',
    } as BetaRawMessageStreamEvent
  }
}
