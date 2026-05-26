import {
  buildOpenAIRequestPolicy,
  type OpenAIRequestPolicy,
} from '../../provider-adapters/openai/requestPolicy.js'

export type OpenAIRequestOptions = OpenAIRequestPolicy

export function buildOpenAIRequestOptions(
  model: string,
  overrides: OpenAIRequestOptions = {},
): OpenAIRequestOptions {
  return buildOpenAIRequestPolicy(model, overrides)
}
