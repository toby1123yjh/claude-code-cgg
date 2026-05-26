import { describe, expect, test } from 'bun:test'
import {
  CLI_COMMAND_NAME,
  CLI_PROCESS_TITLE,
  CLI_PRODUCT_NAME,
  formatCliDescription,
  formatLaunchTip,
  formatRemoteUsageError,
  formatSshUsage,
  formatVersionLabel,
} from '../constants/cliBranding'

describe('cli branding for coexistence', () => {
  test('uses cgg as the external command and process title', () => {
    expect(CLI_COMMAND_NAME).toBe('cgg')
    expect(CLI_PROCESS_TITLE).toBe('cgg')
  })

  test('uses CGG CODE as the user-facing product name', () => {
    expect(CLI_PRODUCT_NAME).toBe('CGG CODE')
    expect(formatCliDescription()).toContain('CGG CODE')
  })

  test('formats launch and version copy with cgg branding', () => {
    expect(formatLaunchTip()).toBe(
      'Tip: You can launch CGG CODE with just `cgg`',
    )
    expect(formatVersionLabel('1.2.3')).toBe('1.2.3 (CGG CODE)')
  })

  test('formats command usage text with cgg', () => {
    expect(formatRemoteUsageError()).toContain('Usage: cgg --remote')
    expect(formatSshUsage()).toContain('Usage: cgg ssh <user@host | ssh-config-alias> [dir]')
  })
})
