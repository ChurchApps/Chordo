<script lang="ts">
    import { handleOAuthCallback } from "$lib/integrations/oauthCallback"
    import { extractSharePayloadFromUrl, resolveSharePayload } from "$lib/share/share"
    import { setSharePayload } from "$lib/share/share.svelte"
    import { menuState, setActivePage } from "$lib/state/menu.svelte"
    import { getTheme, SUPPORTED_THEMES } from "$lib/state/theme.svelte"
    import { initDocumentTitle } from "$lib/state/title.svelte"
    import { showToast } from "$lib/state/toast.svelte"
    import storage from "$lib/storage/StorageManager.svelte"
    import { initDialogKeyboardCentering } from "$lib/utils/viewport"
    import "@material/web/button/filled-button.js"
    import "@material/web/button/outlined-button.js"
    import "@material/web/button/text-button.js"
    import "@material/web/checkbox/checkbox.js"
    import "@material/web/dialog/dialog.js"
    import "@material/web/elevation/elevation.js"
    import "@material/web/fab/fab.js"
    import "@material/web/icon/icon.js"
    import "@material/web/iconbutton/icon-button.js"
    import "@material/web/list/list-item.js"
    import "@material/web/list/list.js"
    import "@material/web/menu/menu-item.js"
    import "@material/web/menu/menu.js"
    import "@material/web/textfield/outlined-text-field.js"
    import { onMount } from "svelte"
    import Toast from "./components/common/Toast.svelte"
    import Header from "./components/header/Header.svelte"
    import IosInstallPrompt from "./components/header/IosInstallPrompt.svelte"
    import PwaReloadPrompt from "./components/header/PwaReloadPrompt.svelte"
    import Page from "./components/pages/Page.svelte"
    import PlaybackBar from "./components/playback/PlaybackBar.svelte"
    import Popup from "./components/popups/Popup.svelte"

    initDocumentTitle()

    $effect(() => {
        const meta = document.querySelector('meta[name="theme-color"]')
        if (!meta) return
        const color = menuState.activePage === "landing" ? "#140d09" : SUPPORTED_THEMES.find((t) => t.id === getTheme())?.background
        if (color) meta.setAttribute("content", color)
    })

    $effect(() => {
        const viewport = document.querySelector('meta[name="viewport"]')
        if (!viewport) return
        const base = "width=device-width, initial-scale=1.0"
        const suffix = "viewport-fit=cover, interactive-widget=resizes-content"
        viewport.setAttribute(
            "content",
            menuState.activePage === "landing"
                ? `${base}, ${suffix}`
                : `${base}, maximum-scale=1.0, user-scalable=no, ${suffix}`
        )
    })

    async function handleIncomingShare() {
        if (typeof window === "undefined") return
        const rawPayload = extractSharePayloadFromUrl()
        if (rawPayload) {
            const decoded = await resolveSharePayload(rawPayload)
            if (decoded) {
                setSharePayload(decoded, rawPayload)
                const title = decoded.type === "list" ? decoded.list.name : decoded.song.name
                setActivePage("share_preview", null, title, "replace")
            } else {
                showToast("Could not load shared content! The link might have expired.", "error", 5000)
            }
        }
    }

    let hasInitializedLanding = $state(false)
    $effect(() => {
        if (!hasInitializedLanding && storage.isLoaded()) {
            if (!storage.hasContent() && menuState.activePage === "home" && !extractSharePayloadFromUrl()) {
                setActivePage("landing", null, null, "replace")
            }
            setTimeout(() => (hasInitializedLanding = true), 10)
        }
    })

    onMount(() => {
        handleIncomingShare()
        handleOAuthCallback()
        window.addEventListener("hashchange", handleIncomingShare)
        window.addEventListener("popstate", handleIncomingShare)
        const cleanupKeyboard = initDialogKeyboardCentering()

        return () => {
            window.removeEventListener("hashchange", handleIncomingShare)
            window.removeEventListener("popstate", handleIncomingShare)
            if (cleanupKeyboard) cleanupKeyboard()
        }
    })
</script>

<!-- Material 3 Style -->
<div class="app-layout">
    {#if hasInitializedLanding || menuState.activePage !== "home"}
        <Header />

        <Page />
    {/if}

    <PlaybackBar />

    <Popup />

    {#if menuState.activePage !== "landing"}
        <PwaReloadPrompt />
        <IosInstallPrompt />
    {/if}

    <Toast />
</div>

<style>
    .app-layout {
        position: relative;

        display: flex;
        flex-direction: column;

        height: 100vh;
        height: 100dvh;
        overflow: hidden;
        overscroll-behavior: none;
        overscroll-behavior-y: none;

        background-color: var(--md-sys-color-primary-background);
        color: var(--md-sys-color-on-primary-container);
    }
</style>
