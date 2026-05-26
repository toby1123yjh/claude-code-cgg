import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import { randomUUID } from 'crypto'
import type { AgentId } from '../../../types/ids.js'
import type {
  AssistantMessage,
  Message,
  StreamEvent,
  SystemAPIErrorMessage,
} from '../../../types/message.js'
import type { Tools } from '../../../Tool.js'
import {
  getEmptyToolPermissionContext,
  toolMatchesName,
} from '../../../Tool.js'
import {
  createAssistantAPIErrorMessage,
  normalizeContentFromAPI,
  normalizeMessagesForAPI,
} from '../../../utils/messages.js'
import type { SystemPrompt } from '../../../utils/systemPromptType.js'
import { logForDebugging } from '../../../utils/debug.js'
import { addToTotalSessionCost } from '../../../cost-tracker.js'
import { calculateUSDCost } from '../../../utils/modelCost.js'
import { getModelMaxOutputTokens } from '../../../utils/context.js'
import { toolToAPISchema } from '../../../utils/api.js'
import type { SDKAssistantMessageError } from '../../../entrypoints/agentSdkTypes.js'
import {
  extractDiscoveredToolNames,
  isToolSearchEnabled,
} from '../../../utils/toolSearch.js'
import {
  isDeferredTool,
  TOOL_SEARCH_TOOL_NAME,
} from '@claude-code-best/builtin-tools/tools/ToolSearchTool/prompt.js'
import type { Options } from '../../api/claude.js'
import { buildOpenAIResponsesMessages } from './messageTranslator.js'
import { resolveOpenAIModel } from './modelMapping.js'
import { buildOpenAIPromptStrategy } from './promptStrategy.js'
import { buildOpenAIRequestPolicy } from './requestPolicy.js'
import { normalizeOpenAIResponsesStream } from './streamNormalizer.js'
import { streamOpenAIResponse } from './transport.js'
import { buildOpenAIToolChoice, buildOpenAIToolSet } from './toolTranslator.js'
import type {
  ProviderAdapter,
  ThirdPartyProviderAdapterQueryArgs,
} from '../types.js'

export function assembleOpenAIFinalAssistantOutputs(params: {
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

export async function* queryModelOpenAI(
  messages: Message[],
  systemPrompt: SystemPrompt,
  tools: Tools,
  signal: AbortSignal,
  options: Options,
): AsyncGenerator<
  StreamEvent | AssistantMessage | SystemAPIErrorMessage,
  void
> {
  try {
    const openaiModel = resolveOpenAIModel(options.model)
    const messagesForAPI = normalizeMessagesForAPI(messages, tools)
    const openaiSystemPrompt = buildOpenAIPromptStrategy({
      model: openaiModel,
      systemPrompt,
    })

    const useToolSearch = await isToolSearchEnabled(
      options.model,
      tools,
      options.getToolPermissionContext ||
        (async () => getEmptyToolPermissionContext()),
      options.agents || [],
      options.querySource,
    )

    const deferredToolNames = new Set<string>()
    if (useToolSearch) {
      for (const tool of tools) {
        if (isDeferredTool(tool)) {
          deferredToolNames.add(tool.name)
        }
      }
    }

    let filteredTools = tools
    if (useToolSearch && deferredToolNames.size > 0) {
      const discoveredToolNames = extractDiscoveredToolNames(messages)

      filteredTools = tools.filter(tool => {
        if (!deferredToolNames.has(tool.name)) return true
        if (toolMatchesName(tool, TOOL_SEARCH_TOOL_NAME)) return true
        return discoveredToolNames.has(tool.name)
      })
    }

    const toolSchemas = await Promise.all(
      filteredTools.map(tool =>
        toolToAPISchema(tool, {
          agents: options.agents,
          allowedAgentTypes: options.allowedAgentTypes,
          deferLoading: useToolSearch && deferredToolNames.has(tool.name),
          getToolPermissionContext: options.getToolPermissionContext,
          model: options.model,
          tools,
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

    const openaiMessages = buildOpenAIResponsesMessages(
      messagesForAPI,
      openaiSystemPrompt,
    )
    const openaiTools = buildOpenAIToolSet(standardTools)
    const openaiToolChoice = buildOpenAIToolChoice(options.toolChoice)
    const openaiRequestOptions = buildOpenAIRequestPolicy(openaiModel)

    if (useToolSearch) {
      const includedDeferredTools = filteredTools.filter(tool =>
        deferredToolNames.has(tool.name),
      ).length
      logForDebugging(
        `[OpenAI] Tool search enabled: ${includedDeferredTools}/${deferredToolNames.size} deferred tools included, total tools=${Object.keys(openaiTools).length}`,
      )
    } else {
      logForDebugging(
        `[OpenAI] Tool search disabled, total tools=${Object.keys(openaiTools).length}`,
      )
    }

    const { upperLimit } = getModelMaxOutputTokens(openaiModel)
    const maxTokens = options.maxOutputTokensOverride ?? upperLimit

    logForDebugging(
      `[OpenAI] Calling Responses API model=${openaiModel}, messages=${openaiMessages.length}, tools=${Object.keys(openaiTools).length}`,
    )

    const responseStream = streamOpenAIResponse({
      fetchOverride: options.fetchOverride as typeof fetch | undefined,
      maxOutputTokens: maxTokens,
      messages: openaiMessages,
      model: openaiModel,
      requestOptions: openaiRequestOptions,
      signal,
      temperatureOverride: options.temperatureOverride,
      toolChoice: openaiToolChoice,
      tools: openaiTools,
    })

    const adaptedStream = normalizeOpenAIResponsesStream(
      responseStream.fullStream,
      openaiModel,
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
            block.signature = delta.signature
          }
          break
        }
        case 'content_block_stop':
          break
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
            for (const output of assembleOpenAIFinalAssistantOutputs({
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

          if (usage.input_tokens + usage.output_tokens > 0) {
            const costUSD = calculateUSDCost(openaiModel, usage as any)
            addToTotalSessionCost(costUSD, usage as any, options.model)
          }
          break
        }
      }

      yield {
        type: 'stream_event',
        event,
        ...(event.type === 'message_start' ? { ttftMs } : undefined),
      } as StreamEvent
    }

    if (partialMessage) {
      for (const output of assembleOpenAIFinalAssistantOutputs({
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
    logForDebugging(`[OpenAI] Error: ${errorMessage}`, { level: 'error' })
    yield createAssistantAPIErrorMessage({
      apiError: 'api_error',
      content: `API Error: ${errorMessage}`,
      error: (error instanceof Error
        ? error
        : new Error(String(error))) as unknown as SDKAssistantMessageError,
    })
  }
}

export const openaiProviderAdapter: ProviderAdapter = {
  provider: 'openai',
  query(args: ThirdPartyProviderAdapterQueryArgs) {
    return queryModelOpenAI(
      args.messages,
      args.systemPrompt,
      args.tools,
      args.signal,
      args.options,
    )
  },
}
