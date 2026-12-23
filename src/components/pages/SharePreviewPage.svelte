<script lang="ts">
    import { Folder } from "$lib/models/Folder"
    import { List } from "$lib/models/List"
    import { normalizeDrawings, Song } from "$lib/models/Song"
    import { cacheSharePayload, copyCurrentShareLink } from "$lib/share/share"
    import { clearSharePayload, sharePreviewState } from "$lib/share/share.svelte"
    import { buildListSharePayload, buildSongSharePayload, isListContentEqual, isSongContentEqual } from "$lib/share/shareCodec"
    import { promptConfirm } from "$lib/state/confirm.svelte"
    import { t } from "$lib/state/i18n.svelte"
    import { menuState, savedFullscreenPosition, setActivePage } from "$lib/state/menu.svelte"
    import { playbackState, togglePlayback } from "$lib/state/playback.svelte"
    import { showToast } from "$lib/state/toast.svelte"
    import storage from "$lib/storage/StorageManager.svelte"
    import { getId } from "$lib/utils/common"
    import { isIosSafariNonStandalone } from "$lib/utils/iosPwa"
    import { parsePlaybackUrl } from "$lib/utils/playback"
    import ChordPro from "../song/ChordPro.svelte"

    let payload = $derived(sharePreviewState.payload)

    let previewSong = $derived.by(() => {
        if (!payload || payload.type !== "song") return null
        return new Song(payload.song)
    })

    type PreviewListItem = { type: "section"; name: string } | { type: "song"; song: Song; transposed?: string; songIndex: number }

    let previewListItems = $derived.by<PreviewListItem[]>(() => {
        if (!payload || payload.type !== "list") return []
        const { list } = payload
        const songMap = new Map(list.songs.map((s, idx) => [s.id || `song-${idx}`, s]))
        let songIndex = 0

        const items = list.listItems?.length ? list.listItems : list.songs.map((s) => ({ id: s.id, transposed: s.lastTransposed }))

        return items.map((item: any, idx: number) => {
            if (item.type === "section" || item.isSection) {
                return { type: "section" as const, name: item.name || "Section" }
            }
            const songData = (item.id && songMap.get(item.id)) || list.songs[idx] || {}
            return {
                type: "song" as const,
                song: new Song(songData),
                transposed: item.transposed || songData.lastTransposed,
                songIndex: ++songIndex
            }
        })
    })

    // Existing single song match
    let existingSong = $derived.by(() => {
        if (!payload || payload.type !== "song") return null
        const s = payload.song
        return (s.id && storage.songs.find((e) => e.id === s.id)) || storage.songs.find((e) => e.name.trim().toLowerCase() === s.name.trim().toLowerCase()) || null
    })

    let isSingleSongIdentical = $derived.by(() => {
        if (!payload || payload.type !== "song" || !existingSong) return false
        return isSongContentEqual(existingSong, payload.song)
    })

    // Existing list match
    let existingList = $derived.by(() => {
        if (!payload || payload.type !== "list") return null
        const l = payload.list
        return (l.id && storage.lists.find((e) => e.id === l.id)) || storage.lists.find((e) => e.name.trim().toLowerCase() === l.name.trim().toLowerCase()) || null
    })

    let isListIdentical = $derived.by(() => {
        if (!payload || payload.type !== "list" || !existingList) return false
        return isListContentEqual(existingList, payload.list, storage.songs)
    })

    let isPayloadExpired = $derived.by(() => {
        if (!payload || payload.type !== "song") return false
        return Boolean(payload.song.expiresAt && Date.now() > payload.song.expiresAt)
    })

    function handleSongPlayback(song: Song) {
        const url = song.playbackUrl || song.spotify || song.getMetadata("playback") || song.getMetadata("spotify")
        if (!url) return
        togglePlayback(song.id || null, url, song.name)
    }

    let isIosBrowser = $derived(isIosSafariNonStandalone())

    // --- Helpers for import operations ---

    async function saveSourceImages(song: Song, images?: string[]) {
        if (!images?.length) return
        song.images = []
        for (const img of images) {
            if (typeof img === "string" && img.startsWith("data:")) await song.addImage(img)
            else if (typeof img === "string" && img.trim()) song.images.push(img)
        }
    }

    async function applySongData(target: Song, source: any): Promise<Song> {
        target.name = source.name
        target.content = source.content
        if (source.metadata) target.metadata = { ...target.metadata, ...source.metadata }
        if (source.playbackUrl) target.playbackUrl = source.playbackUrl
        if (source.url) target.url = source.url
        if (source.lastTransposed) target.lastTransposed = source.lastTransposed
        const normalizedDrawings = normalizeDrawings(source.drawings)
        if (Object.keys(normalizedDrawings).length > 0) target.drawings = normalizedDrawings
        // Only adopt expiresAt if the target song was already an imported/expiring song
        if (target.expiresAt && source.expiresAt) target.expiresAt = source.expiresAt
        await saveSourceImages(target, source.images)
        storage.updateSong(target)
        return target
    }

    async function createNewSong(source: any, forceNewId = false): Promise<Song> {
        const id = !forceNewId && source.id && !storage.songs.some((s) => s.id === source.id) ? source.id : undefined
        const hasImages = Array.isArray(source.images) && source.images.length > 0
        const shouldImportExpiry = hasImages && Boolean(source.expiresAt)
        const newSong = new Song({
            id,
            name: source.name,
            content: source.content,
            metadata: source.metadata || {},
            playbackUrl: source.playbackUrl,
            url: source.url,
            lastTransposed: source.lastTransposed,
            drawings: normalizeDrawings(source.drawings),
            accessDays: shouldImportExpiry ? source.accessDays : (source.accessDays ?? 0),
            expiresAt: shouldImportExpiry ? source.expiresAt : undefined,
            createdAt: source.createdAt || Date.now()
        })
        await saveSourceImages(newSong, source.images)
        storage.addSong(newSong)
        return newSong
    }

    function askNameConflict(songName: string): Promise<boolean | null> {
        const msg = t("confirm", "song_name_conflict_msg").replace("{name}", songName)
        return promptConfirm({
            title: t("confirm", "name_conflict_title"),
            message: msg,
            confirmLabel: t("confirm", "overwrite"),
            secondaryLabel: t("confirm", "import_separately")
        })
    }

    async function importSong() {
        if (!payload || payload.type !== "song") return
        const shared = payload.song
        let songToOpen: Song

        if (existingSong) {
            if (isSingleSongIdentical) {
                songToOpen = existingSong
                showToast(`"${shared.name}" has already been imported`, "info")
            } else {
                const isSameId = existingSong.id === shared.id
                const choice = isSameId ? true : await askNameConflict(shared.name)
                if (choice === null) return

                if (choice) {
                    songToOpen = await applySongData(existingSong, shared)
                    showToast(`Updated "${shared.name}" in your library`, "success")
                } else {
                    songToOpen = await createNewSong(shared, true)
                    showToast(`Imported "${shared.name}" to your library`, "success")
                }
            }
        } else {
            songToOpen = await createNewSong(shared)
            showToast(`Imported "${shared.name}" to your library`, "success")
        }

        const rawShareId = sharePreviewState.rawPayload
        if (rawShareId) {
            const freshPayload = await buildSongSharePayload(songToOpen)
            await cacheSharePayload(freshPayload, rawShareId)
            if (payload) await cacheSharePayload(payload, rawShareId)
        }

        const prev = menuState.previousPages[menuState.previousPages.length - 1]
        const targetListId = (prev?.activePage === "list" || prev?.activePage === "all_songs") && prev?.contentId ? prev.contentId : null
        if (targetListId) {
            const targetList = storage.getListById(targetListId)
            targetList?.addSong(songToOpen)
            if (targetList) {
                savedFullscreenPosition.pageIndex = null
                savedFullscreenPosition.index = targetList.songs.length - 1
            }
        }

        storage.persist()
        setActivePage("song", songToOpen.id, songToOpen.name)
        clearSharePayload()
    }

    async function importList() {
        if (!payload || payload.type !== "list") return
        const sharedList = payload.list
        const wasIdentical = isListIdentical

        // 1. Batch prompt for exact ID matches that differ in content
        const idMatches = sharedList.songs.filter((s) => {
            if (!s.id) return false
            const existing = storage.songs.find((e) => e.id === s.id)
            if (!existing) return false
            return !isSongContentEqual(existing, s)
        })
        let overwriteIdMatches = false
        if (idMatches.length > 0) {
            let msg = (idMatches.length === 1 ? t("confirm", "overwrite_song_msg") : t("confirm", "overwrite_songs_msg")).replace("{count}", idMatches.length.toString())

            const DISPLAY_LIMIT = 8
            if (idMatches.length <= DISPLAY_LIMIT) {
                msg += `\n\n${idMatches.map((s) => `• ${s.name}`).join("\n")}`
            }

            const choice = await promptConfirm({
                title: t("confirm", "overwrite_songs_title"),
                message: msg,
                confirmLabel: t("confirm", "overwrite"),
                secondaryLabel: t("confirm", "keep_existing")
            })
            if (choice === null) return

            overwriteIdMatches = choice
        }

        // 2. Individual prompt per name collision that differs in content
        const nameDecisions = new Map<string, boolean>()
        const nameCollisions = sharedList.songs.filter((s) => {
            const hasIdMatch = s.id && storage.songs.some((e) => e.id === s.id)
            if (hasIdMatch) return false
            const existing = storage.songs.find((e) => e.name.trim().toLowerCase() === s.name.trim().toLowerCase())
            if (!existing) return false
            return !isSongContentEqual(existing, s)
        })

        for (const s of nameCollisions) {
            const norm = s.name.trim().toLowerCase()
            if (!nameDecisions.has(norm)) {
                await new Promise((r) => setTimeout(r, 60))
                const choice = await askNameConflict(s.name)
                if (choice === null) return

                nameDecisions.set(norm, choice)
            }
        }

        // 3. Resolve all songs and sections for list
        const itemsToResolve = sharedList.listItems && sharedList.listItems.length > 0 ? sharedList.listItems : sharedList.songs.map((s) => ({ id: s.id || "", transposed: s.lastTransposed }))

        const resolvedSongs = (
            await Promise.all(
                itemsToResolve.map(async (item: any, i: number) => {
                    const isSection = item.type === "section"
                    if (isSection) {
                        return { id: getId("section"), name: item.name || "Section", type: "section" }
                    }
                    const targetSongId = item.id
                    const sharedSong = sharedList.songs.find((s) => s.id === targetSongId) || sharedList.songs[i]
                    if (!sharedSong) return null
                    const matchById = sharedSong.id ? storage.songs.find((s) => s.id === sharedSong.id) : null
                    const matchByName = !matchById ? storage.songs.find((s) => s.name.trim().toLowerCase() === sharedSong.name.trim().toLowerCase()) : null

                    let songId = ""
                    let songName = sharedSong.name

                    if (matchById) {
                        const isSame = isSongContentEqual(matchById, sharedSong)
                        if (!isSame && overwriteIdMatches) {
                            await applySongData(matchById, sharedSong)
                        }
                        songId = matchById.id
                        songName = matchById.name
                    } else if (matchByName) {
                        const isSame = isSongContentEqual(matchByName, sharedSong)
                        if (isSame) {
                            songId = matchByName.id
                            songName = matchByName.name
                        } else if (nameDecisions.get(sharedSong.name.trim().toLowerCase())) {
                            await applySongData(matchByName, sharedSong)
                            songId = matchByName.id
                            songName = matchByName.name
                        } else {
                            const created = await createNewSong(sharedSong, true)
                            songId = created.id
                        }
                    } else {
                        const created = await createNewSong(sharedSong)
                        songId = created.id
                    }

                    return { id: songId, lastKnownName: songName, transposed: item.transposed || sharedSong.lastTransposed }
                })
            )
        ).filter(Boolean) as any[]

        // 4. Create or replace list
        let listToOpen: List

        if (existingList) {
            if (!wasIdentical) {
                existingList.name = sharedList.name
                existingList.songs = resolvedSongs
                storage.updateList(existingList)
                showToast(`Updated "${existingList.name}" in your library`, "success")
            } else {
                showToast(`"${existingList.name}" has already been imported`, "info")
            }
            listToOpen = existingList
        } else {
            const newList = new List({
                id: sharedList.id,
                name: sharedList.name,
                songs: resolvedSongs,
                createdAt: sharedList.createdAt || Date.now()
            })
            const lastPage = menuState.previousPages[menuState.previousPages.length - 1]
            const targetFolderId = lastPage?.activePage === "folder" && lastPage.contentId ? lastPage.contentId : null
            let targetFolder = targetFolderId ? storage.getFolderById(targetFolderId) : null

            if (!targetFolder) {
                targetFolder = storage.folders.find((f) => f.name.trim().toLowerCase() === "shared") ?? null
            }
            if (!targetFolder) {
                targetFolder = new Folder({ name: "Shared", type: "shared" })
                storage.addFolder(targetFolder)
            }
            targetFolder.addList(newList.id)
            storage.updateFolder(targetFolder)
            storage.addList(newList)
            listToOpen = newList
            showToast(`Imported "${newList.name}" into ${targetFolder.name}`, "success")
        }

        const rawShareId = sharePreviewState.rawPayload
        if (rawShareId) {
            const freshPayload = await buildListSharePayload(listToOpen, storage.songs)
            await cacheSharePayload(freshPayload, rawShareId)
            if (payload) await cacheSharePayload(payload, rawShareId)
        }

        storage.persist()
        setActivePage("list", listToOpen.id, listToOpen.name)
        clearSharePayload()
    }

    function handleSongItemClick() {
        showToast(t("share", "import_to_open_song"), "info")
    }
