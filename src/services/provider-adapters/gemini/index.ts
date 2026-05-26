import type {
  ProviderAdapter,
  ThirdPartyProviderAdapterQueryArgs,
} from '../types.js'
import { queryGeminiBridge } from './bridge.js'

export const geminiProviderAdapter: ProviderAdapter = {
  provider: 'gemini',
  query(args: ThirdPartyProviderAdapterQueryArgs) {
    return queryGeminiBridge(args)
  },
}
