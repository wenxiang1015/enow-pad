export function resolvePageQueryParam(options: Record<string, unknown> | undefined, key: string): number | undefined {
  const direct = Number(options?.[key])
  if (Number.isFinite(direct) && direct > 0)
    return direct

  const pages = getCurrentPages()
  const current = pages[pages.length - 1] as { options?: Record<string, string | number> } | undefined
  const fromPage = Number(current?.options?.[key])
  if (Number.isFinite(fromPage) && fromPage > 0)
    return fromPage

  // #ifdef H5
  if (typeof window !== 'undefined') {
    const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : ''
    const searchQuery = window.location.search.startsWith('?') ? window.location.search.slice(1) : ''
    const params = new URLSearchParams(hashQuery || searchQuery)
    const fromUrl = Number(params.get(key))
    if (Number.isFinite(fromUrl) && fromUrl > 0)
      return fromUrl
  }
  // #endif

  return undefined
}

export function resolvePageQueryId(options?: Record<string, unknown>): number | undefined {
  return resolvePageQueryParam(options, 'id')
}

export function readStorageContext<T>(key: string): T | null {
  try {
    const cached = uni.getStorageSync(key)
    if (!cached)
      return null
    uni.removeStorageSync(key)
    return cached as T
  }
  catch {
    return null
  }
}
