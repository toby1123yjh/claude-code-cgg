import type {
  ProviderAdapterStream,
  ThirdPartyProviderAdapterQueryArgs,
} from '../types.js'

export async function* queryGeminiBridge(
  args: ThirdPartyProviderAdapterQueryArgs,
): ProviderAdapterStream {
  const { queryModelGemini } = await import('../../api/gemini/index.js')
  yield* queryModelGemini(
    args.messages,
    args.systemPrompt,
    args.tools,
    args.signal,
    args.options,
    args.thinkingConfig,
  )
}
