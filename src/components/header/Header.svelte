<script lang="ts">
    import { getPlanAsList, integrationState } from "$lib/integrations/integrationState.svelte"
    import { clearSharePayload } from "$lib/share/share.svelte"
    import { autoScrollState, startAutoScroll } from "$lib/state/autoScroll.svelte"
    import { t } from "$lib/state/i18n.svelte"
    import { listSortState, setListSort } from "$lib/state/listSort.svelte"
    import { listViewState, setListView } from "$lib/state/listView.svelte"
    import { getCurrentSong, goBack, isFullscreenPage, listEditingState, menuState, setActivePage, setActivePopup } from "$lib/state/menu.svelte"
    import { playbackState, togglePlayback } from "$lib/state/playback.svelte"
    import { closeSearch, openSearch, searchState } from "$lib/state/search.svelte"
    import { setSongSort, songSortState } from "$lib/state/songSort.svelte"
    import storage from "$lib/storage/StorageManager.svelte"
    import { parsePlaybackUrl } from "$lib/utils/playback"
    import { pages } from "../pages/pages"
    import MetronomeButton from "../song/MetronomeButton.svelte"
    import TransposeButton from "../song/TransposeButton.svelte"

    let headerPath = $derived(
        menuState.previousPages.reduce((path, page) => {
            const title = page.customPageTitle
            if (title) path += title + " / "
            return path
        }, "")
    )

    const nonTranslatablePages = ["home", "landing", "song_live"] as const

    let headerTitle = $derived.by(() => {
        if (menuState.customPageTitle) return menuState.customPageTitle
        if (nonTranslatablePages.includes(menuState.activePage as any)) {
            return pages[menuState.activePage]?.title ?? ""
        }
        return t("pages", menuState.activePage as any)
    })

    let isEditing = $derived(listEditingState.isEditing) // menuState.activePage === "list" && listEditingState.isEditing
    let moreMenuOpen = $state(false)
    let sortMenuOpen = $state(false)
    let sortListsMenuOpen = $state(false)

    let searchPlaceholder = $derived.by(() => {
        switch (menuState.activePage) {
            case "all_songs":
                return t("search", "placeholder_songs")
            case "folder":
                return t("search", "placeholder_lists")
            case "list":
                return t("search", "placeholder_songs")
            case "home":
            default:
                return t("search", "placeholder_all")
        }
    })

    let searchInputElement = $state<HTMLInputElement | null>(null)

    $effect(() => {
        if (searchState.isOpen && searchInputElement) {
            searchInputElement.focus()
        }
    })

    function clearSearch() {
        searchState.query = ""
        searchInputElement?.focus()
    }

    function dismissSearch() {
        if (searchState.query) clearSearch()
        else closeSearch()
    }

    // Active song context
    let activeSongContext = $derived(storage.songs && storage.lists ? getCurrentSong() : null)
    let currentSong = $derived(activeSongContext?.song ?? null)
    let activeProvider = $derived(integrationState.getActiveProvider())
    let isExternalFolder = $derived(menuState.activePage === "folder" && !!activeProvider && menuState.contentId === activeProvider.id)
    let isExternalList = $derived(menuState.activePage === "list" && !storage.getListById(menuState.contentId, storage.lists) && !!getPlanAsList(menuState.contentId))
    let isExternalSong = $derived(!storage.getSongById(currentSong?.id ?? null, storage.songs) && !!currentSong)

    let hasContent = $derived.by(() => {
        switch (menuState.activePage) {
            case "all_songs":
                return storage.songs.length > 0
            case "folder": {
                if (isExternalFolder) return true
                return storage.lists.some((l) => l.folder === menuState.contentId)
            }
            case "list": {
                const list = storage.getListById(menuState.contentId, storage.lists) || getPlanAsList(menuState.contentId)
                return (list?.songs?.length ?? 0) > 0
            }
            case "home":
                return storage.songs.length > 0 || storage.lists.length > 0 || storage.folders.length > 0 || !!activeProvider
            default:
                return true
        }
    })
</script>

