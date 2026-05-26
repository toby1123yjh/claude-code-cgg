import type { BetaRawMessageStreamEvent } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { TextStreamPart } from 'ai'
import type { ChatCompletionChunk } from 'openai/resources/chat/completions/completions.mjs'
import { randomUUID } from 'crypto'
import { openAIUsageToAnthropicUsage } from './usage.js'

export async function* normalizeOpenAIChatStream(
  stream: AsyncIterable<ChatCompletionChunk>,
  model: string,
): AsyncGenerator<BetaRawMessageStreamEvent, void> {
  const messageId = `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`

  let started = false
  let currentContentIndex = -1

  const toolBlocks = new Map<
    number,
    { contentIndex: number; id: string; name: string; arguments: string }
  >()
  let thinkingBlockOpen = false
  let textBlockOpen = false
  let inputTokens = 0
  let outputTokens = 0
  let cachedReadTokens = 0
  const openBlockIndices = new Set<number>()
  let pendingFinishReason: string | null = null
  let pendingHasToolCalls = false

  for await (const chunk of stream) {
    const choice = chunk.choices?.[0]
    const delta = choice?.delta

    if (chunk.usage) {
      inputTokens = chunk.usage.prompt_tokens ?? inputTokens
      outputTokens = chunk.usage.completion_tokens ?? outputTokens
      const details = (chunk.usage as any).prompt_tokens_details
      if (details?.cached_tokens != null) {
        cachedReadTokens = details.cached_tokens
      }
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
            cache_read_input_tokens: cachedReadTokens,
          },
        },
      } as unknown as BetaRawMessageStreamEvent
    }

    if (!delta) continue

    const reasoningContent = (delta as any).reasoning_content
    if (reasoningContent != null && reasoningContent !== '') {
      if (!thinkingBlockOpen) {
        currentContentIndex++
        thinkingBlockOpen = true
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
      }

      yield {
        type: 'content_block_delta',
        index: currentContentIndex,
        delta: {
          type: 'thinking_delta',
          thinking: reasoningContent,
        },
      } as BetaRawMessageStreamEvent
    }

    if (delta.content != null && delta.content !== '') {
      if (!textBlockOpen) {
        if (thinkingBlockOpen) {
          yield {
            type: 'content_block_stop',
            index: currentContentIndex,
          } as BetaRawMessageStreamEvent
          openBlockIndices.delete(currentContentIndex)
          thinkingBlockOpen = false
        }

        currentContentIndex++
        textBlockOpen = true
        openBlockIndices.add(currentContentIndex)

        yield {
          type: 'content_block_start',
          index: currentContentIndex,
          content_block: {
            type: 'text',
            text: '',
          },
        } as BetaRawMessageStreamEvent
      }

      yield {
        type: 'content_block_delta',
        index: currentContentIndex,
        delta: {
          type: 'text_delta',
          text: delta.content,
        },
      } as BetaRawMessageStreamEvent
    }

    if (delta.tool_calls) {
      for (const toolCall of delta.tool_calls) {
        const toolCallIndex = toolCall.index

        if (!toolBlocks.has(toolCallIndex)) {
          if (thinkingBlockOpen) {
            yield {
              type: 'content_block_stop',
              index: currentContentIndex,
            } as BetaRawMessageStreamEvent
            openBlockIndices.delete(currentContentIndex)
            thinkingBlockOpen = false
          }

          if (textBlockOpen) {
            yield {
              type: 'content_block_stop',
              index: currentContentIndex,
            } as BetaRawMessageStreamEvent
            openBlockIndices.delete(currentContentIndex)
            textBlockOpen = false
          }

          currentContentIndex++
          const toolId =
            toolCall.id ||
            `toolu_${randomUUID().replace(/-/g, '').slice(0, 24)}`
          const toolName = toolCall.function?.name || ''

          toolBlocks.set(toolCallIndex, {
            contentIndex: currentContentIndex,
            id: toolId,
            name: toolName,
            arguments: '',
          })
          openBlockIndices.add(currentContentIndex)

          yield {
            type: 'content_block_start',
            index: currentContentIndex,
            content_block: {
              type: 'tool_use',
              id: toolId,
              name: toolName,
              input: {},
            },
          } as BetaRawMessageStreamEvent
        }

        const argFragment = toolCall.function?.arguments
        if (argFragment) {
          toolBlocks.get(toolCallIndex)!.arguments += argFragment
          yield {
            type: 'content_block_delta',
            index: toolBlocks.get(toolCallIndex)!.contentIndex,
            delta: {
              type: 'input_json_delta',
              partial_json: argFragment,
            },
          } as BetaRawMessageStreamEvent
        }
      }
    }

    if (choice?.finish_reason) {
      if (thinkingBlockOpen) {
        yield {
          type: 'content_block_stop',
          index: currentContentIndex,
        } as BetaRawMessageStreamEvent
        openBlockIndices.delete(currentContentIndex)
        thinkingBlockOpen = false
      }

      if (textBlockOpen) {
        yield {
          type: 'content_block_stop',
          index: currentContentIndex,
        } as BetaRawMessageStreamEvent
        openBlockIndices.delete(currentContentIndex)
        textBlockOpen = false
      }

      for (const [, block] of toolBlocks) {
        if (openBlockIndices.has(block.contentIndex)) {
          yield {
            type: 'content_block_stop',
            index: block.contentIndex,
          } as BetaRawMessageStreamEvent
          openBlockIndices.delete(block.contentIndex)
        }
      }

      pendingFinishReason = choice.finish_reason
      pendingHasToolCalls = toolBlocks.size > 0
    }
  }

  for (const idx of openBlockIndices) {
    yield {
      type: 'content_block_stop',
      index: idx,
    } as BetaRawMessageStreamEvent
  }

  if (pendingFinishReason !== null) {
    const stopReason =
      pendingFinishReason === 'length'
        ? 'max_tokens'
        : pendingHasToolCalls
          ? 'tool_use'
          : mapFinishReason(pendingFinishReason)

    yield {
      type: 'message_delta',
      delta: {
        stop_reason: stopReason,
        stop_sequence: null,
      },
      usage: {
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        cache_read_input_tokens: cachedReadTokens,
        cache_creation_input_tokens: 0,
      },
    } as BetaRawMessageStreamEvent

    yield {
      type: 'message_stop',
    } as BetaRawMessageStreamEvent
  }
}

