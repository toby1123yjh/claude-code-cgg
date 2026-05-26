import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import { randomUUID } from 'crypto'
import type {
  AssistantMessage,
  Message,
  StreamEvent,
  SystemAPIErrorMessage,
} from '../../../types/message.js'
import type { AgentId } from '../../../types/ids.js'
import type { Tools } from '../../../Tool.js'
import { toolToAPISchema } from '../../../utils/api.js'
import { getModelMaxOutputTokens } from '../../../utils/context.js'
import { logForDebugging } from '../../../utils/debug.js'
import {
  createAssistantAPIErrorMessage,
  normalizeContentFromAPI,
  normalizeMessagesForAPI,
} from '../../../utils/messages.js'
import type { SDKAssistantMessageError } from '../../../entrypoints/agentSdkTypes.js'
import type { SystemPrompt } from '../../../utils/systemPromptType.js'
import type { ThinkingConfig } from '../../../utils/thinking.js'
import type { Options } from '../claude.js'
import { anthropicMessagesToGeminiModelMessages } from './convertMessages.js'
import {
  anthropicToolChoiceToGeminiToolChoice,
  anthropicToolsToGeminiToolSet,
} from './convertTools.js'
import { resolveGeminiModel } from './modelMapping.js'
import { buildGeminiSystemPrompt } from './promptStrategy.js'
import { buildGeminiRequestOptions } from './requestOptions.js'
import {
  shouldCaptureGeminiRequest,
  withGeminiRecovery,
} from './recovery.js'
import { buildGeminiRuntimeContext } from './runtimeContext.js'
import { adaptGeminiTextStreamToAnthropic } from './streamAdapter.js'
import { GEMINI_THOUGHT_SIGNATURE_FIELD } from './types.js'
import { streamGeminiResponse } from './transport.js'

export function assembleGeminiFinalAssistantOutputs(params: {
  partialMessage: any
  contentBlocks: Record<number, any>
  tools: Tools
  agentId: string | undefined
  usage: {
    input_tokens: number
    output_tokens: number
    cache_creation_input_tokens: number
    cache_read_input_tokens: number
    reasoning_tokens?: number
  }
  stopReason: string | null
  maxTokens: number
}): (AssistantMessage | SystemAPIErrorMessage)[] {
  const {
    partialMessage,
    contentBlocks,
    tools,
    agentId,
    usage,
    stopReason,
    maxTokens,
  } = params
  const outputs: (AssistantMessage | SystemAPIErrorMessage)[] = []

  const allBlocks = Object.keys(contentBlocks)
    .sort((a, b) => Number(a) - Number(b))
    .map(key => contentBlocks[Number(key)])
    .filter(Boolean)

  if (allBlocks.length > 0) {
    outputs.push({
      message: {
        ...partialMessage,
        content: normalizeContentFromAPI(
          allBlocks,
          tools,
          agentId as AgentId | undefined,
        ),
        stop_reason: stopReason,
        stop_sequence: null,
        usage,
      },
      requestId: undefined,
      timestamp: new Date().toISOString(),
      type: 'assistant',
      uuid: randomUUID(),
    } as AssistantMessage)
  }

  if (stopReason === 'max_tokens') {
    outputs.push(
      createAssistantAPIErrorMessage({
        apiError: 'max_output_tokens',
        content:
          `Output truncated: response exceeded the ${maxTokens} token limit. ` +
          `Set CLAUDE_CODE_MAX_OUTPUT_TOKENS to override.`,
        error: 'max_output_tokens',
      }),
    )
  }

  return outputs
}

export async function* queryModelGemini(
  messages: Message[],
  systemPrompt: SystemPrompt,
  tools: Tools,
  signal: AbortSignal,
  options: Options,
  thinkingConfig: ThinkingConfig,
): AsyncGenerator<
  StreamEvent | AssistantMessage | SystemAPIErrorMessage,
  void
