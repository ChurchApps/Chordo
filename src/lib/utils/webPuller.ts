import { extractAndCleanSongMetadata, isChordLine } from "../chords/chordproConverter"
import { extractBaseKey } from "../chords/transpose"
import { processPdfData } from "./pdf"

export interface PulledSongResult {
    content: string
    imageUrls?: string[]
    title?: string
    artist?: string
    key?: string
    tempo?: string
    timeSignature?: string
    album?: string
    year?: string
    copyright?: string
    composer?: string
}

/**
 * Dynamic HTML Entity Unescaper.
 * In browser environments, leverages standard DOM APIs (DOMParser/textarea) to dynamically decode all W3C HTML5 entities.
 * In non-DOM environments, decodes all decimal and hexadecimal numeric entities plus core XML entities.
 */
export function decodeHtmlEntities(str: string): string {
    if (!str) return ""

    // 1. In browser environment: use DOMParser / textarea to decode all standard HTML entities dynamically
    if (typeof document !== "undefined") {
        const txt = document.createElement("textarea")
        txt.innerHTML = str
        return txt.value
    }

    if (typeof DOMParser !== "undefined") {
        try {
            const parser = new DOMParser()
            const doc = parser.parseFromString(str, "text/html")
            return doc.body.textContent || ""
        } catch {}
    }

    // 2. Non-DOM fallback: dynamic numeric entity decoding + core XML entities
    return str
        .replace(/&#(\d+);/g, (_, dec) => {
            try {
                return String.fromCodePoint(parseInt(dec, 10))
            } catch {
                return _
            }
        })
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
            try {
                return String.fromCodePoint(parseInt(hex, 16))
            } catch {
                return _
            }
        })
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#039;|&#39;|&apos;/g, "'")
        .replace(/\xa0|&nbsp;/g, " ")
}

function getRawProxyUrls(targetUrl: string): string[] {
    return [
        `https://corsproxy.org/?url=${encodeURIComponent(targetUrl)}`,
        `https://cors.eu.org/${targetUrl}`,
        `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`,
        `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
        `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`
    ]
}

function isBlockedOrChallengePage(html: string): boolean {
    if (!html || !html.trim()) return true
    if (
        html.includes("Server-side requests are not allowed") ||
        html.includes("Oops... Request Timeout") ||
        html.includes("403 Forbidden") ||
        html.includes("Access Denied") ||
        html.includes("Just a moment...") ||
        html.includes("Attention Required! | Cloudflare") ||
        html.includes("cf-browser-verification") ||
        html.includes("challenge-platform") ||
        html.includes("Checking your browser")
    ) {
        return true
    }
    return false
}

/**
 * Multi-layer HTTP client with CORS proxy fallback.
 */
async function fetchHtml(url: string): Promise<string> {
    let targetUrl = url.trim()
    if (!/^https?:\/\//i.test(targetUrl)) {
        targetUrl = "https://" + targetUrl
    }

    const headers: Record<string, string> = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    }

    let sawBlocked = false

    // 1. If target is a static text file or known open CDN, try direct fetch first
    const isDirectCdnOrFile = /\.(?:txt|chordpro|chpro)\b/i.test(targetUrl) || /cdn\.prod\.website-files\.com|raw\.githubusercontent\.com|gist\.githubusercontent\.com/i.test(targetUrl)
    if (isDirectCdnOrFile) {
        try {
            const res = await fetch(targetUrl, { signal: AbortSignal.timeout(4000) })
            if (res.ok) {
                const text = await res.text()
                if (text.trim()) return text
            }
        } catch {}
    }

    // 2. In browser, use first-party proxy endpoint (Cloudflare Worker; absent in Vite dev, falls through)
    if (typeof window !== "undefined") {
        try {
            const firstPartyProxyUrl = `/api/proxy?url=${encodeURIComponent(targetUrl)}`
            const res = await fetch(firstPartyProxyUrl, { signal: AbortSignal.timeout(8000) })
            if (res.ok) {
                const html = await res.text()
                if (html.trim() && !html.startsWith("Proxy error:")) {
                    if (!isBlockedOrChallengePage(html)) return html
                    sawBlocked = true
                }
            } else if (res.status === 403 || res.status === 429 || res.status === 503) {
                sawBlocked = true
            }
        } catch {}
    }

    // 3. In Node / non-browser environments, try direct fetch
    if (typeof window === "undefined") {
        try {
            const res = await fetch(targetUrl, { headers, signal: AbortSignal.timeout(6000) })
            if (res.ok) {
                const html = await res.text()
                if (html.trim()) return html
            }
        } catch {}
    }

    // 4. Fallback public CORS proxies (prioritized by reliability)
    for (const proxyUrl of getRawProxyUrls(targetUrl)) {
        try {
            const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(6000) })
            if (res.ok) {
                const html = await res.text()
                if (html.trim() && html.length > 150) {
                    if (!isBlockedOrChallengePage(html)) return html
                    sawBlocked = true
                }
            } else if (res.status === 403 || res.status === 429 || res.status === 503) {
                sawBlocked = true
            }
        } catch {}
    }

    // 5. JSON-wrapping Proxy fallback: Allorigins get
    try {
        const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`
        const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(6000) })
        if (res.ok) {
            const data = await res.json()
            if (data.contents && typeof data.contents === "string" && data.contents.trim().length > 150) {
                if (!isBlockedOrChallengePage(data.contents)) return data.contents
                sawBlocked = true
            }
        }
    } catch {}

    // 6. Final fallback: Direct fetch (for local dev or CORS-friendly targets)
    try {
        const res = await fetch(targetUrl, { headers, signal: AbortSignal.timeout(6000) })
        if (res.ok) {
            const html = await res.text()
            if (html.trim() && !isBlockedOrChallengePage(html)) return html
        }
    } catch {}

    if (sawBlocked) {
        throw new Error("This website blocked automated fetching. Try copying and pasting the chords directly instead.")
    }

    throw new Error("Could not fetch webpage. Check the URL or network connection.")
}

