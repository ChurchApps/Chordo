<script lang="ts">
    import { t } from "$lib/state/i18n.svelte"
    import SheetThumbnail from "./SheetThumbnail.svelte"

    interface Props {
        songId: string | null
        name: string
        subtitle?: string
        targetKey?: string
        isDeleted?: boolean
        selected?: boolean
        disabled?: boolean
        badgeText?: string
        showDragHandle?: boolean
        onpointerdown?: (e: PointerEvent) => void
        onpointerup?: (e: PointerEvent) => void
        onpointerleave?: (e: PointerEvent) => void
        oncontextmenu?: (e: MouseEvent) => void
        onclick?: (e: MouseEvent) => void
        ondraghandlepointerdown?: (e: PointerEvent) => void
    }

    let {
        songId,
        name,
        subtitle = "",
        targetKey = undefined,
        isDeleted = false,
        selected = false,
        disabled = false,
        badgeText = "",
        showDragHandle = false,
        onpointerdown,
        onpointerup,
        onpointerleave,
        oncontextmenu,
        onclick,
        ondraghandlepointerdown
    }: Props = $props()
</script>

<button type="button" class="song-grid-card" class:selected {disabled} {onpointerdown} {onpointerup} {onpointerleave} {oncontextmenu} {onclick}>
    <div class="grid-thumb">
        <SheetThumbnail {songId} {targetKey} {isDeleted} />
        {#if showDragHandle}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span class="grid-badge left" title="Drag to reorder" onpointerdown={ondraghandlepointerdown}>
                <span class="material-symbols-outlined">drag_handle</span>
            </span>
        {/if}
        {#if selected}
            <span class="grid-badge right selected">
                {#if badgeText}
                    <span class="badge-text">{badgeText}</span>
                {:else}
                    <span class="material-symbols-outlined">check</span>
                {/if}
            </span>
        {/if}
    </div>
    <div class="grid-meta">
        <div class="grid-title" class:deleted={isDeleted}>
            {name}
            {#if isDeleted}<span class="deleted-tag">{t("list", "deleted")}</span>{/if}
        </div>
        {#if !isDeleted && subtitle}
            <div class="grid-subtitle">{subtitle}</div>
        {/if}
    </div>
</button>

<style>
    .song-grid-card {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 6px;
        border: 2px solid transparent;
        border-radius: 14px;
        background: transparent;
        color: var(--md-sys-color-on-surface, #1b1b1f);
        cursor: pointer;
        text-align: left;
        font-family: inherit;
        content-visibility: auto;
        contain-intrinsic-size: 160px 260px;
        transition:
            background-color 0.15s ease,
            border-color 0.15s ease;
    }

    .song-grid-card:hover:not(:disabled) {
        background-color: var(--md-sys-color-surface-container-low, rgba(0, 0, 0, 0.04));
    }

    .song-grid-card.selected {
        background-color: var(--md-sys-color-secondary-container, rgba(0, 0, 0, 0.08));
        border-color: var(--md-sys-color-primary, #6750a4);
    }

    .song-grid-card:disabled {
        cursor: default;
    }

    .grid-thumb {
        position: relative;
        width: 100%;
    }

    .grid-badge {
        position: absolute;
        top: 6px;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.58);
        color: #ffffff;
    }

    .grid-badge.left {
        left: 6px;
        cursor: grab;
        touch-action: none;
    }

    .grid-badge.left:active {
        cursor: grabbing;
    }

    .grid-badge.right.selected {
        right: 6px;
        background: var(--md-sys-color-primary, #6750a4);
        color: var(--md-sys-color-on-primary, #ffffff);
    }

    .grid-badge .material-symbols-outlined {
        font-size: 16px;
    }

    .badge-text {
        font-size: 0.78rem;
        font-weight: 700;
    }

    .grid-meta {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 0 2px;
        min-width: 0;
    }

    .grid-title {
        font-size: 0.88rem;
        font-weight: 500;
        line-height: 1.25;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
    }

    .grid-title.deleted {
        opacity: 0.5;
        font-style: italic;
    }

    .deleted-tag {
        font-size: 0.7rem;
        font-style: normal;
        padding: 1px 6px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.08);
        color: var(--md-sys-color-error, #ba1a1a);
        font-weight: 500;
    }

    .grid-subtitle {
        font-size: 0.75rem;
        color: var(--md-sys-color-on-surface-variant, #49454f);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
