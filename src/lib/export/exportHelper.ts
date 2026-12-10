import { convertToChordPro } from "$lib/chords/chordproConverter"
import { METADATA_CONFIGS } from "$lib/chords/metadata"
import type { List } from "$lib/models/List"
import type { Song } from "$lib/models/Song"
import { setSharePayload } from "$lib/share/share.svelte"
import { buildListSharePayload, buildSongSharePayload, parseSharePayload, type ListShareOptions, type SharePayload, type SongShareOptions } from "$lib/share/shareCodec"
import { t } from "$lib/state/i18n.svelte"
import { setActivePage } from "$lib/state/menu.svelte"
import { showToast } from "$lib/state/toast.svelte"
import { sanitizeFilename } from "$lib/utils/common"

/**
 * Exports a single song as an uncompressed, full JSON file.
 */
export async function exportSongAsJson(song: Song, options: SongShareOptions = {}) {
    try {
        const payload = await buildSongSharePayload(song, {
            ...options,
            includeMedia: true,
            allowMediaWithText: true
        })
        const jsonStr = JSON.stringify(payload, null, 2)
        const blob = new Blob([jsonStr], { type: "application/json" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = sanitizeFilename(`chordo_${song.name}`, "json")
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)

        showToast(t("export", "success"), "success")
    } catch (err) {
        console.error("Failed to export song as JSON:", err)
        showToast(t("export", "failed"), "error")
    }
}

/**
 * Formats a song as a standard ChordPro string including metadata directives.
 */
export function formatSongAsChordPro(song: Song): string {
    const headerLines: string[] = []

    if (song.name?.trim()) {
        headerLines.push(`{title: ${song.name.trim()}}`)
    }

    for (const config of METADATA_CONFIGS) {
        const value = song.metadata?.[config.key]?.trim()
        if (!value) continue
        const directive = config.key === "timeSignature" ? "time" : config.key
        headerLines.push(`{${directive}: ${value}}`)
    }

    const body = convertToChordPro(song.content || "").trim()

    if (headerLines.length > 0 && body) {
        return `${headerLines.join("\n")}\n\n${body}\n`
    }
    if (headerLines.length > 0) {
        return `${headerLines.join("\n")}\n`
    }
    return body ? `${body}\n` : ""
}

/**
 * Exports a single song as a ChordPro text file (.txt).
 */
export function exportSongAsChordPro(song: Song) {
    try {
        const chordProStr = formatSongAsChordPro(song)
        const blob = new Blob([chordProStr], { type: "text/plain;charset=utf-8" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = sanitizeFilename(song.name || "song", "txt")
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)

        showToast(t("export", "success"), "success")
    } catch (err) {
        console.error("Failed to export song as ChordPro:", err)
        showToast(t("export", "failed"), "error")
    }
}

/**
 * Exports a setlist as an uncompressed, full JSON file containing the setlist and all song data.
 */
export async function exportSetlistAsJson(list: List, allSongs: Song[], options: ListShareOptions = {}) {
    try {
        const payload = await buildListSharePayload(list, allSongs, {
            ...options,
            includeMedia: true,
            allowMediaWithText: true
        })
        const jsonStr = JSON.stringify(payload, null, 2)
        const blob = new Blob([jsonStr], { type: "application/json" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = sanitizeFilename(`chordo_${list.name}`, "json")
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)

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
