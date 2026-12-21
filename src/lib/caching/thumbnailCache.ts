const MAX_CACHE_ENTRIES = 150
const cache = new Map<string, string>()

export function getThumbnailCacheKey(
    songId: string,
    content: string,
    targetKey: string | undefined,
    hideChords: boolean,
    paperBg: string,
    fontScale: number,
    chordColor: string
): string {
    return `${songId}|${targetKey ?? ""}|${hideChords ? 1 : 0}|${paperBg}|${fontScale}|${chordColor}|${content}`
}

export function getCachedThumbnail(key: string): string | undefined {
    const entry = cache.get(key)
    if (entry === undefined) return undefined
    // Refresh LRU order
    cache.delete(key)
    cache.set(key, entry)
    return entry
}

export function setCachedThumbnail(key: string, html: string): void {
    if (!html) return
    if (cache.has(key)) {
        cache.delete(key)
    } else if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value
        if (oldestKey !== undefined) cache.delete(oldestKey)
    }
    cache.set(key, html)
}
