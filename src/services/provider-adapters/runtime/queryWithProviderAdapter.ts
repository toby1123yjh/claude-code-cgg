import { assertThirdPartyProvider, getProviderAdapter } from '../index.js'
import type {
  ProviderAdapterQueryArgs,
  ProviderAdapterStream,
  ThirdPartyProviderAdapterQueryArgs,
} from '../types.js'
import { buildProviderAdapterRequestContext } from './requestContext.js'
import { normalizeProviderStream } from './stream.js'
import { createProviderAdapterUsageAccumulator } from './usage.js'

export function queryWithProviderAdapter(
  args: ProviderAdapterQueryArgs,
): ProviderAdapterStream {
  assertThirdPartyProvider(args.provider)
  return executeProviderAdapterQuery(args)
}

async function* executeProviderAdapterQuery(
  args: ThirdPartyProviderAdapterQueryArgs,
): ProviderAdapterStream {
  const requestContext = buildProviderAdapterRequestContext(args)
  const usage = createProviderAdapterUsageAccumulator()

  void requestContext
  void usage

  const adapter = getProviderAdapter(args.provider)
  yield* normalizeProviderStream(adapter.query(args))
}
