import type {
  ProviderAdapterStream,
  ThirdPartyProviderAdapterQueryArgs,
} from '../types.js'

export async function* queryGrokBridge(
  args: ThirdPartyProviderAdapterQueryArgs,
): ProviderAdapterStream {
  const { queryModelGrok } = await import('../../api/grok/index.js')
  yield* queryModelGrok(
    args.messages,
    args.systemPrompt,
    args.tools,
    args.signal,
    args.options,
  )
}
