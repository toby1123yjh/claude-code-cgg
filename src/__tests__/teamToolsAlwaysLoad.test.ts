import { describe, expect, test } from 'bun:test'
import { SendMessageTool } from '../../packages/builtin-tools/src/tools/SendMessageTool/SendMessageTool'
import { TeamCreateTool } from '../../packages/builtin-tools/src/tools/TeamCreateTool/TeamCreateTool'
import { TeamDeleteTool } from '../../packages/builtin-tools/src/tools/TeamDeleteTool/TeamDeleteTool'
import { isDeferredTool } from '../../packages/builtin-tools/src/tools/ToolSearchTool/prompt'

describe('team tools availability', () => {
  test('team orchestration tools are loaded without ToolSearch', () => {
    expect(isDeferredTool(TeamCreateTool)).toBe(false)
    expect(isDeferredTool(TeamDeleteTool)).toBe(false)
    expect(isDeferredTool(SendMessageTool)).toBe(false)
  })
})
