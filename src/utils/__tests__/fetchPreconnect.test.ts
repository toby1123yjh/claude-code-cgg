import { describe, expect, test } from 'bun:test'
import { getBoundPreconnect } from '../fetchPreconnect.js'

describe('getBoundPreconnect', () => {
  test('returns undefined when neither fetch exposes preconnect', () => {
    const sourceFetch = (async () => new Response()) as typeof fetch
    const defaultFetch = (async () => new Response()) as typeof fetch

    expect(getBoundPreconnect(sourceFetch, defaultFetch)).toBeUndefined()
  })

  test('prefers source fetch preconnect when available', async () => {
    const calls: unknown[] = []
    const sourceFetch = (async () => new Response()) as typeof fetch & {
      preconnect?: (url: string) => Promise<void>
    }
    sourceFetch.preconnect = async function (url: string) {
      calls.push(this, url)
    }
    const defaultFetch = (async () => new Response()) as typeof fetch

    const preconnect = getBoundPreconnect(sourceFetch, defaultFetch)
    expect(preconnect).toBeDefined()
    await preconnect?.('https://example.com')

    expect(calls).toHaveLength(2)
    expect(calls[0]).toBe(sourceFetch)
    expect(calls[1]).toBe('https://example.com')
  })

  test('falls back to default fetch preconnect when source fetch lacks it', async () => {
    const calls: unknown[] = []
    const sourceFetch = (async () => new Response()) as typeof fetch
    const defaultFetch = (async () => new Response()) as typeof fetch & {
      preconnect?: (url: string) => Promise<void>
    }
    defaultFetch.preconnect = async function (url: string) {
      calls.push(this, url)
    }

    const preconnect = getBoundPreconnect(sourceFetch, defaultFetch)
    expect(preconnect).toBeDefined()
    await preconnect?.('https://example.com/fallback')

    expect(calls).toHaveLength(2)
    expect(calls[0]).toBe(defaultFetch)
    expect(calls[1]).toBe('https://example.com/fallback')
  })
})
