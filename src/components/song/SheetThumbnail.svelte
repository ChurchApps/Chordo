<script lang="ts">
    import { getExternalSong } from "$lib/integrations/integrationState.svelte"
    import { fullscreenState } from "$lib/state/menu.svelte"
    import { FileSystem } from "$lib/storage/FileSystem"
    import storage from "$lib/storage/StorageManager.svelte"
    import { getCachedThumbnail, getThumbnailCacheKey, setCachedThumbnail } from "$lib/caching/thumbnailCache"
    import Song from "./Song.svelte"

    interface Props {
        songId: string | null
        targetKey?: string
        isDeleted?: boolean
    }

    let { songId, targetKey = undefined, isDeleted = false }: Props = $props()

    const SHEET_WIDTH = 600
    let container = $state<HTMLDivElement | null>(null)
    let width = $state(0)
    let isVisible = $state(false)
    let firstImageUrl = $state<string | null>(null)

    let song = $derived(songId ? storage.getSongById(songId, storage.songs) || getExternalSong(songId) : null)
    let hasMedia = $derived(!!song?.images?.length)
    let paperBg = $derived(isDeleted || !song ? "" : hasMedia ? "#111111" : storage.settings.paperOptions?.background || "#ffffff")
    let fontScale = $derived((storage.settings.paperOptions?.fontSize ?? 100) / 100)
    let chordColor = $derived(storage.settings.paperOptions?.chordColor || "#5498be")
    let cacheKey = $derived(song && !hasMedia ? getThumbnailCacheKey(song.id, song.content ?? "", targetKey, fullscreenState.lyricsOnly, paperBg, fontScale, chordColor) : "")
    let cachedHtml = $derived(cacheKey ? getCachedThumbnail(cacheKey) : undefined)
    let scalerEl = $state<HTMLDivElement | null>(null)

    $effect(() => {
        if (!isVisible || hasMedia || !cacheKey || cachedHtml || !scalerEl) return
        const html = scalerEl.innerHTML
        if (html) setCachedThumbnail(cacheKey, html)
    })

    $effect(() => {
        if (!container || isVisible) return
        if (typeof IntersectionObserver === "undefined") {
            isVisible = true
            return
        }
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    width = container?.clientWidth ?? 0
                    isVisible = true
                    observer.disconnect()
                }
            },
            { rootMargin: "200px" }
        )
        observer.observe(container)
        return () => observer.disconnect()
    })

    $effect(() => {
        if (!isVisible) return
        const firstImg = song?.images?.[0]
        if (!firstImg) {
            firstImageUrl = null
            return
        }
        let cancelled = false
        FileSystem.resolveImageUrl(firstImg).then((url) => {
            if (!cancelled) firstImageUrl = url
        })
        return () => {
            cancelled = true
        }
    })
</script>

<div class="thumb" class:deleted={isDeleted || !song} style:background-color={paperBg} bind:this={container}>
    {#if isDeleted || !song}
        <span class="material-symbols-outlined placeholder-icon">music_off</span>
    {:else if !isVisible}
        <span class="material-symbols-outlined placeholder-icon">description</span>
    {:else if hasMedia}
        {#if firstImageUrl}
            <img src={firstImageUrl} alt={song.name} loading="lazy" draggable="false" />
        {:else}
            <span class="material-symbols-outlined placeholder-icon">image</span>
        {/if}
        {#if song.images.length > 1}
            <span class="page-badge">{song.images.length}</span>
        {/if}
    {:else}
        <div class="scaler" bind:this={scalerEl} style:width="{SHEET_WIDTH}px" style:transform="scale({width ? width / SHEET_WIDTH : 0.25})" aria-hidden="true">
            {#if cachedHtml}
                {@html cachedHtml}
            {:else}
                <Song {songId} {targetKey} />
            {/if}
        </div>
    {/if}
</div>

<style>
    .thumb {
        position: relative;
        width: 100%;
        aspect-ratio: 3 / 4;
        overflow: hidden;
        contain: strict;
        border-radius: 10px;
        background-color: var(--md-sys-color-surface-container-high, #ece6f0);
        border: 1px solid var(--md-sys-color-outline-variant, rgba(0, 0, 0, 0.12));
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
    }

    .thumb.deleted {
        opacity: 0.5;
    }

    .placeholder-icon {
        font-size: 32px;
        color: var(--md-sys-color-outline, #79747e);
        opacity: 0.45;
    }

    img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: top center;
        display: block;
    }

    .scaler {
        position: absolute;
        inset: 0 auto auto 0;
        transform-origin: top left;
    }

    .page-badge {
        position: absolute;
        bottom: 6px;
        right: 6px;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.68);
        color: #ffffff;
        font-size: 0.7rem;
        font-weight: 600;
        line-height: 1.2;
    }
</style>
