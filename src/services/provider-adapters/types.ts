import type { Tools } from '../../Tool.js'
import type {
  AssistantMessage,
  Message,
  StreamEvent,
  SystemAPIErrorMessage,
} from '../../types/message.js'
import type { SystemPrompt } from '../../utils/systemPromptType.js'
import type { ThinkingConfig } from '../../utils/thinking.js'
import type { APIProvider } from '../../utils/model/providers.js'
import type { Options } from '../api/claude.js'

export type ThirdPartyProvider = Extract<
  APIProvider,
  'openai' | 'gemini' | 'grok'
>

export type ProviderAdapterStreamEvent =
  | StreamEvent
  | AssistantMessage
  | SystemAPIErrorMessage

export type ProviderAdapterStream = AsyncGenerator<
  ProviderAdapterStreamEvent,
  void,
  unknown
>

export type ProviderAdapterQueryArgs = {
  provider: APIProvider
  messages: Message[]
  systemPrompt: SystemPrompt
  thinkingConfig: ThinkingConfig
  tools: Tools
  signal: AbortSignal
  options: Options
}

export type ThirdPartyProviderAdapterQueryArgs = Omit<
  ProviderAdapterQueryArgs,
  'provider'
> & {
  provider: ThirdPartyProvider
}

export interface ProviderAdapter {
  readonly provider: ThirdPartyProvider
  query(args: ThirdPartyProviderAdapterQueryArgs): ProviderAdapterStream
}