{#if isFullscreenPage(menuState.activePage) || menuState.activePage === "landing" || autoScrollState.isActive}
    <!-- don't show any headers -->
{:else if searchState.isOpen}
    <header class="top-app-bar search-mode">
        <md-icon-button aria-label={searchState.query ? "Clear search" : t("common", "close")} onclick={dismissSearch}>
            <span class="material-symbols-outlined">close</span>
        </md-icon-button>

        <div class="search-input-container">
            <input
                bind:this={searchInputElement}
                type="text"
                class="search-input"
                placeholder={searchPlaceholder}
                bind:value={searchState.query}
                onkeydown={(e) => {
                    if (e.key === "Escape") {
                        dismissSearch()
                    }
                }}
            />
        </div>
    </header>
{:else}
    <header class="top-app-bar">
        <div class="top-bar-left">
            {#if menuState.activePage === "share_preview"}
                <md-icon-button
                    aria-label="Home"
                    onclick={() => {
                        clearSharePayload()
                        setActivePage("home")
                    }}
                >
                    <span class="material-symbols-outlined">home</span>
                </md-icon-button>
            {:else if isEditing}
                <md-icon-button aria-label={t("common", "cancel")} onclick={() => (listEditingState.isEditing = false)}>
                    <span class="material-symbols-outlined">close</span>
                </md-icon-button>
            {:else if menuState.activePage !== "home" && menuState.previousPages.length > 0}
                <md-icon-button aria-label="Go back" onclick={goBack}>
                    <span class="material-symbols-outlined">arrow_back</span>
                </md-icon-button>
            {:else}
                <img src="/icons/icon.png" alt="Chordo logo" class="top-bar-logo" draggable="false" />
            {/if}

            <h1 class="top-bar-title">
                {#if isEditing}
                    <span class="title-text">{t("common", "edit")}</span>
                {:else}
                    {#if headerPath}<span class="top-bar-path">{headerPath}</span>{/if}
                    <span class="title-text">{headerTitle}</span>
                {/if}
            </h1>
        </div>

        <div class="top-bar-actions">
            {#if isEditing}
                {#if listEditingState.onMoveSelected}
                    <md-icon-button aria-label="Move selected" onclick={() => listEditingState.onMoveSelected?.()}>
                        <span class="material-symbols-outlined">drive_file_move</span>
                    </md-icon-button>
                {/if}
                {#if listEditingState.onDuplicateSelected}
                    {@const isImport = listEditingState.duplicateActionType === "import"}
                    <md-icon-button aria-label={isImport ? t("common", "import") : "Duplicate selected"} title={isImport ? t("common", "import") : "Duplicate selected"} onclick={() => listEditingState.onDuplicateSelected?.()}>
                        <span class="material-symbols-outlined">{isImport ? "download" : "content_copy"}</span>
                    </md-icon-button>
                {/if}
                {#if listEditingState.onEditSelected}
                    <md-icon-button aria-label={listEditingState.editActionType === "rename" ? "Rename selected" : "Edit selected"} onclick={() => listEditingState.onEditSelected?.()}>
                        <span class="material-symbols-outlined">{listEditingState.editActionType === "rename" ? "drive_file_rename_outline" : "edit"}</span>
                    </md-icon-button>
                {/if}
                {#if listEditingState.onShareSelected}
                    <md-icon-button aria-label="Share selected" onclick={() => listEditingState.onShareSelected?.()}>
                        <span class="material-symbols-outlined">share</span>
                    </md-icon-button>
                {/if}
                {#if listEditingState.onDeleteSelected}
                    <md-icon-button aria-label="Delete selected" onclick={() => listEditingState.onDeleteSelected?.()}>
                        <span class="material-symbols-outlined" style="color: var(--md-sys-color-error, #ba1a1a);">delete</span>
                    </md-icon-button>
                {/if}
            {:else}
                {#if menuState.activePage === "song"}
                    {@const activePlaybackUrl = currentSong?.playbackUrl || currentSong?.spotify || currentSong?.getMetadata("playback") || currentSong?.getMetadata("spotify")}
                    {@const activePlaybackInfo = parsePlaybackUrl(activePlaybackUrl)}
                    {#if activePlaybackInfo && currentSong}
                        <md-icon-button aria-label={t("song_edit", "play")} title={t("song_edit", "play")} onclick={() => togglePlayback(currentSong.id)}>
                            {#if activePlaybackInfo.provider === "spotify"}
                                <svg width="22" height="22" viewBox="0 0 24 24" fill={playbackState.isOpen ? "#1DB954" : "currentColor"}>
                                    <path
                                        d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.494 17.307c-.216.353-.674.466-1.027.25-2.822-1.724-6.374-2.115-10.559-1.159-.404.093-.807-.16-.9-.564-.092-.404.161-.807.564-.9 4.582-1.047 8.514-.606 11.672 1.346.353.216.466.674.25 1.027zm1.465-3.262c-.272.441-.849.582-1.29.31-3.23-1.986-8.155-2.56-11.977-1.4-4.99.151-.989-.138-1.14-.637-.152-.499.138-.989.637-1.14 4.381-1.33 9.807-.687 13.46 1.577.441.272.582.849.31 1.29zm.126-3.41c-3.874-2.3-10.264-2.512-13.97-1.386-.595.181-1.226-.157-1.407-.752-.181-.595.157-1.226.752-1.407 4.257-1.293 11.31-1.045 15.772 1.603.535.318.708 1.01.39 1.545-.318.535-1.01.708-1.545.39z"
                                    />
                                </svg>
                            {:else if activePlaybackInfo.provider === "youtube"}
                                <svg width="22" height="22" viewBox="0 0 24 24" fill={playbackState.isOpen ? "#FF0000" : "currentColor"}>
                                    <path
                                        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
                                    />
                                </svg>
                            {:else}
                                <span class="material-symbols-outlined" style={playbackState.isOpen ? "color: var(--md-sys-color-primary, #6750a4);" : ""}>play_circle</span>
                            {/if}
                        </md-icon-button>
                    {/if}

                    <MetronomeButton />
                    <TransposeButton />

                    {#if !isExternalSong}
                        <md-icon-button
                            aria-label="Edit"
                            disabled={!currentSong}
                            onclick={() => {
                                if (!currentSong) return
                                setActivePage("song_edit", currentSong.id, currentSong.name)
                            }}
                        >
                            <span class="material-symbols-outlined">edit</span>
                        </md-icon-button>
                    {/if}
                {:else if (menuState.activePage === "home" || menuState.activePage === "all_songs" || menuState.activePage === "folder" || menuState.activePage === "list") && hasContent}
                    <md-icon-button aria-label="Search" onclick={openSearch}>
                        <span class="material-symbols-outlined">search</span>
                    </md-icon-button>

                    {#if menuState.activePage === "all_songs"}
                        {@const sortOptions = [
                            { id: "artist_asc", label: t("sort", "artist_asc") },
                            { id: "artist_desc", label: t("sort", "artist_desc") },
                            { id: "title_asc", label: t("sort", "title_asc") },
                            { id: "title_desc", label: t("sort", "title_desc") },
                            { id: "date_desc", label: t("sort", "date_desc") },
                            { id: "date_asc", label: t("sort", "date_asc") }
                        ] as const}
                        <div class="more-menu-wrapper">
                            <md-icon-button id="sort-songs-btn" aria-label={t("sort", "sort_by")} title={t("sort", "sort_by")} onclick={() => (sortMenuOpen = !sortMenuOpen)}>
                                <span class="material-symbols-outlined">sort</span>
                            </md-icon-button>

                            <md-menu id="sort-songs-menu" anchor="sort-songs-btn" open={sortMenuOpen} onclosed={() => (sortMenuOpen = false)} quick>
                                {#each sortOptions as opt}
                                    {@const isSelected = songSortState.sortBy === opt.id}
                                    <md-menu-item
                                        selected={isSelected}
                                        class:selected={isSelected}
                                        onclick={() => {
                                            setSongSort(opt.id)
                                            sortMenuOpen = false
                                        }}
                                    >
                                        <div slot="headline" class:selected-headline={isSelected}>{opt.label}</div>
                                        {#if isSelected}
                                            <span class="material-symbols-outlined" slot="end" style="color: var(--md-sys-color-primary);">check</span>
                                        {/if}
                                    </md-menu-item>
                                {/each}
                            </md-menu>
                        </div>
                    {:else if menuState.activePage === "folder"}
                        {@const listSortOptions = [
                            { id: "date_desc", label: t("sort", "date_desc") },
                            { id: "date_asc", label: t("sort", "date_asc") },
                            { id: "title_asc", label: t("sort", "title_asc") },
                            { id: "title_desc", label: t("sort", "title_desc") }
                        ] as const}
                        <div class="more-menu-wrapper">
                            <md-icon-button id="sort-lists-btn" aria-label={t("sort", "sort_by")} title={t("sort", "sort_by")} onclick={() => (sortListsMenuOpen = !sortListsMenuOpen)}>
                                <span class="material-symbols-outlined">sort</span>
                            </md-icon-button>

                            <md-menu id="sort-lists-menu" anchor="sort-lists-btn" open={sortListsMenuOpen} onclosed={() => (sortListsMenuOpen = false)} quick>
                                {#each listSortOptions as opt}
                                    {@const isSelected = listSortState.sortBy === opt.id}
                                    <md-menu-item
                                        selected={isSelected}
                                        class:selected={isSelected}
                                        onclick={() => {
                                            setListSort(opt.id)
                                            sortListsMenuOpen = false
                                        }}
                                    >
                                        <div slot="headline" class:selected-headline={isSelected}>{opt.label}</div>
                                        {#if isSelected}
                                            <span class="material-symbols-outlined" slot="end" style="color: var(--md-sys-color-primary);">check</span>
                                        {/if}
                                    </md-menu-item>
                                {/each}
                            </md-menu>
                        </div>
                    {/if}

                    {#if menuState.activePage === "list" || menuState.activePage === "all_songs"}
                        {@const viewScope = menuState.activePage === "list" ? "list" : "songs"}
                        {@const isGrid = listViewState[viewScope] === "grid"}
                        <md-icon-button
                            aria-label={isGrid ? t("common", "view_list") : t("common", "view_grid")}
                            title={isGrid ? t("common", "view_list") : t("common", "view_grid")}
                            onclick={() => {
                                const nextMode = isGrid ? "list" : "grid"
                                setListView(viewScope, nextMode)
                                if (viewScope === "songs" && !menuState.contentId) {
                                    if (nextMode === "grid" && songSortState.sortBy === "artist_asc") {
                                        setSongSort("title_asc")
                                    } else if (nextMode === "list" && songSortState.sortBy === "title_asc") {
                                        setSongSort("artist_asc")
                                    }
                                }
                            }}
                        >
                            <span class="material-symbols-outlined">{isGrid ? "view_list" : "grid_view"}</span>
                        </md-icon-button>
                    {/if}
                {/if}

                {@const activeFolder = menuState.activePage === "folder" ? storage.getFolderById(menuState.contentId) : null}
                {#if menuState.activePage !== "share_preview" && menuState.activePage !== "song_edit" && !(menuState.activePage === "folder" && activeFolder?.type === "shared") && !isExternalList}
                    <div class="more-menu-wrapper">
                        <md-icon-button id="more-options-btn" aria-label={t("menu", "more_options")} onclick={() => (moreMenuOpen = !moreMenuOpen)}>
                            <span class="material-symbols-outlined">more_vert</span>
                        </md-icon-button>

                        <md-menu id="more-options-menu" anchor="more-options-btn" open={moreMenuOpen} onclosed={() => (moreMenuOpen = false)} quick>
                            {#if menuState.activePage === "all_songs"}
                                <md-menu-item
                                    onclick={() => {
                                        moreMenuOpen = false
                                        setActivePopup("import_song")
                                    }}
                                >
                                    <span class="material-symbols-outlined" slot="start">upload</span>
                                    <div slot="headline">{t("menu", "import_song")}</div>
                                </md-menu-item>
                            {:else if menuState.activePage === "home"}
                                <md-menu-item
                                    onclick={() => {
                                        moreMenuOpen = false
                                        setActivePopup("settings")
                                    }}
                                >
                                    <span class="material-symbols-outlined" slot="start">settings</span>
                                    <div slot="headline">{t("menu", "settings")}</div>
                                </md-menu-item>
                                <md-menu-item
                                    onclick={() => {
                                        moreMenuOpen = false
                                        setActivePopup("about")
                                    }}
                                >
                                    <span class="material-symbols-outlined" slot="start">info</span>
                                    <div slot="headline">{t("menu", "about")}</div>
                                </md-menu-item>
                            {:else if menuState.activePage === "song"}
                                {#if activeSongContext?.list}
                                    <md-menu-item
                                        onclick={() => {
                                            moreMenuOpen = false
                                            startAutoScroll()
                                        }}
                                    >
                                        <span class="material-symbols-outlined" slot="start">south</span>
                                        <div slot="headline">{t("menu", "auto_scroll")}</div>
                                    </md-menu-item>
                                {/if}

                                {#if currentSong}
                                    <md-menu-item
                                        onclick={() => {
                                            moreMenuOpen = false
                                            setActivePopup("share_song")
                                        }}
                                    >
                                        <span class="material-symbols-outlined" slot="start">share</span>
                                        <div slot="headline">{t("menu", "share_song")}</div>
                                    </md-menu-item>
                                {/if}

                                <md-menu-item
                                    onclick={() => {
                                        moreMenuOpen = false
                                        setActivePopup("settings")
                                    }}
                                >
                                    <span class="material-symbols-outlined" slot="start">tune</span>
                                    <div slot="headline">{t("song_fullscreen", "settings_title")}</div>
                                </md-menu-item>
                            {:else if menuState.activePage === "list"}
                                {@const currentList = storage.getListById(menuState.contentId)}
                                {#if currentList}
                                    <md-menu-item
                                        onclick={() => {
                                            moreMenuOpen = false
                                            setActivePopup("share_list")
                                        }}
                                    >
                                        <span class="material-symbols-outlined" slot="start">share</span>
                                        <div slot="headline">{t("menu", "share_list")}</div>
                                    </md-menu-item>
                                {/if}
                            {:else if menuState.activePage === "folder"}
                                {@const currentFolder = storage.getFolderById(menuState.contentId)}
                                {#if isExternalFolder}
                                    <md-menu-item
                                        onclick={() => {
                                            moreMenuOpen = false
                                            integrationState.syncPlans()
                                        }}
                                    >
                                        <span class="material-symbols-outlined" slot="start">refresh</span>
                                        <div slot="headline">{t("common", "refresh")}</div>
                                    </md-menu-item>
                                {:else if currentFolder && currentFolder.type !== "shared"}
                                    <md-menu-item
                                        onclick={() => {
                                            moreMenuOpen = false
                                            setActivePopup("import_list")
                                        }}
                                    >
                                        <span class="material-symbols-outlined" slot="start">upload</span>
                                        <div slot="headline">{t("menu", "import_list")}</div>
                                    </md-menu-item>
                                {/if}
                            {/if}
                        </md-menu>
                    </div>
                {/if}
            {/if}
        </div>
    </header>
{/if}

<style>
    .top-app-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;

        height: 64px;
        min-height: 64px;

        padding: 0 16px;

        z-index: 10;

        user-select: none;
        color: var(--md-sys-color-on-primary-container);
        --md-icon-button-icon-color: var(--md-sys-color-on-primary-container);
    }

    .top-app-bar :global(md-icon-button) {
        color: var(--md-sys-color-on-primary-container);
    }

    .top-bar-left {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1;
        min-width: 0;
        overflow: hidden;
    }

    .top-bar-logo {
        width: 36px;
        height: 36px;
        margin-left: 4px;
        object-fit: contain;
        flex-shrink: 0;
        user-select: none;
        -webkit-user-drag: none;
        animation: logo-fade-in 0.25s ease-out;
    }

    @keyframes logo-fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    .top-bar-title {
        font-size: 1.2rem;
        font-weight: 500;
        letter-spacing: 0.15px;
        color: var(--md-sys-color-on-primary-container);
        display: flex;
        align-items: baseline;
        flex: 1;
        min-width: 0;
        overflow: hidden;
        margin: 0;
    }

    .top-bar-path {
        font-size: 0.75em;
        opacity: 0.7;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex-shrink: 1;
        min-width: 0;
        margin-right: 4px;
    }

    .title-text {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
        flex-shrink: 1;
    }

    .top-bar-actions {
        display: flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
    }

    @media (max-width: 480px) {
        .top-app-bar {
            padding: 0 8px;
        }

        .top-bar-left {
            gap: 4px;
        }

        .top-bar-title {
            font-size: 1.05rem;
        }

        .top-bar-path {
            display: none;
        }
    }

    .more-menu-wrapper {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    md-menu {
        min-width: 180px;
    }

    md-menu-item {
        white-space: nowrap;
    }

    md-menu-item.selected {
        background-color: var(--md-sys-color-secondary-container, rgba(0, 0, 0, 0.08));
    }

    .selected-headline {
        font-weight: 600;
        color: var(--md-sys-color-primary);
    }

    /* search */

    .top-app-bar.search-mode {
        gap: 8px;
    }

    .search-input-container {
        flex: 1;
        display: flex;
        align-items: center;
        min-width: 0;
    }

    .search-input {
        flex: 1;
        min-width: 0;
        width: 100%;
        height: 40px;
        background: transparent;
        border: none;
        outline: none;
        font-size: 1.1rem;
        font-family: inherit;
        color: var(--md-sys-color-on-primary-container, #002020);
    }

    .search-input::placeholder {
        color: var(--md-sys-color-on-primary-container, #002020);
        opacity: 0.6;
    }
</style>
