type FetchWithOptionalPreconnect = typeof fetch & {
  preconnect?: typeof fetch.preconnect
}

export function getBoundPreconnect(
  sourceFetch: FetchWithOptionalPreconnect,
  defaultFetch: FetchWithOptionalPreconnect,
): typeof fetch.preconnect | undefined {
  if (sourceFetch.preconnect) {
    return sourceFetch.preconnect.bind(sourceFetch)
  }

  if (defaultFetch.preconnect) {
    return defaultFetch.preconnect.bind(defaultFetch)
  }

  return undefined
}
