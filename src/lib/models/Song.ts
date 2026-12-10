import { type SongMetadata } from "../chords/metadata"
import { sortSongs, type SongSortOption } from "../state/songSort.svelte"
import { FileSystem } from "../storage/FileSystem"
import storage from "../storage/StorageManager.svelte"
import { getId, type NonFunctionProperties } from "../utils/common"
import { hasSongDrawings, normalizeDrawings, updateSinglePageDrawings, type SongDrawing, type SongDrawings } from "../utils/drawings"
import { cleanPlaybackUrl } from "../utils/playback"
export { hasSongDrawings, normalizeDrawings, type SongDrawing, type SongDrawings }
export type { SongMetadata, SongSortOption }

export class Songs {
    static get(songs: Song[], listId?: string | null, sortBy: SongSortOption = "artist_asc"): Song[] {
        if (!listId) return sortSongs(songs, sortBy) // get all songs

        const list = storage.getListById(listId)
        if (!list) return []

        return list.getSongs(songs)
    }

    static create(data: Partial<SongKeys> = {}, listId: string | null): Song {
        const song = new Song(data)

        storage.addSong(song)

        const list = storage.getListById(listId)
        if (list) list.addSong(song)

        return song
    }
}

export type SongKeys = NonFunctionProperties<Song>
export class Song {
    id: string
    name: string // title
    content: string
    url: string
    playbackUrl?: string
    spotify?: string
    createdAt: number
    lastTransposed?: string
    drawings: SongDrawings
    images: string[]
    accessDays?: number
    expiresAt?: number
    metadata: SongMetadata

    constructor(data: Partial<SongKeys> = {}) {
        this.id = data.id ?? getId("song")
        this.name = data.name ?? "Untitled"
        this.content = data.content ?? ""
        this.url = data.url ?? ""
        const rawPlayback = data.playbackUrl ?? data.spotify ?? data.metadata?.playback ?? data.metadata?.spotify ?? ""
        this.playbackUrl = cleanPlaybackUrl(rawPlayback)
        this.spotify = this.playbackUrl
        this.createdAt = data.createdAt ?? Date.now()
        this.lastTransposed = data.lastTransposed
        this.drawings = normalizeDrawings(data.drawings)
        this.images = data.images ?? []
        this.accessDays = data.accessDays ?? 0
        this.expiresAt = data.expiresAt
        this.metadata = data.metadata ?? {}
    }

    getTitle(): string {
        return this.name || "Untitled"
    }

    getMetadata(): SongMetadata
    getMetadata(key: string): string
    getMetadata(key?: string): string | SongMetadata {
        if (key === "playback" || key === "playbackUrl") return this.playbackUrl || this.metadata.playback || this.metadata.playbackUrl || this.spotify || ""
        if (key === "spotify") return this.playbackUrl || this.spotify || this.metadata.spotify || ""
        if (key) return this.metadata[key] || ""
        return this.metadata
    }

    setMetadata(key: string, value: string): void {
        if (key === "playback" || key === "playbackUrl" || key === "spotify" || key === "youtube") {
            const cleaned = cleanPlaybackUrl(value)
            this.playbackUrl = cleaned
            this.spotify = cleaned
            this.metadata[key] = cleaned
            this.metadata.playback = cleaned
            return
        }
        this.metadata[key] = value
    }

    // Images

    async addImage(dataUrl: string): Promise<string> {
        if (!this.images) this.images = []
        const filename = `${this.id}_${Date.now()}_${getId("img")}.png`
        await FileSystem.saveMedia(filename, dataUrl)
        this.images.push(filename)
        return filename
    }

    async rotateImage(index: number, degrees: number = 90): Promise<void> {
        if (!this.images || index < 0 || index >= this.images.length) return
        const filename = this.images[index]
        if (!filename) return

        const webUrl = await FileSystem.resolveImageUrl(filename)
        if (!webUrl) return

        const rotatedDataUrl = await new Promise<string>((resolve) => {
            const img = new Image()
            img.crossOrigin = "anonymous"
            img.onload = () => {
                const canvas = document.createElement("canvas")
                canvas.width = img.height
                canvas.height = img.width
                const ctx = canvas.getContext("2d")
                if (!ctx) return resolve(webUrl)

                ctx.translate(canvas.width / 2, canvas.height / 2)
                ctx.rotate((degrees * Math.PI) / 180)
                ctx.drawImage(img, -img.width / 2, -img.height / 2)

                resolve(canvas.toDataURL("image/png"))
            }
            img.onerror = () => resolve(webUrl)
            img.src = webUrl
        })

        await FileSystem.saveMedia(filename, rotatedDataUrl)
    }

    moveImage(fromIndex: number, toIndex: number): void {
        if (!this.images || fromIndex < 0 || fromIndex >= this.images.length) return
        if (toIndex < 0 || toIndex >= this.images.length) return

        const [movedImage] = this.images.splice(fromIndex, 1)
        this.images.splice(toIndex, 0, movedImage)

        updateSinglePageDrawings(this.drawings, this.images.length, (pages) => {
            const [moved] = pages.splice(fromIndex, 1)
            pages.splice(toIndex, 0, moved)
        })
    }

    async removeImage(index: number): Promise<void> {
        if (!this.images || index < 0 || index >= this.images.length) return
        const prevCount = this.images.length
        const [filename] = this.images.splice(index, 1)
        if (filename) await FileSystem.deleteMedia(filename)
        updateSinglePageDrawings(this.drawings, prevCount, (pages) => pages.splice(index, 1))
    }
}
