export interface SongDrawing {
    data: string
    // currently does not have a UI toggle, but drawings set to private will never be included in export
    private?: boolean
}

export type SongDrawings = Record<string, SongDrawing>

export function normalizeDrawings(raw: unknown): SongDrawings {
    if (!raw || typeof raw !== "object") return {}

    const map: SongDrawings = {}

    // migrate old data
    if (Array.isArray(raw)) {
        raw.forEach((data, pageIndex) => {
            if (typeof data === "string" && data.trim()) {
                map[`1:${pageIndex}`] = { data }
            }
        })
        return map
    }

    for (const [key, value] of Object.entries(raw)) {
        if (typeof value === "string" && value.trim()) {
            map[key] = { data: value }
        } else if (value && typeof value === "object") {
            const drawing = value as SongDrawing
            if (typeof drawing.data === "string" && drawing.data.trim()) {
                map[key] = { ...drawing }
            }
        }
    }

    return map
}

export function hasSongDrawings(drawings: SongDrawings | undefined, includePrivate = false): boolean {
    if (!drawings) return false
    return Object.values(drawings).some((d) => Boolean(d?.data?.trim()) && (includePrivate || !d.private))
}

export function getExportableDrawings(raw: unknown): SongDrawings {
    const normalized = normalizeDrawings(raw)

    const result: SongDrawings = {}
    for (const [key, drawing] of Object.entries(normalized)) {
        // never include private drawings in export
        if (!drawing.private) result[key] = drawing
    }

    return result
}

export function getDrawing(drawings: SongDrawings | undefined, key: string): string {
    return drawings?.[key]?.data ?? ""
}

export function setDrawing(drawings: SongDrawings, key: string, dataUrl: string): void {
    if (dataUrl) {
        drawings[key] = { ...drawings[key], data: dataUrl }
    } else {
        delete drawings[key]
    }
}

export function updateSinglePageDrawings(drawings: SongDrawings, count: number, mutate: (pages: Array<SongDrawing | undefined>) => void): void {
    const pages = Array.from({ length: count }, (_, i) => drawings[`1:${i}`])
    mutate(pages)

    for (let i = 0; i < count; i++) {
        if (pages[i]) drawings[`1:${i}`] = pages[i]!
        else delete drawings[`1:${i}`]
    }
}
