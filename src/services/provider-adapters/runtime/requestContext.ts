import type { QuerySource } from '../../../constants/querySource.js'
import type { AgentId } from '../../../types/ids.js'
import type { ThirdPartyProviderAdapterQueryArgs } from '../types.js'

export type ProviderAdapterRequestContext = Readonly<{
  provider: ThirdPartyProviderAdapterQueryArgs['provider']
  model: string
  querySource: QuerySource
  agentId?: AgentId
  messageCount: number
  toolCount: number
  systemPromptBlockCount: number
}>

export function buildProviderAdapterRequestContext(
  args: ThirdPartyProviderAdapterQueryArgs,
): ProviderAdapterRequestContext {
  return {
    provider: args.provider,
    model: args.options.model,
    querySource: args.options.querySource,
    agentId: args.options.agentId,
    messageCount: args.messages.length,
    toolCount: args.tools.length,
    systemPromptBlockCount: args.systemPrompt.length,
  }
}
