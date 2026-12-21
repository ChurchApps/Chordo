<script lang="ts">
    import { createRafScheduler } from "$lib/utils/common"
    import { getPaginationCacheKey, restoreCachedPages, setCachedPages } from "$lib/caching/paginationCache"
    import { isVirtualKeyboardOpen } from "$lib/utils/viewport"
    import { onMount } from "svelte"

    interface Props {
        pageIndex?: number | null
        background?: string
        chordColor?: string
        padding?: number
        fontScale?: number
        headerText?: string
        ignoreResizeHeight?: boolean
        onPaginate?: () => void
        children?: any
    }

    let {
        pageIndex = null,
        background = "white",
        chordColor = undefined,
        padding = 20, // mm
        fontScale = undefined,
        headerText = "",
        ignoreResizeHeight = false,
        onPaginate = undefined,
        children
    }: Props = $props()

    // A4 aspect ratio is 210mm / 297mm
    const ASPECT_RATIO = 210 / 297

    let containerEl: HTMLElement
    let sourceEl: HTMLElement
    let pagesContainerEl: HTMLElement

    let isPaginating = false
    let lastWidth = 0
    let lastHeight = 0

    const { schedule: schedulePaginate, scheduleDebounced: scheduleDebouncedPaginate, cancel: cancelPaginate } = createRafScheduler(() => paginate())

    /**
     * Measures slotted DOM elements and distributes them across A-paper page containers.
     * Handles vertical overflow, CSS multi-column horizontal overflow, and recursive container splitting.
     */
    function paginate() {
        if (!sourceEl || !pagesContainerEl || !containerEl) return
        if (isPaginating) return
        isPaginating = true

        try {
            if (!sourceEl || !pagesContainerEl || !containerEl) return

            const nodes = Array.from(sourceEl.childNodes)
            if (nodes.length === 0) return

            // Check pagination cache (keyed by rendered source HTML + layout parameters + container size)
            const containerWidth = containerEl.clientWidth
            const containerHeight = containerEl.clientHeight
            const canUseCache = Math.round(containerWidth) > 0
            const cacheKey = canUseCache
                ? getPaginationCacheKey(containerWidth, containerHeight, padding, fontScale, headerText, pageIndex, sourceEl.innerHTML)
                : ""

            if (canUseCache && restoreCachedPages(cacheKey, pagesContainerEl)) {
                onPaginate?.()
                return
            }

            // Clear previously generated pages
            pagesContainerEl.innerHTML = ""

            // Helper: Constructs a new page shell
            const createPage = (pageNum: number) => {
                const page = document.createElement("div")
                page.className = "paper-page"
                page.setAttribute("data-page", pageNum.toString())
                page.style.aspectRatio = `${ASPECT_RATIO}`
                page.style.setProperty("--paper-padding", `${padding}mm`)

                // Top Center Header (not on first page)
                if (headerText && pageNum > 1) {
                    const header = document.createElement("div")
                    header.className = "page-header"
                    header.textContent = headerText
                    page.appendChild(header)
                }

                const content = document.createElement("div")
                content.className = "page-content"
                page.appendChild(content)

                const footer = document.createElement("div")
                footer.className = "page-number"
                footer.setAttribute("data-page", pageNum.toString())
                page.appendChild(footer)

                return { page, content }
            }

            let currentPageNum = 1
            let { page: currentPage, content: currentContent } = createPage(currentPageNum)
            pagesContainerEl.appendChild(currentPage)

            const isOverflowing = (container: HTMLElement): boolean =>
                container.scrollHeight > container.clientHeight + 1 ||
                container.scrollWidth > container.clientWidth + Math.max(40, container.clientWidth * 0.2)

            const setSingleColumn = (el: HTMLElement, enabled: boolean) => {
                el.style.columnCount = enabled ? "1" : ""
                el.classList.toggle("single-column", enabled)
            }

            // FAST PATH: Try cloning all non-empty root nodes into page 1 at once
            let hasAppended = false
            for (const node of nodes) {
                if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) continue
                currentContent.appendChild(node.cloneNode(true))
                hasAppended = true
            }

            const fitsOnSinglePage = () => {
                if (!hasAppended) return false
                if (!isOverflowing(currentContent)) return true

                const chordProEl = currentContent.querySelector<HTMLElement>(".chordpro-container")
                if (!chordProEl) return false

                // Try single-column layout first (narrow 2-column wrapping can push a 1-page song over)
                setSingleColumn(chordProEl, true)
                if (!isOverflowing(currentContent)) return true

                // Fall back to multi-column while allowing sections to break across columns
                setSingleColumn(chordProEl, false)
                chordProEl.classList.add("allow-section-break")
                return !isOverflowing(currentContent)
            }

            if (!fitsOnSinglePage()) {
                // Multi-page or overflowing content: clear page 1 and split child elements
                currentContent.innerHTML = ""

                /**
                 * Recursively appends nodes to the page. If a container element overflows,
                 * it shallow-clones the container onto the current page and splits its children across pages.
                 */
                const appendNodeWithSplitting = (node: Node, targetContainer: HTMLElement) => {
                    // Ignore empty whitespace text nodes between HTML tags
                    if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) {
                        return
                    }

                    const clone = node.cloneNode(true) as HTMLElement
                    targetContainer.appendChild(clone)

                    // If it fits within page bounds, finish
                    if (!isOverflowing(currentContent)) {
                        return
                    }

                    // Overflow detected: remove deep clone
                    targetContainer.removeChild(clone)

                    // If the node is a container element with children (e.g. .chordpro-container or a wrapper div),
                    // shallow-clone its outer structure and split its child elements individually.
                    if (node.nodeType === Node.ELEMENT_NODE && node.childNodes.length > 0) {
                        let currentShell = node.cloneNode(false) as HTMLElement
                        targetContainer.appendChild(currentShell)

                        for (const childNode of Array.from(node.childNodes)) {
                            if (childNode.nodeType === Node.TEXT_NODE && !childNode.textContent?.trim()) {
                                continue
                            }

                            const childClone = childNode.cloneNode(true) as HTMLElement
                            currentShell.appendChild(childClone)

                            if (isOverflowing(currentContent)) {
                                // If the shell already contains previous children on this page, move this child to a new page
                                if (currentShell.childNodes.length > 1) {
                                    currentShell.removeChild(childClone)

                                    // Create new page
                                    currentPageNum++
                                    const nextPage = createPage(currentPageNum)
                                    currentPage = nextPage.page
                                    currentContent = nextPage.content
                                    pagesContainerEl.appendChild(currentPage)

                                    // Re-create the container shell on the new page
                                    currentShell = node.cloneNode(false) as HTMLElement
                                    currentContent.appendChild(currentShell)

                                    // Recursively add the child node to the new page container
                                    appendNodeWithSplitting(childNode, currentShell)
                                } else {
                                    // First child in shell overflows. Move whole shell to new page if current page isn't empty.
                                    if (targetContainer.childNodes.length > 1) {
                                        targetContainer.removeChild(currentShell)

                                        currentPageNum++
                                        const nextPage = createPage(currentPageNum)
                                        currentPage = nextPage.page
                                        currentContent = nextPage.content
                                        pagesContainerEl.appendChild(currentPage)

                                        currentShell = node.cloneNode(false) as HTMLElement
                                        currentContent.appendChild(currentShell)

                                        appendNodeWithSplitting(childNode, currentShell)
                                    } else {
                                        // Node naturally exceeds a single page height on its own; leave to prevent infinite loops
                                    }
                                }
                            }
                        }
                    } else {
                        // Leaf element (single line, image, text) overflowed; spin up a new page and append
                        currentPageNum++
                        const nextPage = createPage(currentPageNum)
                        currentPage = nextPage.page
                        currentContent = nextPage.content
                        pagesContainerEl.appendChild(currentPage)

                        currentContent.appendChild(clone)
                    }
                }

                // Run pagination across all root nodes in the slot
                for (const node of nodes) {
                    appendNodeWithSplitting(node, currentContent)
                }
            }

            // If a page only has content in the first column, switch it to single-column layout so lines don't break
            const chordProContainers = pagesContainerEl.querySelectorAll<HTMLElement>(".chordpro-container")
            const singleColumnTargets: HTMLElement[] = []
            chordProContainers.forEach((chordProEl) => {
                if (chordProEl.classList.contains("single-column")) return
                const containerWidth = chordProEl.clientWidth
                if (containerWidth <= 0) return

                const lines = chordProEl.querySelectorAll<HTMLElement>(".line, .chordpro-section")
                const hasSecondColumn = Array.from(lines).some((el) => el.offsetLeft > containerWidth * 0.4)

                if (!hasSecondColumn) {
                    singleColumnTargets.push(chordProEl)
                }
            })
            singleColumnTargets.forEach((chordProEl) => setSingleColumn(chordProEl, true))

            // Update "Page X / Y" footers
            const pageNumbers = pagesContainerEl.querySelectorAll(".page-number")
            pageNumbers.forEach((el) => {
                const num = parseInt(el.getAttribute("data-page") || "1", 10)
                el.textContent = `${num} / ${currentPageNum}`
                if (currentPageNum > 1 && num < currentPageNum) el.classList.add("has-next-page")
                else el.classList.remove("has-next-page")
            })

            // If a specific page index was requested (0-based), display only that page
            if (typeof pageIndex === "number" && pageIndex >= 0 && pageIndex < currentPageNum) {
                const targetPageNum = (pageIndex + 1).toString()
                const requested = pagesContainerEl.querySelector(`.paper-page[data-page="${targetPageNum}"]`) as HTMLElement | null
                if (requested) {
                    pagesContainerEl.innerHTML = ""
                    pagesContainerEl.appendChild(requested.cloneNode(true) as HTMLElement)
                }
            }

            if (canUseCache) {
                setCachedPages(cacheKey, pagesContainerEl)
            }

            onPaginate?.()
        } finally {
            isPaginating = false
        }
    }

    let prevPadding: number | undefined
    let prevHeader: string | undefined
    let prevPageIndex: number | null | undefined
    let prevFontScale: number | undefined

    $effect(() => {
        if (padding !== prevPadding || headerText !== prevHeader || pageIndex !== prevPageIndex || fontScale !== prevFontScale) {
            const isInitial = prevPadding === undefined && prevHeader === undefined && prevPageIndex === undefined && prevFontScale === undefined
            prevPadding = padding
            prevHeader = headerText
            prevPageIndex = pageIndex
            prevFontScale = fontScale
            if (!isInitial) {
                schedulePaginate()
            }
        }
    })

    onMount(() => {
        // Initialize last dimensions so the initial ResizeObserver event doesn't trigger a duplicate pagination pass
        if (containerEl) {
            lastWidth = containerEl.clientWidth
            lastHeight = containerEl.clientHeight
        }

        const resizeObserver = new ResizeObserver((entries) => {
            const entry = entries[0]
            if (entry) {
                const { width, height } = entry.contentRect

                // When on-screen virtual keyboard is open, skip repagination
                if (isVirtualKeyboardOpen()) return

                const widthUnchanged = Math.abs(width - lastWidth) < 1
                const heightUnchanged = Math.abs(height - lastHeight) < 1
                lastWidth = width
                lastHeight = height
                if (widthUnchanged && heightUnchanged) return
            }
            // Debounce resize recalculations during continuous window dragging
            scheduleDebouncedPaginate(120)
        })
        if (containerEl) resizeObserver.observe(containerEl)

        // Re-paginate when inner DOM or slotted content mutates
        const mutationObserver = new MutationObserver(() => schedulePaginate())
        if (sourceEl) {
            mutationObserver.observe(sourceEl, {
                childList: true,
                subtree: true,
                characterData: true
            })
        }

        // Trigger pagination when embedded images complete loading
        const handleImageLoad = () => schedulePaginate()
        sourceEl?.addEventListener("load", handleImageLoad, true)

        paginate()

        return () => {
            cancelPaginate()
            resizeObserver.disconnect()
            mutationObserver.disconnect()
            sourceEl?.removeEventListener("load", handleImageLoad, true)
            if (pagesContainerEl) pagesContainerEl.innerHTML = ""
        }
    })

    let isDarkBackground = $derived.by(() => {
        if (!background) return false
        const bg = background.toLowerCase().trim()
        if (bg === "black" || bg === "#000000" || bg === "#000" || bg === "#222222" || bg === "#1e1e1e" || bg === "#242424") return true
        if (bg.startsWith("#") && bg.length === 7) {
            const r = parseInt(bg.slice(1, 3), 16)
            const g = parseInt(bg.slice(3, 5), 16)
            const b = parseInt(bg.slice(5, 7), 16)
            const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
            return luma < 128
        }
        return false
    })
