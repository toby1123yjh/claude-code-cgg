import type {
  ProviderAdapter,
  ThirdPartyProviderAdapterQueryArgs,
} from '../types.js'
import { queryGrokBridge } from './bridge.js'

export const grokProviderAdapter: ProviderAdapter = {
  provider: 'grok',
  query(args: ThirdPartyProviderAdapterQueryArgs) {
    return queryGrokBridge(args)
  },
}
