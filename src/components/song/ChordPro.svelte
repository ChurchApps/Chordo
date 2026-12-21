<script lang="ts">
    import { convertToChordPro } from "$lib/chords/chordproConverter"
    import { parseChordPro, splitCommentRepeat } from "$lib/chords/chordproParser"
    import { ALL_METADATA_ALIASES } from "$lib/chords/metadata"
    import { getSongKeyInfo } from "$lib/chords/transpose"
    import { getExternalSong } from "$lib/integrations/integrationState.svelte"
    import { Song } from "$lib/models/Song"
    import { t } from "$lib/state/i18n.svelte"
    import { FileSystem } from "$lib/storage/FileSystem"
    import storage from "$lib/storage/StorageManager.svelte"

    interface Props {
        songId?: string | null
        song?: any
        targetKey?: string
        semitones?: number
        showMeta?: boolean
        numColumns?: number
        lightMode?: boolean
        fitParent?: boolean
        hideChords?: boolean
    }

    let {
        songId = null,
        song: customSong = undefined,
        targetKey = undefined,
        semitones = undefined,
        showMeta = false,
        numColumns = 1,
        lightMode = false, // do some optimization to the rendering if light mode
        fitParent = true,
        hideChords = false
    }: Props = $props()

    let rawSong = $derived(customSong ?? storage.getSongById(songId ?? null, storage.songs) ?? getExternalSong(songId ?? null))
    let song = $derived(rawSong ? (rawSong instanceof Song ? rawSong : new Song(rawSong)) : null)
    let isExpired = $derived(Boolean(song?.expiresAt && Date.now() > song.expiresAt))

    // Ensure rendered content is in ChordPro format without modifying original song content
    let chordProContent = $derived.by(() => {
        const raw = song?.content || ""
        if (!raw) return ""
        return convertToChordPro(raw)
    })

    let keyInfo = $derived(
        getSongKeyInfo({
            content: chordProContent,
            songKey: typeof song?.getMetadata === "function" ? song.getMetadata("key") : (song?.metadata?.key ?? ""),
            semitones,
            targetKey,
            lastTransposed: song?.lastTransposed
        })
    )

    let parsed = $derived(parseChordPro(chordProContent, keyInfo.effectiveSemitones, targetKey || song?.lastTransposed))
    let imageWebUrls = $state<string[]>([])

    $effect(() => {
        if (song?.images && song.images.length > 0) {
            Promise.all(song.images.map((img: string) => FileSystem.resolveImageUrl(img))).then((urls) => {
                imageWebUrls = urls
            })
        } else {
            imageWebUrls = []
        }
    })

    let metaArtist = $derived(parsed?.metadata.artist || (typeof song?.getMetadata === "function" ? song.getMetadata("artist") : song?.metadata?.artist))
    let metaKey = $derived(parsed?.metadata.key || (typeof song?.getMetadata === "function" ? song.getMetadata("key") : song?.metadata?.key))
    let metaTempo = $derived(parsed?.metadata.tempo || (typeof song?.getMetadata === "function" ? song.getMetadata("tempo") : song?.metadata?.tempo))
    let metaTimeSig = $derived(parsed?.metadata.timeSignature || (typeof song?.getMetadata === "function" ? song.getMetadata("timeSignature") : song?.metadata?.timeSignature))
    let metaCapo = $derived(parsed?.metadata.capo || (typeof song?.getMetadata === "function" ? song.getMetadata("capo") : song?.metadata?.capo))
    let metaNotes = $derived(parsed?.metadata.notes || (typeof song?.getMetadata === "function" ? song.getMetadata("notes") : song?.metadata?.notes))
    let metaTempoFormatted = $derived(metaTempo ? (metaTimeSig ? `${metaTempo} BPM ${metaTimeSig}` : `${metaTempo} BPM`) : metaTimeSig)

    function isMetadataDirective(key: string | undefined) {
        if (!key) return false
        return ALL_METADATA_ALIASES.has(key.toLowerCase())
    }
</script>

