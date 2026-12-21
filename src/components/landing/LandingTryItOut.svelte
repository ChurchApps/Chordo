<script lang="ts">
    import { extractAndCleanSongMetadata } from "$lib/chords/chordproConverter"
    import { extractBaseKey } from "$lib/chords/transpose"
    import { t } from "$lib/state/i18n.svelte"
    import HighlightedTextarea from "../common/HighlightedTextarea.svelte"
    import TransposeDialog from "../popups/TransposeDialog.svelte"
    import ChordPro from "../song/ChordPro.svelte"

    const DEFAULT_CHORDPRO_TEXT =
        "{title: Amazing Grace}\n\n{c: Verse 1}\n[G]Amazing [Em7]grace, how [Cadd9]sweet the [D]sound\nThat [G]saved a [Em7]wretch like [D]me\nI [G]once was [Em7]lost, but [Cadd9]now am [D]found\nWas [G]blind, but [D]now I [G]see"
    let chordProEditorText = $state(DEFAULT_CHORDPRO_TEXT)

    let extractedData = $derived(extractAndCleanSongMetadata(chordProEditorText))
    let detectedKey = $derived(extractBaseKey(chordProEditorText) || "")
    let selectedTargetKey = $state<string | null>(null)
    let effectiveTargetKey = $derived(selectedTargetKey || detectedKey || "G")

    let showTransposePopup = $state(false)

    let demoSong = $derived({
        id: "demo_song",
        name: extractedData.metadata.title || "",
        content: chordProEditorText
    })

    let canReset = $derived(chordProEditorText !== DEFAULT_CHORDPRO_TEXT || (selectedTargetKey !== null && selectedTargetKey !== (detectedKey || "G")))

    function resetDemoEditor() {
        chordProEditorText = DEFAULT_CHORDPRO_TEXT
        selectedTargetKey = null
    }
</script>

