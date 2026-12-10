import { convertToChordPro } from "$lib/chords/chordproConverter"
import { METADATA_CONFIGS } from "$lib/chords/metadata"
import type { List } from "$lib/models/List"
import { normalizeDrawings, Songs, type Song } from "$lib/models/Song"
import { setSharePayload } from "$lib/share/share.svelte"
import { buildListSharePayload, buildSongSharePayload, parseSharePayload, type ListShareOptions, type SharePayload, type SongShareOptions } from "$lib/share/shareCodec"
import { t } from "$lib/state/i18n.svelte"
import { setActivePage } from "$lib/state/menu.svelte"
import { showToast } from "$lib/state/toast.svelte"
import storage from "$lib/storage/StorageManager.svelte"
import { sanitizeFilename } from "$lib/utils/common"

function downloadBlob(content: string, filename: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }))
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
}

/**
 * Exports one or more songs as uncompressed, full JSON files.
 */
export async function exportSongsAsJson(songs: Song[], options: SongShareOptions = {}) {
    if (!songs.length) return
    try {
        for (let idx = 0; idx < songs.length; idx++) {
            const song = songs[idx]
            const payload = await buildSongSharePayload(song, { ...options, includeMedia: true, allowMediaWithText: true })
            const download = () => downloadBlob(JSON.stringify(payload, null, 2), sanitizeFilename(`chordo_${song.name}`, "json"), "application/json")
            if (idx === 0) download()
            else setTimeout(download, idx * 120)
        }
        showToast(t("export", "success"), "success")
    } catch (err) {
        console.error("Failed to export song as JSON:", err)
        showToast(t("export", "failed"), "error")
    }
}

export async function exportSongAsJson(song: Song, options: SongShareOptions = {}) {
    return exportSongsAsJson([song], options)
}

/**
 * Formats a song as a standard ChordPro string including metadata directives.
 */
export function formatSongAsChordPro(song: Song): string {
    const headerLines: string[] = []
    if (song.name?.trim()) headerLines.push(`{title: ${song.name.trim()}}`)

    for (const { key } of METADATA_CONFIGS) {
        const value = song.metadata?.[key]?.trim()
        if (value) headerLines.push(`{${key === "timeSignature" ? "time" : key}: ${value}}`)
    }

    const parts = [headerLines.join("\n"), convertToChordPro(song.content || "").trim()].filter(Boolean)
    return parts.length ? `${parts.join("\n\n")}\n` : ""
}

/**
 * Exports one or more songs as ChordPro text files (.txt).
 */
export function exportSongsAsChordPro(songs: Song[]) {
    if (!songs.length) return
    try {
        songs.forEach((song, idx) => {
            const download = () => downloadBlob(formatSongAsChordPro(song), sanitizeFilename(song.name || "song", "txt"), "text/plain;charset=utf-8")
            if (idx === 0) download()
            else setTimeout(download, idx * 120)
        })
        showToast(t("export", "success"), "success")
    } catch (err) {
        console.error("Failed to export ChordPro:", err)
        showToast(t("export", "failed"), "error")
    }
}

export function exportSongAsChordPro(song: Song) {
    exportSongsAsChordPro([song])
}

/**
 * Exports a setlist as an uncompressed, full JSON file containing the setlist and all song data.
 */
export async function exportSetlistAsJson(list: List, allSongs: Song[], options: ListShareOptions = {}) {
    try {
        const payload = await buildListSharePayload(list, allSongs, { ...options, includeMedia: true, allowMediaWithText: true })
        downloadBlob(JSON.stringify(payload, null, 2), sanitizeFilename(`chordo_${list.name}`, "json"), "application/json")
        showToast(t("export", "success"), "success")
    } catch (err) {
        console.error("Failed to export setlist as JSON:", err)
        showToast(t("export", "failed"), "error")
    }
}

/**
 * Parses raw JSON string representing a song or setlist export.
 */
export function parseChordoJson(jsonStr: string): SharePayload | null {
    try {
        const parsed = JSON.parse(jsonStr)
        if (!parsed || typeof parsed !== "object") return null

        // Standard SharePayload format: { type: "list"|"song", ... }
        if (parsed.type && (parsed.song || parsed.list)) {
            return parseSharePayload(parsed)
        }

        // Direct list object format with songs / listItems
        if (parsed.songs && Array.isArray(parsed.songs)) {
            return parseSharePayload({ type: "list", list: parsed })
        }

        // Direct song object format with content or metadata
        if (parsed.name && (parsed.content !== undefined || parsed.metadata)) {
            return parseSharePayload({ type: "song", song: parsed })
        }

        return null
    } catch (e) {
        console.error("Failed to parse Chordo JSON:", e)
        return null
    }
}

export const parseSetlistJson = parseChordoJson

/**
 * Imports a song or setlist from a File object, parses it, and opens the preview & import page.
 */
export async function importChordoFile(file: File): Promise<boolean> {
    try {
        const text = await file.text()
        const payload = parseChordoJson(text)
        if (!payload) {
            showToast(t("settings", "import_invalid"), "error")
            return false
        }

        setSharePayload(payload)
        const title = payload.type === "list" ? payload.list.name : payload.song.name
        setActivePage("share_preview", null, title)
        return true
    } catch (err) {
        console.error("Error importing file:", err)
        showToast(t("settings", "import_error"), "error")
        return false
    }
}

export const importSetlistFile = importChordoFile

/**
 * Imports multiple Chordo JSON song files directly into storage.
 */
export async function importChordoFiles(files: File[], targetListId: string | null = null): Promise<number> {
    let importedCount = 0

    for (const file of files) {
        try {
            const payload = parseChordoJson(await file.text())
            if (payload?.type !== "song") continue

            const { images, metadata, drawings, ...rest } = payload.song
            const existing = storage.songs.find((s) => s.name.trim().toLowerCase() === rest.name.trim().toLowerCase())
            if (existing) showToast(t("new", "song_exists").replace("{name}", existing.name), "warning")

            const song = Songs.create(
                { ...rest, metadata: metadata ? { ...metadata } : {}, drawings: normalizeDrawings(drawings) },
                targetListId
            )

            if (images?.length) {
                for (const img of images) {
                    if (typeof img !== "string" || !img.trim()) continue
                    if (img.startsWith("data:")) await song.addImage(img)
                    else song.images.push(img)
                }
                storage.updateSong(song)
            }

            importedCount++
        } catch (err) {
            console.error("Error importing JSON file:", file.name, err)
        }
    }

    if (importedCount > 0) {
        const label = importedCount === 1 ? t("pages", "song") || "song" : t("search", "category_songs") || "songs"
        showToast(`${importedCount} ${label} ${t("common", "import").toLowerCase()}`, "success")
    } else {
        showToast(t("settings", "import_invalid"), "error")
    }

    return importedCount
}