/**
 * Strategy 1: Extracts embedded JSON data stores (e.g. Ultimate Guitar, SongSelect, SPA page stores)
 */
export function extractJsonStoreData(html: string): { title?: string; artist?: string; key?: string; rawContent?: string } | null {
    const idx = html.indexOf('class="js-store"')
    if (idx === -1) return null

    const dataAttrIdx = html.indexOf('data-content="', Math.max(0, idx - 500))
    if (dataAttrIdx === -1) return null

    const start = dataAttrIdx + 'data-content="'.length
    const end = html.indexOf('">', start)
    if (end === -1) return null

    const rawAttr = html.slice(start, end)
    const jsonStr = decodeHtmlEntities(rawAttr)

    try {
        const parsed = JSON.parse(jsonStr)
        const tabView = parsed?.store?.page?.data?.tab_view
        const tabData = parsed?.store?.page?.data?.tab

        const title = decodeHtmlEntities(tabData?.song_name || tabView?.headerMeta?.name || "")
        const artist = decodeHtmlEntities(tabData?.artist_name || "")
        const key = decodeHtmlEntities(tabView?.meta?.tonality_name || tabData?.tonality_name || "")
        const wikiContent = tabView?.wiki_tab?.content

        if (wikiContent) {
            const decodedWiki = decodeHtmlEntities(wikiContent)
            const cleaned = decodedWiki
                .replace(/\[ch\](.*?)\[\/ch\]/gi, "$1")
                .replace(/\[tab\]/gi, "")
                .replace(/\[\/tab\]/gi, "")
                .trim()

            return {
                title: title || undefined,
                artist: artist || undefined,
                key: key || undefined,
                rawContent: cleaned
            }
        }
    } catch {
        return null
    }

    return null
}

/**
 * Strategy 2: Extracts structured segment elements (.chord-pro-line / .chord-pro-segment)
 */
