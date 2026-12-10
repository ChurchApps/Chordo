export type ListViewMode = "list" | "grid"
export type ViewScope = "list" | "songs"

const STORAGE_KEYS: Record<ViewScope, string> = {
    list: "chordo_list_view",
    songs: "chordo_songs_view"
}

function getInitialView(scope: ViewScope): ListViewMode {
    try {
        if (typeof localStorage !== "undefined") {
            const saved = localStorage.getItem(STORAGE_KEYS[scope]) as ListViewMode
            if (saved === "list" || saved === "grid") return saved
        }
    } catch {
        // ignore localStorage errors
    }
    return "list"
}

export const listViewState = $state<Record<ViewScope, ListViewMode>>({
    list: getInitialView("list"),
    songs: getInitialView("songs")
})

export function setListView(scope: ViewScope, mode: ListViewMode): void {
    listViewState[scope] = mode
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(STORAGE_KEYS[scope], mode)
        }
    } catch {
        // ignore localStorage errors
    }
}
