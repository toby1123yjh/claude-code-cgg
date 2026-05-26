export interface GeminiRuntimeContext {
  isAgenticQuery: boolean
  isMainThread: boolean
  continuityNamespace: string
  shouldCaptureRequest: boolean
}

export function buildGeminiRuntimeContext(input: {
  querySource: string
  agentId?: string
}): GeminiRuntimeContext {
  const isMainThread = input.querySource.startsWith('repl_main_thread')
  const isAgenticQuery =
    isMainThread ||
    input.querySource.startsWith('agent:') ||
    input.querySource === 'sdk' ||
    input.querySource === 'hook_agent' ||
    input.querySource === 'verification_agent'

  return {
    isAgenticQuery,
    isMainThread,
    continuityNamespace: input.agentId ?? input.querySource,
    shouldCaptureRequest: isMainThread,
  }
}
