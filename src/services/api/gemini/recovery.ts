import type { GeminiRuntimeContext } from './runtimeContext.js'

export function isTransientGeminiError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false
  }

  const message = error.message.toLowerCase()
  return (
    message.includes('socket hang up') ||
    message.includes('econnreset') ||
    message.includes('etimedout') ||
    message.includes('timed out') ||
    message.includes('fetch failed')
  )
}

export async function withGeminiRecovery<T>(
  operation: (attempt: number) => Promise<T>,
  options: { maxRetries: number },
): Promise<T> {
  let lastError: unknown

  for (let attempt = 1; attempt <= options.maxRetries + 1; attempt++) {
    try {
      return await operation(attempt)
    } catch (error) {
      lastError = error

      if (attempt > options.maxRetries || !isTransientGeminiError(error)) {
        throw error
      }
    }
  }

  throw lastError
}

export function shouldCaptureGeminiRequest(
  runtimeContext: Pick<GeminiRuntimeContext, 'shouldCaptureRequest'>,
): boolean {
  return runtimeContext.shouldCaptureRequest
}
