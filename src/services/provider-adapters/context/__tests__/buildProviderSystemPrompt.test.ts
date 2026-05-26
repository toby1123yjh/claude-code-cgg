import { describe, expect, test } from 'bun:test'
import { buildProviderSystemPrompt } from '../buildProviderSystemPrompt.js'

describe('buildProviderSystemPrompt', () => {
  test('replaces environment block and appends structured provider guidance blocks in order', () => {
    const prompt = buildProviderSystemPrompt({
      systemPrompt: [
        '# Environment\nlegacy environment',
        '# System\nKeep this system guidance',
        "Anthropic's official CLI for Claude",
      ],
      environmentContext: '# Environment\nprovider environment',
      agentPrompt: [
        '# Provider runtime guidance\nYou are running through the OpenAI provider path.',
        '## Task grading\n- Simple tasks may proceed directly.',
        '## Internal continuity\n- Keep compact internal summaries.',
      ] as any,
      shouldStripLine: line => /Anthropic's official CLI for Claude/.test(line),
    })

    expect(prompt).toEqual([
      '# Environment\nprovider environment',
      '# System\nKeep this system guidance',
      '# Provider runtime guidance\nYou are running through the OpenAI provider path.',
      '## Task grading\n- Simple tasks may proceed directly.',
      '## Internal continuity\n- Keep compact internal summaries.',
    ])
  })
})