{#if imageWebUrls.length > 0}
    <div class="image-song-container" class:fitParent>
        {#if isExpired}
            <div class="expired-watermark-overlay" aria-hidden="true">
                <span class="expired-watermark-text">{t("share", "access_expired")}</span>
            </div>
        {/if}

        {#each imageWebUrls as imageSrc, i}
            <div class="image-page" class:fitParent>
                <img src={imageSrc} alt={"Page " + (i + 1)} />
            </div>
        {/each}
    </div>
{:else if parsed}
    <div class="chordpro-container" class:hide-chords={hideChords} style="--num-columns: {numColumns};">
        <div class="song-header">
            {#if song?.name}
                <div class="song-title">{song.name}</div>
            {/if}
            {#if metaArtist || keyInfo.currentKey || metaKey || metaTempoFormatted || metaCapo || metaNotes}
                <div class="song-meta" class:hide-on-screen={!showMeta}>
                    {#if metaArtist}
                        <div class="row">
                            <span class="meta-item">{metaArtist}</span>
                        </div>
                    {/if}

                    {#if keyInfo.currentKey || metaKey || metaTempoFormatted || metaCapo}
                        <div class="row">
                            {#if keyInfo.currentKey || metaKey}
                                <span class="meta-item">Key: {keyInfo.currentKey || metaKey}</span>
                            {/if}
                            {#if keyInfo.isTransposed && keyInfo.originalKey}
                                <span class="meta-item"> • </span>
                                <span class="meta-item">Original key: {keyInfo.originalKey}</span>
                            {/if}
                            {#if metaTempoFormatted}
                                {#if keyInfo.currentKey || metaKey}<span class="meta-item"> • </span>{/if}
                                <span class="meta-item">{metaTempoFormatted}</span>
                            {/if}
                            {#if metaCapo}
                                {#if keyInfo.currentKey || metaKey || metaTempoFormatted}<span class="meta-item"> • </span>{/if}
                                <span class="meta-item">Capo: {metaCapo}</span>
                            {/if}
                        </div>
                    {/if}

                    {#if metaNotes}
                        <div class="row meta-notes">
                            <span class="meta-item">{metaNotes}</span>
                        </div>
                    {/if}
                </div>
            {/if}
        </div>

        {#each parsed.sections as section}
            <div class="chordpro-section">
                {#each section.lines as line}
                    {@const hasChords = !hideChords && line.tokens?.some((token) => token.chord)}

                    {#if line.type === "empty"}
                        <div class="line empty">&nbsp;</div>
                    {:else if line.type === "directive"}
                        {#if !isMetadataDirective(line.directiveKey)}
                            <div class="line directive">
                                {#if line.directiveKey === "verse"}
                                    {line.directiveValue}
                                {:else}
                                    {line.directiveKey}{line.directiveValue ? ": " + line.directiveValue : ""}
                                {/if}
                            </div>
                        {/if}
                    {:else if line.type === "comment"}
                        {@const commentParts = splitCommentRepeat(line.directiveValue)}
                        <div class="line comment">
                            {#if commentParts}
                                <span>{commentParts.text}</span> <span class="repeat-cell">{commentParts.repeat}</span>
                            {:else}
                                {line.directiveValue}
                            {/if}
                        </div>
                    {:else if line.type === "lyrics"}
                        {@const hasLyrics = line.tokens?.some((t) => t.lyric && t.lyric.trim() !== "" && !t.isRepeat)}
                        {#if !hideChords || hasLyrics}
                            <div class="line lyrics-line" class:chords-only={hasChords && !hasLyrics}>
                                {#each line.words ?? [{ tokens: line.tokens ?? [] }] as word}
                                    {@const tokens = hideChords ? word.tokens.filter((t) => t.lyric && t.lyric.trim() !== "") : word.tokens}
                                    {#if tokens.length > 0}
                                        <span class="word">
                                            {#each tokens as token}
                                                <span class="token" style={hasChords && token.minWidth ? `min-width: ${token.minWidth};` : undefined}>
                                                    {#if hasChords}
                                                        {#if token.chord}
                                                            <span class="chord-cell" class:standalone={!token.lyric || token.lyric.trim() === ""}>{token.chord}</span>
                                                        {:else if !token.isRepeat}
                                                            <span class="chord-cell placeholder">&nbsp;</span>
                                                        {/if}
                                                    {/if}

                                                    <span class="lyric-cell" class:repeat-cell={token.isRepeat}>{token.lyric || "\u200B"}</span>
                                                </span>
                                            {/each}
                                        </span>
                                    {/if}
                                {/each}
                            </div>
                        {/if}
                    {/if}
                {/each}
            </div>
        {/each}
    </div>
{/if}

<style>
    .chordpro-container {
        position: relative;
        width: 100%;
        height: 100%;
        flex: 1;
        box-sizing: border-box;
        column-count: var(--num-columns, 1);
        -webkit-column-count: var(--num-columns, 1);
        column-gap: 0.8rem;
        column-fill: auto; /* Fill column 1 to bottom before wrapping to column 2 */

        pointer-events: none;
    }

    @media (max-width: 600px) {
        .chordpro-container {
            column-count: 1;
            -webkit-column-count: 1;
        }
    }

    .song-header {
        text-align: center;
        margin-bottom: 12px;
        column-span: all; /* Title/Metadata spans across all columns */
        -webkit-column-span: all;
    }

    .chordpro-section {
        break-inside: avoid; /* Prevents splitting a section across columns or pages */
        -webkit-column-break-inside: avoid;
        page-break-inside: avoid;
        margin-bottom: 25px;
    }

    .chordpro-container:global(.allow-section-break) .chordpro-section {
        break-inside: auto;
        -webkit-column-break-inside: auto;
        page-break-inside: auto;
    }

    .chordpro-section:last-child {
        margin-bottom: 0;
    }

    .chordpro-section:empty {
        display: none;
    }

    .line {
        break-inside: avoid; /* Keeps lyric lines from splitting mid-line across columns */
        -webkit-column-break-inside: avoid;
        page-break-inside: avoid;
        text-wrap: pretty;
    }

    .lyrics-line {
        white-space: pre-wrap;
        font-size: calc(1rem * var(--font-scale, 1));
        line-height: 1.4;
        word-break: normal;
        overflow-wrap: break-word;
        text-wrap: balance;
    }
    .hide-chords .lyrics-line {
        line-height: 1.2;
        margin-bottom: 3px;
    }
    .lyrics-line.chords-only {
        line-height: 1.1;
        margin-bottom: 4px;
    }
    .lyrics-line.chords-only .lyric-cell:not(.repeat-cell) {
        display: none;
    }
    .repeat-cell {
        color: var(--repeat-color, #e06c1b);
        font-weight: 700;
    }
    .lyrics-line.chords-only .repeat-cell {
        font-size: calc(0.95rem * var(--font-scale, 1));
        line-height: 0.9;
        margin-bottom: 1px;
        margin-left: 0.5em;
    }
    .word {
        display: inline-flex;
        align-items: flex-end;
        white-space: pre-wrap;
        max-width: 100%;
    }
    .token {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        vertical-align: baseline;
        white-space: pre-wrap;
        max-width: 100%;
    }

    .chord-cell {
        line-height: 0.9;
        font-weight: 700;
        font-size: calc(0.95rem * var(--font-scale, 1));
        margin-bottom: 1px;
        color: var(--chord-color, #5498be);
        text-align: left;
        white-space: nowrap;
        overflow: visible;
        width: 0;
        min-width: 100%;
        min-height: 0.9em;
    }
    .chord-cell.standalone {
        width: auto;
        white-space: pre-wrap;
        word-break: normal;
        overflow-wrap: break-word;
        line-height: 1.2;
    }
    .lyric-cell {
        display: inline-block;
        white-space: pre-wrap;
        text-align: left;
        min-height: 1.1em;
        line-height: 1.1;
    }

    .chord-cell.placeholder {
        color: transparent;
        user-select: none;
    }

    .directive {
        font-weight: 500;
        font-size: calc(0.95rem * var(--font-scale, 1));
        color: var(--chord-color, #5498be);
        margin: 4px 0;

        text-transform: capitalize;
    }
    .comment {
        font-weight: 600;
        font-size: calc(0.95rem * var(--font-scale, 1));
        color: var(--comment-color, #306685);
        margin: 4px 0;

        /* text-transform: uppercase; */
    }
    .line.empty {
        height: 8px;
    }
    .song-title {
        font-size: calc(1.6rem * var(--font-scale, 1));
        font-weight: 800;
        margin-bottom: 2px;
    }
    .song-meta {
        display: flex;
        flex-direction: column;

        font-size: calc(0.95rem * var(--font-scale, 1));
        opacity: 0.75;
    }
    .song-meta.hide-on-screen {
        display: none;
    }
    .song-meta .row {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
    }
    .song-meta .meta-notes {
        font-style: italic;
        margin-top: 2px;
    }

    @media print {
        .chordpro-container {
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            column-count: 2 !important;
            -webkit-column-count: 2 !important;
            column-gap: 24px !important;
            column-fill: balance !important;
        }

        .song-meta.hide-on-screen {
            display: flex !important;
        }
    }

    /* image */

    .image-song-container {
        position: relative;
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 16px;

        pointer-events: none;
    }

    .expired-watermark-overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        z-index: 50;
        overflow: hidden;
        column-span: all;
        -webkit-column-span: all;
    }

    .expired-watermark-text {
        font-size: clamp(2.5rem, 8vw, 5.5rem);
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.15em;
        color: rgba(210, 35, 35, 0.22);
        transform: rotate(-25deg);
        user-select: none;
        text-align: center;
        white-space: nowrap;
        border: 4px dashed rgba(210, 35, 35, 0.22);
        padding: 8px 24px;
        border-radius: 12px;
    }

    .image-page {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        box-sizing: border-box;
        page-break-after: always;
        break-after: page;
        flex-shrink: 0;
    }

    .image-page img {
        max-width: 100%;
        height: auto;
        width: auto;
        object-fit: contain;
        display: block;
    }
</style>