</script>

<div class="share-page-wrapper">
    {#if !payload}
        <div class="empty-card">
            <span class="material-symbols-outlined icon">link_off</span>
            <h2>Invalid or Expired Link</h2>
            <p>Could not decode shared song or list data from this link.</p>
        </div>
    {:else if payload.type === "song" && previewSong}
        {@const song = previewSong}
        {@const pbUrl = song.playbackUrl || song.spotify || song.getMetadata("playback") || song.getMetadata("spotify")}
        {@const pbInfo = parsePlaybackUrl(pbUrl)}

        <div class="share-card">
            <div class="card-top">
                <div class="title-section">
                    <span class="badge-type"><span class="material-symbols-outlined">music_note</span> Shared Song</span>
                    <h1 class="title">{song.name}</h1>
                    <div class="meta-tags">
                        {#if song.getMetadata("artist")}
                            <span class="tag"><span class="material-symbols-outlined">person</span>{song.getMetadata("artist")}</span>
                        {/if}
                        {#if song.getMetadata("key") || song.lastTransposed}
                            <span class="tag key"><span class="material-symbols-outlined">key</span>Key: {song.lastTransposed || song.getMetadata("key")}</span>
                        {/if}
                        {#if song.getMetadata("tempo")}
                            <span class="tag"><span class="material-symbols-outlined">speed</span>{song.getMetadata("tempo")} BPM</span>
                        {/if}
                        {#if pbInfo}
                            <button class="tag playback-tag" onclick={() => handleSongPlayback(song)} title="Play track">
                                <span class="material-symbols-outlined">play_circle</span>
                                Play {pbInfo.provider === "spotify" ? "Spotify" : "YouTube"}
                            </button>
                        {/if}
                    </div>
                </div>
            </div>

            {#if isPayloadExpired}
                <div class="alert warning">
                    <span class="material-symbols-outlined">schedule</span>
                    <span>{t("share", "access_expired_msg")}</span>
                </div>
            {/if}

            {#if existingSong}
                {#if isSingleSongIdentical}
                    <div class="alert info">
                        <span class="material-symbols-outlined">check_circle</span>
                        <span>"{existingSong.name}" has already been imported.</span>
                    </div>
                {:else}
                    <div class="alert warning">
                        <span class="material-symbols-outlined">info</span>
                        <span>"{existingSong.name}" already exists in your library. Importing will replace it.</span>
                    </div>
                {/if}
            {/if}

            <div class="sheet-container">
                <div class="paper-preview">
                    <ChordPro {song} showMeta={true} />
                </div>
            </div>

            <div class="bottom-center-action">
                {#if isIosBrowser}
                    <md-outlined-button onclick={copyCurrentShareLink} class="copy-link-btn">
                        <span class="material-symbols-outlined" slot="icon">content_copy</span>
                        {t("share", "copy_share_link")}
                    </md-outlined-button>
                {/if}
                <md-filled-button onclick={importSong} class="import-btn">
                    <span class="material-symbols-outlined" slot="icon">download</span>
                    {t("common", "import")}
                    {t("pages", "song")}
                </md-filled-button>
            </div>
        </div>
    {:else if payload.type === "list"}
        <div class="share-card compact">
            {#if existingList}
                {#if isListIdentical}
                    <div class="alert info">
                        <span class="material-symbols-outlined">check_circle</span>
                        <span>"{existingList.name}" has already been imported.</span>
                    </div>
                {:else}
                    <div class="alert warning">
                        <span class="material-symbols-outlined">info</span>
                        <span>"{existingList.name}" already exists in your library. Importing will replace it.</span>
                    </div>
                {/if}
            {/if}
            <!-- <div class="card-top">
                <div class="title-section">
                    <span class="badge-type"><span class="material-symbols-outlined">queue_music</span> Shared Setlist</span>
                    <h1 class="title">{list.name}</h1>
                    <div class="meta-tags">
                        <span class="tag count"><span class="material-symbols-outlined">format_list_numbered</span>{previewListSongs.length} {previewListSongs.length === 1 ? "song" : "songs"}</span>
                        <span class="tag folder"><span class="material-symbols-outlined">folder</span>Saved to "Shared" folder</span>
                    </div>
                </div>
            </div> -->

            <div class="setlist-container">
                <!-- <div class="setlist-header">
                    <span>Songs ({previewListSongs.length})</span>
                    <span class="sub-hint">Existing library songs are preserved without overwrite</span>
                </div> -->

                <div class="song-table">
                    {#each previewListItems as item}
                        {#if item.type === "section"}
                            <div class="section-row">
                                <span class="material-symbols-outlined section-icon">bookmark</span>
                                <span class="section-title-text">{item.name}</span>
                            </div>
                        {:else if item.type === "song"}
                            {@const song = item.song}
                            {@const pbUrl = song.playbackUrl || song.spotify || song.getMetadata("playback") || song.getMetadata("spotify")}
                            {@const pbInfo = parsePlaybackUrl(pbUrl)}
                            {@const isPlaying = playbackState.isOpen && (playbackState.songId === song.id || (pbUrl && playbackState.customPlaybackUrl === pbUrl))}
                            {@const key = item.transposed || song.lastTransposed || song.getMetadata("key")}

                            <!-- svelte-ignore a11y_click_events_have_key_events -->
                            <div class="song-row" role="button" tabindex="0" onclick={handleSongItemClick}>
                                <span class="track-num">{item.songIndex}</span>

                                <div class="song-main">
                                    <span class="song-title-text">{song.name}</span>
                                    {#if song.getMetadata("artist")}
                                        <span class="song-artist-text">{song.getMetadata("artist")}</span>
                                    {/if}
                                </div>

                                <div class="song-meta-side">
                                    {#if key}
                                        <span class="key-badge">{key}</span>
                                    {/if}

                                    {#if pbInfo}
                                        <button
                                            class="play-btn"
                                            class:active={isPlaying}
                                            onclick={(e) => {
                                                e.stopPropagation()
                                                handleSongPlayback(song)
                                            }}
                                            title={`Play with ${pbInfo.provider === "spotify" ? "Spotify" : pbInfo.provider === "youtube" ? "YouTube" : pbInfo.provider}`}
                                            aria-label={`Play ${song.name}`}
                                        >
                                            {#if pbInfo.provider === "spotify"}
                                                <svg width="18" height="18" viewBox="0 0 24 24" fill={isPlaying ? "#1DB954" : "currentColor"}>
                                                    <path
                                                        d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.494 17.307c-.216.353-.674.466-1.027.25-2.822-1.724-6.374-2.115-10.559-1.159-.404.093-.807-.16-.9-.564-.092-.404.161-.807.564-.9 4.582-1.047 8.514-.606 11.672 1.346.353.216.466.674.25 1.027zm1.465-3.262c-.272.441-.849.582-1.29.31-3.23-1.986-8.155-2.56-11.977-1.4-4.99.151-.989-.138-1.14-.637-.152-.499.138-.989.637-1.14 4.381-1.33 9.807-.687 13.46 1.577.441.272.582.849.31 1.29zm.126-3.41c-3.874-2.3-10.264-2.512-13.97-1.386-.595.181-1.226-.157-1.407-.752-.181-.595.157-1.226.752-1.407 4.257-1.293 11.31-1.045 15.772 1.603.535.318.708 1.01.39 1.545-.318.535-1.01.708-1.545.39z"
                                                    />
                                                </svg>
                                            {:else if pbInfo.provider === "youtube"}
                                                <svg width="18" height="18" viewBox="0 0 24 24" fill={isPlaying ? "#FF0000" : "currentColor"}>
                                                    <path
                                                        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
                                                    />
                                                </svg>
                                            {:else}
                                                <span class="material-symbols-outlined" style="font-size: 20px;">{isPlaying ? "pause_circle" : "play_circle"}</span>
                                            {/if}
                                        </button>
                                    {/if}
                                </div>
                            </div>
                        {/if}
                    {/each}
                </div>
            </div>

            <div class="bottom-center-action">
                {#if isIosBrowser}
                    <md-outlined-button onclick={copyCurrentShareLink} class="copy-link-btn">
                        <span class="material-symbols-outlined" slot="icon">content_copy</span>
                        {t("share", "copy_share_link")}
                    </md-outlined-button>
                {/if}
                <md-filled-button onclick={importList} class="import-btn">
                    <span class="material-symbols-outlined" slot="icon">download</span>
                    {t("common", "import")}
                    {t("pages", "list")}
                </md-filled-button>
            </div>
        </div>
    {/if}
</div>

<style>
    .share-page-wrapper {
        display: flex;
        flex-direction: column;
        flex: 1;
        height: 100%;
        overflow-y: auto;
        padding: 0 20px calc(76px + env(safe-area-inset-bottom, 0px)) 20px;
        box-sizing: border-box;
        max-width: 860px;
        margin: 0 auto;
        width: 100%;
    }

    .empty-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 60px 20px;
        gap: 12px;
        color: var(--md-sys-color-on-surface-variant);
    }

    .empty-card .icon {
        font-size: 56px;
        opacity: 0.4;
    }

    .share-card {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .card-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        padding-bottom: 12px;
        border-bottom: 1px solid rgba(0, 0, 0, 0.08);
    }

    .title-section {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
    }

    .badge-type {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.75rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.6px;
        color: var(--md-sys-color-primary, #006666);
    }

    .badge-type .material-symbols-outlined {
        font-size: 15px;
    }

    .title {
        font-size: 1.6rem;
        font-weight: 700;
        margin: 0;
        color: var(--md-sys-color-on-surface, #1b1b1f);
    }

    .meta-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 4px;
    }

    .tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 12px;
        font-size: 0.8rem;
        font-weight: 500;
        background-color: var(--md-sys-color-surface-container-high, #e8e8e8);
        color: var(--md-sys-color-on-surface-variant, #44474e);
    }

    .tag .material-symbols-outlined {
        font-size: 15px;
    }

    .playback-tag {
        border: none;
        cursor: pointer;
        background-color: var(--md-sys-color-primary-container, #cce8e8);
        color: var(--md-sys-color-on-primary-container, #002020);
        font-weight: 600;
        transition: opacity 0.15s;
    }

    .playback-tag:hover {
        opacity: 0.85;
    }

    .alert {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 8px;
        font-size: 0.88rem;
    }

    .alert.warning {
        background-color: #fff3e0;
        color: #b26a00;
        border: 1px solid #ffe0b2;
    }

    .alert.info {
        background-color: #e8f4fd;
        color: #0d47a1;
        border: 1px solid #bbdefb;
    }

    .alert .material-symbols-outlined {
        font-size: 20px;
    }

    /* Single Song Sheet */
    .sheet-container {
        display: flex;
        justify-content: center;
    }

    .paper-preview {
        width: 100%;
        background: #ffffff;
        color: #000000;
        padding: 32px 40px;
        border-radius: 8px;
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
        box-sizing: border-box;
    }

    /* Setlist Layout */
    .setlist-container {
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: var(--md-sys-color-surface-container, #f4f4f7);
        border-radius: 12px;
        padding: 8px;
        box-sizing: border-box;
    }

    .song-table {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .section-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        margin-top: 8px;
        margin-bottom: 2px;
        border-radius: 6px;
        background: var(--md-sys-color-surface-container-low, rgba(0, 0, 0, 0.04));
        border-left: 3px solid var(--md-sys-color-primary, #006666);
    }

    .section-row:first-child {
        margin-top: 0;
    }

    .section-icon {
        font-size: 18px;
        color: var(--md-sys-color-primary, #006666);
    }

    .section-title-text {
        font-size: 0.88rem;
        font-weight: 700;
        letter-spacing: 0.4px;
        color: var(--md-sys-color-primary, #006666);
    }

    .song-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 8px;
        background: var(--md-sys-color-surface, #ffffff);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
        cursor: pointer;
        transition:
            background-color 0.15s,
            box-shadow 0.15s;
    }

    .song-row:hover {
        background: var(--md-sys-color-surface-container-high, #e8e8e8);
    }

    .track-num {
        font-size: 0.85rem;
        font-weight: 700;
        opacity: 0.5;
        width: 22px;
        text-align: center;
        flex-shrink: 0;
    }

    .song-main {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        gap: 2px;
    }

    .song-title-text {
        font-size: 0.98rem;
        font-weight: 600;
        color: var(--md-sys-color-on-surface, #1b1b1f);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .song-artist-text {
        font-size: 0.8rem;
        color: var(--md-sys-color-on-surface-variant, #555);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .song-meta-side {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
    }

    .key-badge {
        font-size: 1rem;
        font-weight: 700;
        font-family: monospace;
        opacity: 0.7;
    }

    .play-btn {
        background: transparent;
        border: none;
        padding: 4px;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--md-sys-color-on-surface-variant, #444);
        transition:
            color 0.15s,
            background 0.15s;
    }

    .play-btn:hover {
        background: rgba(0, 0, 0, 0.06);
        color: var(--md-sys-color-primary, #006666);
    }

    .play-btn.active {
        color: #1db954;
    }

    /* Bottom center action container */
    .bottom-center-action {
        position: fixed;
        bottom: calc(16px + env(safe-area-inset-bottom, 0px));
        left: 50%;
        transform: translateX(-50%);

        display: flex;
        justify-content: center;
        align-items: center;
        gap: 12px;
        padding: 0 16px;
        width: 100%;
        max-width: 600px;
        box-sizing: border-box;
        pointer-events: none;
    }

    .bottom-center-action :global(md-filled-button),
    .bottom-center-action :global(md-outlined-button) {
        min-width: 180px;
        height: 48px;
        font-size: 0.95rem;
        font-weight: 600;
        flex: 1;
        pointer-events: auto;
    }

    .bottom-center-action :global(md-outlined-button) {
        background-color: var(--md-sys-color-surface, #ffffff);
    }

    @media (max-width: 600px) {
        .share-page-wrapper {
            padding: 0 12px calc(80px + env(safe-area-inset-bottom, 0px)) 12px;
        }

        .paper-preview {
            padding: 20px 16px;
        }

        .bottom-center-action {
            flex-direction: column;
            gap: 8px;
            bottom: calc(12px + env(safe-area-inset-bottom, 0px));
            padding: 0 12px;
        }

        .bottom-center-action :global(md-filled-button),
        .bottom-center-action :global(md-outlined-button) {
            width: 100%;
            min-width: 100%;
        }
    }
</style>
