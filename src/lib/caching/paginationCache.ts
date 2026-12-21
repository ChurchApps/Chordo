const MAX_CACHE_ENTRIES = 60
const cache = new Map<string, HTMLElement[]>()

export function getPaginationCacheKey(
    width: number,
    height: number,
    padding: number,
    fontScale: number | undefined,
    headerText: string,
    pageIndex: number | null,
    contentHtml: string
): string {
    return `${Math.round(width)}x${Math.round(height)}|${padding}|${fontScale ?? ""}|${headerText}|${pageIndex ?? ""}|${contentHtml}`
}

export function restoreCachedPages(key: string, target: HTMLElement): boolean {
    const entry = cache.get(key)
    if (!entry) return false
    // Refresh LRU order
    cache.delete(key)
    cache.set(key, entry)

    target.innerHTML = ""
    const fragment = document.createDocumentFragment()
    for (const page of entry) {
        fragment.appendChild(page.cloneNode(true))
    }
    target.appendChild(fragment)
    return true
}

export function setCachedPages(key: string, target: HTMLElement): void {
    const pages = Array.from(target.children).map((el) => el.cloneNode(true) as HTMLElement)
    if (cache.has(key)) {
        cache.delete(key)
    } else if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value
        if (oldestKey !== undefined) cache.delete(oldestKey)
    }
    cache.set(key, pages)
}