</script>

<div class="paper-viewer" class:dark-paper={isDarkBackground} bind:this={containerEl} style="--background: {background}; --paper-text-color: {isDarkBackground ? '#e6e1e5' : '#111111'};{chordColor ? ` --chord-color: ${chordColor};` : ''}">
    <!-- Offscreen Slot Container (used for layout reference & reading DOM nodes) -->
    <div class="source-container" bind:this={sourceEl}>
        {@render children()}
    </div>

    <!-- Paginated DOM Container -->
    <div class="pages-stack" bind:this={pagesContainerEl}></div>
</div>

<style>
    .paper-viewer {
        width: 100%;
        position: relative;
        box-sizing: border-box;

        user-select: none;
    }

    :global(.page-header) {
        position: absolute;
        top: 18px;
        left: 50%;
        transform: translateX(-50%);

        color: inherit;
        font-size: 0.8rem;
        opacity: 0.4;

        z-index: 1;
    }

    /* Keep source hidden offscreen while ensuring image/CSS layouts calculate */
    .source-container {
        position: absolute;
        top: -9999px;
        left: -9999px;
        width: 100%;
        visibility: hidden;
        pointer-events: none;
    }

    .pages-stack {
        display: flex;
        flex-direction: column;
        gap: 2rem;
        width: 100%;
    }

    :global(.paper-page) {
        width: 100%;
        padding: var(--paper-padding, 20mm);
        background: var(--background, white);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        border-radius: 2px;
        box-sizing: border-box;
        position: relative;
        overflow: hidden;
        color: var(--paper-text-color, #111111);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
    }

    @media (max-width: 600px) {
        :global(.paper-page) {
            padding: min(var(--paper-padding, 20mm), 6mm) !important;
        }
    }

    :global(.page-content) {
        height: 100%;
        overflow: visible;
        box-sizing: border-box;
    }

    :global(.page-content > *:first-child) {
        margin-top: 0;
    }

    :global(.page-content img) {
        max-width: 100%;
        height: auto;
    }

    :global(.paper-page .image-song-container) {
        height: 100%;
        gap: 0;
    }

    :global(.paper-page .image-page) {
        height: 100%;
    }

    :global(.paper-page .image-page img) {
        max-height: 100%;
        object-fit: contain;
    }

    :global(.page-number) {
        position: absolute;
        bottom: 8mm;
        right: 12mm;
        font-size: 0.8rem;
        color: var(--paper-text-color, #888888);
        opacity: 0.35;
        font-family: system-ui, sans-serif;
        font-weight: 500;
        transition:
            opacity 0.2s,
            font-size 0.2s;
    }

    :global(.page-number.has-next-page) {
        opacity: 0.95;
        font-weight: 700;
        color: var(--paper-text-color, #111111);
    }

    @media print {
        :global(body) {
            background: white;
        }

        .pages-stack {
            gap: 0;
        }

        :global(.paper-page) {
            box-shadow: none;
            page-break-after: always;
            break-after: page;
            height: 100vh;
            width: 100vw;
        }

        :global(.page-number) {
            display: none;
        }
    }
</style>