<section class="demo-card">
    <div class="demo-header">
        <div class="demo-title-group">
            <div>
                <h2 class="demo-title">{t("landing", "interactive_preview_title")}</h2>
                <p class="demo-desc">{t("landing", "interactive_preview_desc")}</p>
            </div>
        </div>

        {#if canReset}
            <button class="reset-editor-btn" onclick={resetDemoEditor} title={t("landing", "demo_reset_title")}>
                <span class="material-symbols-outlined">refresh</span>
                <span>{t("common", "reset")}</span>
            </button>
        {/if}
    </div>

    <div class="editor-demo-split">
        <!-- Live ChordPro Editor Input -->
        <div class="demo-pane">
            <div class="pane-label">
                <span class="material-symbols-outlined pane-icon">edit</span>
                <span>{t("common", "edit")}</span>
            </div>
            <HighlightedTextarea bind:value={chordProEditorText} rows={7} placeholder={t("landing", "demo_placeholder")} class="demo-highlighted-editor" />

            <div class="pane-bottom-bar">
                <span class="material-symbols-outlined bottom-icon">music_note</span>
                <span>{t("common", "original")} {t("common", "key").toLowerCase()}: <strong>{detectedKey || "—"}</strong></span>
            </div>
        </div>

        <!-- Live Rendered Output (Transposed in Real-Time) -->
        <div class="demo-pane">
            <div class="pane-label">
                <span class="material-symbols-outlined pane-icon">visibility</span>
                <span>{t("landing", "demo_preview_label")}</span>
            </div>
            <div class="demo-rendered-sheet">
                <ChordPro song={demoSong} targetKey={effectiveTargetKey} showMeta={false} fitParent={false} numColumns={1} />
            </div>

            <button class="pane-bottom-bar action-btn" onclick={() => (showTransposePopup = true)} title={t("landing", "demo_transpose_title")}>
                <span class="material-symbols-outlined bottom-icon">swap_vert</span>
                <span>{t("common", "key")}: <strong>{effectiveTargetKey}</strong></span>
                <span class="material-symbols-outlined dropdown-icon">expand_more</span>
            </button>
        </div>
    </div>
</section>

{#if showTransposePopup}
    <TransposeDialog customOriginalKey={detectedKey || "G"} currentKey={effectiveTargetKey} onSelectKey={(k) => (selectedTargetKey = k)} onClose={() => (showTransposePopup = false)} />
{/if}

<style>
    .demo-card {
        --chord-color: #64b5f6;
        --comment-color: #f0b36a;
        --repeat-color: #e06c1b;
        display: flex;
        flex-direction: column;
        width: 100%;
        background: transparent;
        border: none;
        padding: 0;
        box-sizing: border-box;
        gap: 20px;
    }

    .demo-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
    }

    .demo-title-group {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .demo-title {
        font-size: clamp(1.35rem, 2.5vw, 1.65rem);
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #f8f0e7;
        margin: 0;
    }

    .demo-desc {
        font-size: 0.96rem;
        line-height: 1.5;
        color: rgba(248, 240, 231, 0.72);
        margin: 0;
    }

    .reset-editor-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 2px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.06);
        color: #f8f0e7;
        padding: 7px 14px;
        border-radius: 999px;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
    }

    .reset-editor-btn .material-symbols-outlined {
        font-size: 16px;
    }

    .reset-editor-btn:hover {
        background: rgba(255, 255, 255, 0.12);
        border-color: var(--md-sys-color-primary);
    }

    .editor-demo-split {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20px;
        width: 100%;
        box-sizing: border-box;
    }

    .demo-pane {
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: 100%;
        min-width: 0;
        height: 100%;
    }

    .pane-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.74rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--md-sys-color-primary);
    }

    .pane-icon {
        font-size: 16px;
        color: var(--md-sys-color-primary);
    }

    :global(.demo-highlighted-editor) {
        flex: 1 1 auto !important;
        height: 100% !important;
        min-height: 200px;
        border-radius: 14px !important;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
        font-size: 0.88rem !important;
        line-height: 1.55 !important;
        background-color: rgba(12, 7, 4, 0.65) !important;
        color: #f8f0e7 !important;
        border-width: 2px !important;
        border-color: rgba(255, 255, 255, 0.14) !important;
    }

    :global(.demo-highlighted-editor .editor-backdrop) {
        color: #f8f0e7 !important;
    }

    :global(.demo-highlighted-editor .chord-highlight) {
        color: var(--chord-color) !important;
        background: color-mix(in srgb, var(--chord-color) 14%, transparent) !important;
    }

    :global(.demo-highlighted-editor .directive-highlight) {
        color: var(--comment-color) !important;
        background: color-mix(in srgb, var(--comment-color) 14%, transparent) !important;
    }

    :global(.demo-highlighted-editor .editor-textarea) {
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
        background-color: transparent !important;
        caret-color: var(--md-sys-color-primary) !important;
    }

    .demo-rendered-sheet {
        flex: 1 1 auto;
        background-color: #000000;
        color: #f8f0e7;
        border-radius: 14px;
        padding: 18px 20px;
        border: 2px solid #2e2118;
        height: 100%;
        min-height: 200px;
        box-sizing: border-box;
    }

    .demo-rendered-sheet :global(.chordpro-container) {
        column-count: 1 !important;
        -webkit-column-count: 1 !important;
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        color: #f8f0e7 !important;
    }

    .demo-rendered-sheet :global(.lyric-cell) {
        color: #f8f0e7 !important;
    }

    .demo-rendered-sheet :global(.line.comment) {
        color: var(--comment-color) !important;
    }

    .demo-rendered-sheet :global(.line.directive),
    .demo-rendered-sheet :global(.chord-cell) {
        color: var(--chord-color) !important;
    }

    /* Shared Bottom Bar for Both Panes */
    .pane-bottom-bar {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        height: 42px;
        padding: 4px 16px;
        border-radius: 12px;
        border: 2px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.05);
        color: rgba(248, 240, 231, 0.88);
        font-size: 0.88rem;
        box-sizing: border-box;
    }

    .pane-bottom-bar strong {
        color: var(--md-sys-color-primary);
        font-weight: 700;
        font-size: 0.95rem;
    }

    .pane-bottom-bar .bottom-icon {
        font-size: 18px;
        color: var(--md-sys-color-primary);
    }

    .pane-bottom-bar.action-btn {
        font-weight: 600;
        cursor: pointer;
        background: #2a1c12;
        border-color: #3d2a1c;
        transition: border-color 0.15s ease;
    }

    .pane-bottom-bar.action-btn:hover {
        background: #332216;
        border-color: var(--md-sys-color-primary);
    }

    .pane-bottom-bar .dropdown-icon {
        font-size: 18px;
        opacity: 0.72;
    }

    @media (max-width: 720px) {
        .demo-card {
            padding: 18px;
            border-radius: 18px;
        }

        .demo-header {
            flex-direction: column;
            align-items: flex-start;
        }

        .editor-demo-split {
            grid-template-columns: 1fr;
        }
    }
</style>