> {
  try {
    const geminiModel = resolveGeminiModel(options.model)
    const messagesForAPI = normalizeMessagesForAPI(messages, tools)
    const runtimeContext = buildGeminiRuntimeContext({
      querySource: options.querySource,
      agentId: options.agentId,
    })
    const geminiSystemPrompt = buildGeminiSystemPrompt({
      model: geminiModel,
      querySource: options.querySource,
      agentId: options.agentId,
      systemPrompt,
    })

    const toolSchemas = await Promise.all(
      tools.map(tool =>
        toolToAPISchema(tool, {
          getToolPermissionContext: options.getToolPermissionContext,
          tools,
          agents: options.agents,
          allowedAgentTypes: options.allowedAgentTypes,
          model: options.model,
        }),
      ),
    )

    const standardTools = toolSchemas.filter(
      (tool): tool is BetaToolUnion & { type: string } => {
        const anyTool = tool as unknown as Record<string, unknown>
        return (
          anyTool.type !== 'advisor_20260301' &&
          anyTool.type !== 'computer_20250124'
        )
      },
    )

    const geminiMessages = anthropicMessagesToGeminiModelMessages(
      messagesForAPI,
      geminiSystemPrompt,
    )
    const geminiTools = anthropicToolsToGeminiToolSet(standardTools)
    const geminiToolChoice = anthropicToolChoiceToGeminiToolChoice(
      options.toolChoice,
    )
    const geminiRequestOptions = buildGeminiRequestOptions({
      effortValue: options.effortValue,
      model: geminiModel,
      runtimeContext,
      temperatureOverride: options.temperatureOverride,
      thinkingConfig,
    })

    const { upperLimit } = getModelMaxOutputTokens(geminiModel)
    const maxTokens = options.maxOutputTokensOverride ?? upperLimit

    logForDebugging(
      `[Gemini] Calling AI SDK model=${geminiModel}, messages=${geminiMessages.length}, tools=${Object.keys(geminiTools).length}`,
    )

    if (shouldCaptureGeminiRequest(runtimeContext)) {
      logForDebugging('[Gemini] Main-thread request capture policy enabled')
    }

    const responseStream = await withGeminiRecovery(
      async () =>
        streamGeminiResponse({
          fetchOverride: options.fetchOverride as typeof fetch | undefined,
          maxOutputTokens: maxTokens,
          messages: geminiMessages,
          model: geminiModel,
          requestOptions: geminiRequestOptions,
          signal,
          temperatureOverride: options.temperatureOverride,
          toolChoice: geminiToolChoice,
          tools: geminiTools,
        }),
      { maxRetries: 1 },
    )

    const adaptedStream = adaptGeminiTextStreamToAnthropic(
      responseStream.fullStream,
      geminiModel,
    )

    const contentBlocks: Record<number, any> = {}
    let partialMessage: any
    let stopReason: string | null = null
    let usage: {
      input_tokens: number
      output_tokens: number
      cache_creation_input_tokens: number
      cache_read_input_tokens: number
      reasoning_tokens?: number
    } = {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    }
    let ttftMs = 0
    const start = Date.now()

    for await (const event of adaptedStream) {
      switch (event.type) {
        case 'message_start': {
          partialMessage = (event as any).message
          ttftMs = Date.now() - start
          if ((event as any).message?.usage) {
            usage = {
              ...usage,
              ...(event as any).message.usage,
            }
          }
          break
        }
        case 'content_block_start': {
          const index = (event as any).index
          const contentBlock = (event as any).content_block
          if (contentBlock.type === 'tool_use') {
            contentBlocks[index] = { ...contentBlock, input: '' }
          } else if (contentBlock.type === 'text') {
            contentBlocks[index] = { ...contentBlock, text: '' }
          } else if (contentBlock.type === 'thinking') {
            contentBlocks[index] = {
              ...contentBlock,
              signature: '',
              thinking: '',
            }
          } else {
            contentBlocks[index] = { ...contentBlock }
          }
          break
        }
        case 'content_block_delta': {
          const index = (event as any).index
          const delta = (event as any).delta
          const block = contentBlocks[index]
          if (!block) break

          if (delta.type === 'text_delta') {
            block.text = (block.text || '') + delta.text
          } else if (delta.type === 'input_json_delta') {
            block.input = (block.input || '') + delta.partial_json
          } else if (delta.type === 'thinking_delta') {
            block.thinking = (block.thinking || '') + delta.thinking
          } else if (delta.type === 'signature_delta') {
            if (block.type === 'thinking') {
              block.signature = delta.signature
            } else {
              block[GEMINI_THOUGHT_SIGNATURE_FIELD] = delta.signature
            }
          }
          break
        }
        case 'message_delta': {
          const deltaUsage = (event as any).usage
          if (deltaUsage) {
            usage = { ...usage, ...deltaUsage }
          }
          if ((event as any).delta?.stop_reason != null) {
            stopReason = (event as any).delta.stop_reason
          }
          break
        }
        case 'message_stop': {
          if (partialMessage) {
            for (const output of assembleGeminiFinalAssistantOutputs({
              agentId: options.agentId,
              contentBlocks,
              maxTokens,
              partialMessage,
              stopReason,
              tools,
              usage,
            })) {
              yield output
            }
            partialMessage = null
          }
          break
        }
        case 'content_block_stop':
          break
      }

      yield {
        type: 'stream_event',
        event,
        ...(event.type === 'message_start' ? { ttftMs } : undefined),
      } as StreamEvent
    }

    if (partialMessage) {
      for (const output of assembleGeminiFinalAssistantOutputs({
        agentId: options.agentId,
        contentBlocks,
        maxTokens,
        partialMessage,
        stopReason,
        tools,
        usage,
      })) {
        yield output
      }
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    logForDebugging(`[Gemini] Error: ${errorMessage}`, { level: 'error' })
    yield createAssistantAPIErrorMessage({
      apiError: 'api_error',
      content: `API Error: ${errorMessage}`,
      error: (error instanceof Error
        ? error
        : new Error(String(error))) as unknown as SDKAssistantMessageError,
    })
  }
}