export function extractStructuredSegmentData(html: string): { title?: string; artist?: string; rawContent?: string } | null {
    if (!html.includes("chord-pro-line") && !html.includes("chordProContainer")) return null

    let title: string | undefined
    let artist: string | undefined

    const titleMatch = html.match(/<h1[^>]*class=["'][^"']*headline[^"']*["'][^>]*>(.*?)<\/h1>/i) || html.match(/<title[^>]*>(.*?)<\/title>/i)
    if (titleMatch) {
        title = titleMatch[1]
            .replace(/<[^>]+>/g, "")
            .replace(/\s*\|.*$/, "")
            .replace(/chords/i, "")
            .trim()
    }

    const artistMatch = html.match(/<p[^>]*class=["']large["'][^>]*>([\s\S]*?)<\/p>/i)
    if (artistMatch) {
        artist = artistMatch[1]
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
    }

    const lines: string[] = []
    const lineBlocks = html.split(/<div[^>]*class=["']chord-pro-line["']/i).slice(1)

    for (const block of lineBlocks) {
        let lineStr = ""
        const segBlocks = block.split(/<div[^>]*class=["']chord-pro-segment["']/i).slice(1)

        for (const seg of segBlocks) {
            const noteMatch = seg.match(/<div[^>]*class=["']chord-pro-note["'][^>]*>([\s\S]*?)<\/div>/i)
            const lyricMatch = seg.match(/<div[^>]*class=["']chord-pro-lyric["'][^>]*>([\s\S]*?)<\/div>/i)

            const noteRaw = noteMatch
                ? decodeHtmlEntities(noteMatch[1])
                      .replace(/<[^>]+>/g, " ")
                      .trim()
                : ""
            const lyricRaw = lyricMatch ? decodeHtmlEntities(lyricMatch[1]).replace(/<[^>]+>/g, " ") : ""

            if (noteRaw) {
                lineStr += `[${noteRaw}]`
            }
            lineStr += lyricRaw
        }

        const cleanedLine = lineStr.trimEnd()
        if (cleanedLine) {
            lines.push(cleanedLine)
        }
    }

    if (lines.length > 0) {
        return {
            title,
            artist,
            rawContent: lines.join("\n")
        }
    }

    return null
}

/**
 * Strategy 3 & 4: General DOM / HTML candidate extractor.
 * Strips all site chrome and isolates the highest-density chord & lyric text block.
 */
export function extractChordsTextFromHtml(htmlString: string): { rawText: string; title?: string; artist?: string } {
    let title: string | undefined
    let rawText = ""

    // 1. Extract metadata from OpenGraph or Title tags
    const titleMatch = htmlString.match(/<meta\s+property=["']og:title["']\s+content=["'](.*?)["']/i) || htmlString.match(/<title[^>]*>(.*?)<\/title>/i)
    if (titleMatch) {
        title = decodeHtmlEntities(titleMatch[1])
            .replace(/\s*[\-\|\@].*$/, "")
            .replace(/\b(chords|tabs|lyrics)\b/gi, "")
            .trim()
    }

    if (typeof DOMParser !== "undefined") {
        const parser = new DOMParser()
        const doc = parser.parseFromString(htmlString, "text/html")

        // Generic non-content UI elements, headers, sidebars, footers, social share buttons
        const removeSelectors = [
            "script",
            "style",
            "header",
            "footer",
            "nav",
            "aside",
            "form",
            "button",
            "iframe",
            "noscript",
            "svg",
            ".ad",
            ".banner",
            ".navigation",
            ".navbar",
            ".sidebar",
            ".widget",
            ".comments",
            "#comments",
            ".related",
            ".share",
            ".cookie",
            ".footer",
            ".header"
        ]
        removeSelectors.forEach((sel) => doc.querySelectorAll(sel).forEach((el) => el.remove()))

        // Check <pre> elements first (most reliable tab format)
        const preElements = Array.from(doc.querySelectorAll("pre"))
        for (const pre of preElements) {
            const text = pre.textContent || ""
            if (text.trim()) {
                let chordLines = 0
                text.split(/\r?\n/).forEach((l) => {
                    if (isChordLine(l)) chordLines++
                })
                if (chordLines >= 1) {
                    rawText = text
                    break
                }
            }
        }

        // Check targeted content containers if no valid <pre> found
        if (!rawText) {
            const contentSelectors = [".entry-content", "article", ".tabcontent", ".song-content", ".chord-pro-disp", ".tab-content", "#bip", "code"]
            for (const sel of contentSelectors) {
                const el = doc.querySelector(sel)
                if (el && el.textContent?.trim()) {
                    const text = el.textContent
                    let chordLines = 0
                    text.split(/\r?\n/).forEach((l) => {
                        if (isChordLine(l)) chordLines++
                    })
                    if (chordLines >= 1) {
                        rawText = text
                        break
                    }
                }
            }
        }

        // Fallback: Body innerText
        if (!rawText && doc.body) {
            rawText = doc.body.innerText || doc.body.textContent || ""
        }
    } else {
        // Regex fallback for non-browser environments
        const preMatches = htmlString.match(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)
        if (preMatches) {
            for (const pre of preMatches) {
                const cleaned = pre.replace(/<[^>]+>/g, "").trim()
                if (cleaned) {
                    let chordLines = 0
                    cleaned.split(/\r?\n/).forEach((l) => {
                        if (isChordLine(l)) chordLines++
                    })
                    if (chordLines >= 1) {
                        rawText = cleaned
                        break
                    }
                }
            }
        }

        if (!rawText) {
            const stripped = htmlString
                .replace(/<script[\s\S]*?<\/script>/gi, "")
                .replace(/<style[\s\S]*?<\/style>/gi, "")
                .replace(/<[^>]+>/g, " ")
            rawText = stripped
        }
    }

    // Generic filtering: keep valid lines, skip empty URLs
    const cleanLines: string[] = []
    const lines = decodeHtmlEntities(rawText).split(/\r?\n/)

    for (const l of lines) {
        const tr = l.trim()
        if (/^https?:\/\//i.test(tr)) continue
        cleanLines.push(l)
    }

    const cleanedText = cleanLines
        .join("\n")
        .replace(/\r\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()

    return { rawText: cleanedText, title }
}

/**
 * Validates if an extracted raw text actually contains musical chords, ChordPro markup, or lyrics.
 */
function containsValidChordLines(text: string): boolean {
    if (!text || !text.trim()) return false

    // 1. Check for inline ChordPro bracketed chords: e.g. [C], [Bbsus2], [F/A], [Gm7]
    if (/\[[A-GH][b#]?(?:m|maj|min|dim|aug|sus|add|\d|\/|\.|\?)*\]/i.test(text)) {
        return true
    }

    // 2. Check for ChordPro directives: e.g. {title:...}, {c:...}, {comment:...}
    if (/\{(?:title|t|subtitle|st|comment|c|artist|key|tempo|start_of_chorus|soc|start_of_verse|sov)\b/i.test(text)) {
        return true
    }

    // 3. Check for chord-over-lyric lines
    const lines = text.split(/\r?\n/)
    let chordLines = 0
    for (const l of lines) {
        if (isChordLine(l)) {
            chordLines++
        }
    }
    return chordLines >= 1
}

/**
 * Extracts the document ID from a Google Docs URL (excluding /d/e/ published URLs, which are handled as normal HTML).
 */
export function extractGoogleDocId(url: string): string | null {
    const match = url.match(/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/(?!e\/)([a-zA-Z0-9_-]+)/i)
    return match ? match[1] : null
}

/**
 * Resolves cloud document/file viewer URLs (Google Docs, Google Drive, Dropbox) to a direct plain-text download URL.
 */
function resolveDirectTextSource(url: string): { fetchUrl: string; provider: "Google Doc" | "Google Drive" | "Dropbox" } | null {
    const trimmed = url.trim()
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

    const googleDocId = extractGoogleDocId(normalized)
    if (googleDocId) {
        return {
            fetchUrl: `https://docs.google.com/document/d/${googleDocId}/export?format=txt`,
            provider: "Google Doc"
        }
    }

    const driveMatch = normalized.match(/drive\.google\.com\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/i) || normalized.match(/drive\.google\.com\/open\?[^#]*\bid=([a-zA-Z0-9_-]+)/i)
    if (driveMatch) {
        return {
            fetchUrl: `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`,
            provider: "Google Drive"
        }
    }

    try {
        const parsed = new URL(normalized)
        if (/^(?:www\.)?dropbox\.com$/i.test(parsed.hostname)) {
            parsed.searchParams.delete("raw")
            parsed.searchParams.set("dl", "1")
            return {
                fetchUrl: parsed.toString(),
                provider: "Dropbox"
            }
        }
    } catch {}

    return null
}

/**
 * Fetches raw binary data (e.g. PDFs or cloud files) via first-party proxy, direct fetch, or raw CORS proxies.
 */
async function fetchBinary(url: string): Promise<{ bytes: Uint8Array; contentType: string }> {
    let targetUrl = url.trim()
    if (!/^https?:\/\//i.test(targetUrl)) {
        targetUrl = "https://" + targetUrl
    }

    const tryFetch = async (fetchUrl: string, timeoutMs: number): Promise<{ bytes: Uint8Array; contentType: string } | null> => {
        try {
            const res = await fetch(fetchUrl, { signal: AbortSignal.timeout(timeoutMs) })
            if (!res.ok) return null
            const buf = await res.arrayBuffer()
            if (!buf.byteLength) return null
            const bytes = new Uint8Array(buf)
            // Ignore proxy error text responses
            if (bytes.byteLength < 256) {
                const preview = new TextDecoder("utf-8", { fatal: false }).decode(bytes)
                if (preview.startsWith("Proxy error:")) return null
            }
            return { bytes, contentType: res.headers.get("Content-Type") || "" }
        } catch {
            return null
        }
    }

    if (typeof window !== "undefined") {
        const res = await tryFetch(`/api/proxy?url=${encodeURIComponent(targetUrl)}`, 10000)
        if (res) return res
    }

    if (typeof window === "undefined") {
        const res = await tryFetch(targetUrl, 8000)
        if (res) return res
    }

    for (const proxyUrl of getRawProxyUrls(targetUrl)) {
        const res = await tryFetch(proxyUrl, 8000)
        if (res) return res
    }

    const directRes = await tryFetch(targetUrl, 8000)
    if (directRes) return directRes

    throw new Error("Could not fetch file. Check the URL or network connection.")
}

function isPdfBytes(bytes: Uint8Array, contentType = ""): boolean {
    if (contentType.toLowerCase().includes("application/pdf")) return true
    return bytes.byteLength >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d // %PDF-
}

function detectImageMime(bytes: Uint8Array, contentType = ""): string | null {
    const ctMatch = contentType.toLowerCase().match(/image\/(png|jpeg|jpg|webp|gif|bmp|avif)/)
    if (ctMatch) return ctMatch[1] === "jpg" ? "image/jpeg" : `image/${ctMatch[1]}`

    if (bytes.byteLength >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png"
    if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg"
    if (bytes.byteLength >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif"
    if (bytes.byteLength >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
        return "image/webp"
    }
    return null
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
    let binary = ""
    const chunkSize = 0x8000
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
    }
    return `data:${mime};base64,${btoa(binary)}`
}

function buildPulledResult(rawText: string, fallback?: { title?: string; artist?: string; key?: string; imageUrls?: string[] }): PulledSongResult {
    const { cleanContent, metadata } = extractAndCleanSongMetadata(rawText)
    const key = extractBaseKey(cleanContent, metadata.key || fallback?.key)

    return {
        content: cleanContent,
        ...(fallback?.imageUrls?.length ? { imageUrls: fallback.imageUrls } : {}),
        title: metadata.title || fallback?.title,
        artist: metadata.artist || fallback?.artist,
        key,
        tempo: metadata.tempo,
        timeSignature: metadata.timeSignature,
        album: metadata.album,
        year: metadata.year,
        copyright: metadata.copyright,
        composer: metadata.composer
    }
}

async function tryExtractBinaryMedia(bytes: Uint8Array, contentType = ""): Promise<PulledSongResult | null> {
    if (isPdfBytes(bytes, contentType)) {
        const { imageUrls, extractedText } = await processPdfData(bytes)
        if (extractedText.trim()) return buildPulledResult(extractedText.trim(), { imageUrls })
        if (imageUrls.length > 0) return { content: "", imageUrls }
        throw new Error("Could not extract content from PDF.")
    }

    const imageMime = detectImageMime(bytes, contentType)
    if (imageMime) {
        return { content: "", imageUrls: [bytesToDataUrl(bytes, imageMime)] }
    }

    return null
}

/**
 * Universal Entry Point: Fetches any web page, runs generic extraction pipeline, cleans metadata, and converts to ChordPro.
 */
export async function pullAndConvertUrl(url: string): Promise<PulledSongResult> {
    // Strategy 0: Direct cloud links (Google Docs, Google Drive, Dropbox) and direct PDF/image URLs
    const directSource = resolveDirectTextSource(url)
    if (directSource) {
        let rawText: string

        if (directSource.provider === "Google Doc") {
            rawText = await fetchHtml(directSource.fetchUrl)
        } else {
            const { bytes, contentType } = await fetchBinary(directSource.fetchUrl)
            const mediaResult = await tryExtractBinaryMedia(bytes, contentType)
            if (mediaResult) return mediaResult
            rawText = new TextDecoder("utf-8", { fatal: false }).decode(bytes)
        }

        rawText = rawText
            .replace(/^\uFEFF/, "")
            .replace(/\r\n/g, "\n")
            .trim()

        if (!rawText || /^\s*<(?:!doctype\s+html|html)\b/i.test(rawText)) {
            const shareHint = directSource.provider === "Dropbox" ? "Make sure the link is publicly shared." : "Make sure it is shared as 'Anyone with the link can view'."
            throw new Error(`Could not access ${directSource.provider} file. ${shareHint}`)
        }

        if (rawText.startsWith("PK\x03\x04") || rawText.includes("\0")) {
            throw new Error(`Only plain text (.txt, .cho, .chordpro), PDF, or image files can be imported from ${directSource.provider}.`)
        }

        return buildPulledResult(rawText)
    }

    if (/\.(?:pdf|png|jpe?g|webp|gif|bmp|avif)(?:[?#].*)?$/i.test(url.trim())) {
        const { bytes, contentType } = await fetchBinary(url)
        const mediaResult = await tryExtractBinaryMedia(bytes, contentType)
        if (mediaResult) return mediaResult
    }

    const html = await fetchHtml(url)

    // Strategy 1: JSON Store Extractor (Ultimate Guitar, etc.)
    const jsonStoreData = extractJsonStoreData(html)
    if (jsonStoreData?.rawContent && containsValidChordLines(jsonStoreData.rawContent)) {
        return buildPulledResult(jsonStoreData.rawContent, jsonStoreData)
    }

    // Strategy 2: Structured Segment Extractor (WorshipTogether, etc.)
    const structuredData = extractStructuredSegmentData(html)
    if (structuredData?.rawContent && containsValidChordLines(structuredData.rawContent)) {
        return buildPulledResult(structuredData.rawContent, structuredData)
    }

    // Strategy 3: Embedded Song File Extractor (lovsang.no CDN .txt / .chpro files)
    const txtUrlMatch = html.match(/initializeSongPage\(["'](https?:\/\/[^"']+)["']\)/i) || html.match(/(https?:\/\/[^"'\s>]+\.(?:txt|chordpro|chpro))\b/i)
    if (txtUrlMatch?.[1]) {
        try {
            const rawSongTxt = await fetchHtml(txtUrlMatch[1])
            if (rawSongTxt?.trim() && containsValidChordLines(rawSongTxt)) {
                const { title } = extractChordsTextFromHtml(html)
                return buildPulledResult(rawSongTxt.trim(), { title })
            }
        } catch {
            // Fallthrough to DOM extraction if file fetch fails
        }
    }

    // Strategy 4: High-density DOM / HTML Extractor (PNW Chords, Chordie, WordPress tab sites, etc.)
    const { rawText, title } = extractChordsTextFromHtml(html)
    if (!rawText || !containsValidChordLines(rawText)) {
        throw new Error("No chords or lyrics text found on page.")
    }

    return buildPulledResult(rawText, { title })
}