export async function* normalizeOpenAIResponsesStream(
  stream: AsyncIterable<TextStreamPart<any>>,
  model: string,
): AsyncGenerator<BetaRawMessageStreamEvent, void> {
  const messageId = `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`
  const openBlockIndices = new Set<number>()
  const reasoningIndices = new Map<string, number>()
  const textIndices = new Map<string, number>()
  const toolInputBlocks = new Map<
    string,
    { contentIndex: number; name: string }
  >()

  let currentContentIndex = -1
  let pendingStopReason: string | null = null
  let started = false
  let usage = openAIUsageToAnthropicUsage(undefined)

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

  const closeOpenNonToolBlocks = async function* () {
    for (const [id, index] of textIndices) {
      if (!openBlockIndices.has(index)) continue
      openBlockIndices.delete(index)
      textIndices.delete(id)
      yield {
        type: 'content_block_stop',
        index,
      } as BetaRawMessageStreamEvent
    }

    for (const [id, index] of reasoningIndices) {
      if (!openBlockIndices.has(index)) continue
      openBlockIndices.delete(index)
      reasoningIndices.delete(id)
      yield {
        type: 'content_block_stop',
        index,
      } as BetaRawMessageStreamEvent
    }
  }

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
        break
      }
      case 'text-delta': {
        const index = textIndices.get(part.id)
        if (index == null) break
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
        break
      }
      case 'reasoning-delta': {
        const index = reasoningIndices.get(part.id)
        if (index == null) break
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
        yield* closeOpenNonToolBlocks()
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
        break
      }
      case 'tool-input-delta': {
        const block = toolInputBlocks.get(part.id)
        if (!block) break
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
      case 'tool-call': {
        let block = toolInputBlocks.get(part.toolCallId)

        if (!block) {
          yield* closeOpenNonToolBlocks()
          currentContentIndex++
          block = {
            contentIndex: currentContentIndex,
            name: part.toolName,
          }
          toolInputBlocks.set(part.toolCallId, block)
          openBlockIndices.add(currentContentIndex)

          yield {
            type: 'content_block_start',
            index: currentContentIndex,
            content_block: {
              type: 'tool_use',
              id: part.toolCallId,
              name: part.toolName,
              input: {},
            },
          } as BetaRawMessageStreamEvent

          yield {
            type: 'content_block_delta',
            index: currentContentIndex,
            delta: {
              type: 'input_json_delta',
              partial_json: JSON.stringify(part.input),
            },
          } as BetaRawMessageStreamEvent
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
        usage = openAIUsageToAnthropicUsage(part.usage)
        pendingStopReason = mapAISDKFinishReason(part.finishReason)
        break
      }
      case 'finish': {
        usage = openAIUsageToAnthropicUsage(part.totalUsage)
        pendingStopReason = mapAISDKFinishReason(part.finishReason)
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

function mapFinishReason(reason: string): string {
  switch (reason) {
    case 'stop':
      return 'end_turn'
    case 'tool_calls':
      return 'tool_use'
    case 'length':
      return 'max_tokens'
    case 'content_filter':
      return 'end_turn'
    default:
      return 'end_turn'
  }
}

function mapAISDKFinishReason(reason: string): string {
  switch (reason) {
    case 'tool-calls':
      return 'tool_use'
    case 'length':
      return 'max_tokens'
    case 'stop':
      return 'end_turn'
    default:
      return 'end_turn'
  }
}
