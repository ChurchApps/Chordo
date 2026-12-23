<script lang="ts">
    import { t } from "$lib/state/i18n.svelte"
    import { setActivePage } from "$lib/state/menu.svelte"
    import LandingTryItOut from "../landing/LandingTryItOut.svelte"

    const FEATURE_GROUPS = [
        {
            labelKey: "group_prepare",
            items: [
                { icon: "format_list_bulleted", titleKey: "feature_setlists_title", descKey: "feature_setlists_short" },
                { icon: "description", titleKey: "feature_chordpro_title", descKey: "feature_chordpro_short" },
                { icon: "link", titleKey: "feature_url_import_title", descKey: "feature_url_import_short" },
                { icon: "swap_vert", titleKey: "feature_transpose_title", descKey: "feature_transpose_short" }
            ]
        },
        {
            labelKey: "group_perform",
            items: [
                { icon: "fullscreen", titleKey: "feature_fullscreen_title", descKey: "feature_fullscreen_short" },
                { icon: "swipe_vertical", titleKey: "feature_autoscroll_title", descKey: "feature_autoscroll_short" },
                { icon: "draw", titleKey: "feature_draw_title", descKey: "feature_draw_short" },
                { icon: "timer", titleKey: "feature_metronome_title", descKey: "feature_metronome_short" },
                { icon: "play_circle", titleKey: "feature_playback_title", descKey: "feature_playback_short" }
            ]
        },
        {
            labelKey: "group_manage",
            items: [
                { icon: "share", titleKey: "feature_share_title", descKey: "feature_share_short" },
                { icon: "offline_pin", titleKey: "feature_offline_title", descKey: "feature_offline_short" },
                { icon: "palette", titleKey: "feature_personalization_title", descKey: "feature_personalization_short" },
                { icon: "sync", titleKey: "feature_sync_title", descKey: "feature_sync_short" },
                { icon: "import_export", titleKey: "feature_export_title", descKey: "feature_export_short" }
            ]
        }
    ] as const

    let scrollY = $state(0)
    let darkLoaded = $state(false)
    let lightLoaded = $state(false)
    let darkImg: HTMLImageElement | undefined
    let lightImg: HTMLImageElement | undefined

    $effect(() => {
        if (darkImg?.complete && darkImg.naturalWidth > 0) darkLoaded = true
        if (lightImg?.complete && lightImg.naturalWidth > 0) lightLoaded = true
    })

    function handleScroll(e: Event) {
        const target = e.currentTarget as HTMLElement
        scrollY = target.scrollTop
    }

    function goToMainPage() {
        setActivePage("home")
    }

    function scrollToDemo() {
        document.getElementById("landing-demo")?.scrollIntoView({ behavior: "smooth", block: "center" })
    }
</script>

<main class="landing-main" onscroll={handleScroll} style="--scroll-y: {scrollY}px;">
    <!-- Hero Section with subtle parallax background -->
    <section class="hero-band">
        <div class="hero-bg" style="transform: translate3d(0, {Math.min(scrollY, 900) * 0.45}px, 0);" aria-hidden="true"></div>
        <div class="hero-scrim" aria-hidden="true"></div>
        <div class="hero-inner">
            <header class="hero-section">
                <div class="hero-brand">
                    <img src="/icons/logo.webp" alt="Chordo logo" width="50" height="50" class="hero-logo-img" />
                    <h1 class="hero-title">Chordo<span style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0"> — Free Chord Sheet Manager</span></h1>
                </div>

                <p class="hero-tagline">{t("landing", "tagline")}</p>

                <div class="hero-actions">
                    <md-filled-button class="cta-btn primary-cta large-cta" onclick={goToMainPage}>
                        <span class="material-symbols-outlined" slot="icon">rocket_launch</span>
                        {t("landing", "get_started")}
                    </md-filled-button>
                    <md-outlined-button class="cta-btn secondary-cta large-cta" onclick={scrollToDemo}>
                        <span class="material-symbols-outlined" slot="icon">play_arrow</span>
                        {t("landing", "interactive_preview_title")}
                    </md-outlined-button>
                </div>

                <div class="hero-highlights">
                    <div class="highlight-pill">
                        <span class="material-symbols-outlined">check_circle</span>
                        <span>{t("landing", "highlight_free")}</span>
                    </div>
                    <span class="highlight-dot" aria-hidden="true"></span>
                    <div class="highlight-pill">
                        <span class="material-symbols-outlined">code</span>
                        <span>{t("landing", "highlight_open_source")}</span>
                    </div>
                    <span class="highlight-dot" aria-hidden="true"></span>
                    <div class="highlight-pill">
                        <span class="material-symbols-outlined">offline_pin</span>
                        <span>{t("landing", "feature_offline_title")}</span>
                    </div>
                </div>
            </header>

            <div class="hero-sheets" aria-hidden="true">
                <img
                    bind:this={darkImg}
                    onload={() => (darkLoaded = true)}
                    src="/images/chord_sheet_black.webp"
                    alt=""
                    fetchpriority="high"
                    class="sheet-card sheet-dark"
                    class:loaded={darkLoaded}
                    style="transform: translate3d(0, {Math.min(scrollY, 800) * 0.04}px, 0) rotate({6 - Math.min(scrollY, 800) * 0.01}deg);"
                />
                <img
                    bind:this={lightImg}
                    onload={() => (lightLoaded = true)}
                    src="/images/chord_sheet_white.webp"
                    alt=""
                    fetchpriority="high"
                    class="sheet-card sheet-light"
                    class:loaded={lightLoaded}
                    style="transform: translate3d(0, {Math.min(scrollY, 800) * -0.04}px, 0) rotate({-4 + Math.min(scrollY, 800) * 0.01}deg);"
                />
            </div>
        </div>
    </section>

    <div class="landing-container">
        <!-- Interactive "Try it out" Demo Widget -->
        <div id="landing-demo" class="section-block demo-block">
            <LandingTryItOut />
        </div>

        <!-- Grouped Features (3 cards with concise bullet points) -->
        <section class="section-block features-section">
            <div class="section-header">
                <h2 class="section-heading">{t("landing", "features_title")}</h2>
                <p class="section-subheading">{t("landing", "subtitle")}</p>
            </div>

            <div class="features-grid">
                {#each FEATURE_GROUPS as group}
                    <article class="feature-card">
                        <h3 class="group-label">{t("landing", group.labelKey)}</h3>
                        <ul class="feature-list">
                            {#each group.items as feature}
                                <li class="feature-item">
                                    <span class="material-symbols-outlined item-icon">{feature.icon}</span>
                                    <div class="feature-content">
                                        <h4>{t("landing", feature.titleKey)}</h4>
                                        <p>{t("landing", feature.descKey)}</p>
                                    </div>
                                </li>
                            {/each}
                        </ul>
                    </article>
                {/each}
            </div>
        </section>

        <!-- Integration Section: Works with FreeShow -->
        <section class="banner-card integration-card">
            <div class="banner-left">
                <img src="/images/freeshow-logo.webp" alt="FreeShow logo" class="integration-logo-img" />
                <div class="banner-content">
                    <h3>{t("landing", "feature_freeshow_title")}</h3>
                    <p>{t("landing", "feature_freeshow_desc")}</p>
                </div>
            </div>
            <a href="https://freeshow.app" target="_blank" rel="noopener noreferrer" class="integration-link" tabindex="-1">
                <md-outlined-button class="integration-btn">
                    freeshow.app
                    <span class="material-symbols-outlined link-icon" slot="icon">open_in_new</span>
                </md-outlined-button>
            </a>
        </section>
    </div>

    <!-- Footer Section -->
    <footer class="landing-footer">
        <div class="footer-inner">
            <div class="banner-card footer-cta">
                <div class="banner-left">
                    <img src="/icons/logo.webp" alt="Chordo logo" class="footer-logo-img" />
                    <div class="banner-content">
                        <h3>Chordo</h3>
                        <p>{t("landing", "tagline")}</p>
                    </div>
                </div>
                <md-filled-button class="cta-btn primary-cta large-cta" onclick={goToMainPage}>
                    <span class="material-symbols-outlined" slot="icon">rocket_launch</span>
                    {t("landing", "get_started")}
                </md-filled-button>
            </div>

            <div class="footer-divider"></div>

            <div class="footer-bottom">
                <div class="footer-credits">
                    <span>&copy; {new Date().getFullYear()}</span>
                    <a href="https://churchapps.org" target="_blank" rel="noopener noreferrer" class="churchapps-link">
                        <span>ChurchApps</span>
                        <span class="material-symbols-outlined open-icon">open_in_new</span>
                    </a>
                </div>

                <div class="footer-links">
                    <a href="https://github.com/ChurchApps/Chordo" target="_blank" rel="noopener noreferrer" class="footer-link">
                        <span class="material-symbols-outlined">code</span>
                        <span>{t("about", "source_code")}</span>
                    </a>
                    <span class="link-divider">•</span>
                    <a href="https://churchapps.org/partner#give" target="_blank" rel="noopener noreferrer" class="footer-link">
                        <span class="material-symbols-outlined">volunteer_activism</span>
                        <span>{t("about", "support_donate")}</span>
                    </a>
                </div>
            </div>
        </div>
    </footer>
</main>

<style>
    .landing-main {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
        height: 100%;
        margin: 0;
        border-radius: 0;
        background: #140d09;
        color: #f4ebe1;
        overflow-y: auto;
        overflow-x: hidden;
        scroll-behavior: smooth;
    }

    /* Hero Band */
    .hero-band {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 100%;
        min-height: clamp(560px, 82vh, 840px);
        padding: 120px 24px 110px;
        box-sizing: border-box;
        overflow: hidden;
        margin-bottom: 32px;
    }

    .hero-bg {
        position: absolute;
        inset: -22% 0 -22% 0;
        background-image: url("/images/hero-stage.webp");
        background-size: cover;
        background-position: center 40%;
        background-repeat: no-repeat;
        will-change: transform;
        z-index: 0;
    }

    .hero-scrim {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, rgba(16, 10, 6, 0.56) 0%, rgba(16, 10, 6, 0.45) 50%, #140d09 100%);
        pointer-events: none;
        z-index: 0;
    }

    .hero-inner {
        position: relative;
        z-index: 1;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 48px;
        max-width: 1080px;
        width: 100%;
    }

    .hero-section {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        text-align: left;
        gap: 16px;
        max-width: 520px;
        width: 100%;
    }

    .hero-sheets {
        position: relative;
        flex: 1;
        min-width: 340px;
        max-width: 500px;
        height: 410px;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .sheet-card {
        position: absolute;
        width: 260px;
        height: auto;
        padding: 3px;
        box-sizing: border-box;
        border-radius: 10px;
        border: none;
        background: linear-gradient(135deg, #f5d38e 0%, #c88939 50%, #6f3b14 100%);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55);
        display: block;
        opacity: 0;
        transition: opacity 0.55s ease;
        -webkit-mask-image: linear-gradient(to bottom, #000000 68%, transparent 100%);
        mask-image: linear-gradient(to bottom, #000000 68%, transparent 100%);
        transform-origin: bottom center;
    }

    .sheet-card.loaded {
        opacity: 1;
    }

    .sheet-dark {
        right: 36px;
        top: 22px;
        transform: rotate(6deg);
        z-index: 1;
    }

    .sheet-light {
        left: 36px;
        top: 44px;
        transform: rotate(-4deg);
        z-index: 2;
    }

    .hero-brand {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 16px;
        margin: 0;
    }

    .hero-logo-img {
        width: 64px;
        height: 64px;
        display: block;
        border-radius: 14px;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
    }

    .hero-title {
        font-size: clamp(2.8rem, 6.5vw, 4.4rem);
        font-weight: 800;
        letter-spacing: -0.035em;
        color: #ffffff;
        text-shadow: 0 4px 20px rgba(0, 0, 0, 0.35);
        line-height: 1;
        margin: 0;
    }

    .hero-tagline {
        font-size: clamp(1.1rem, 2.2vw, 1.35rem);
        font-weight: 500;
        color: rgba(255, 255, 255, 0.9);
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
        max-width: 560px;
        line-height: 1.4;
        margin: 2px 0 0;
    }

    .hero-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-start;
        gap: 12px;
        margin-top: 14px;
        width: 100%;
    }

    .cta-btn {
        min-width: 148px;
    }

    .large-cta {
        min-width: 184px;
        --md-filled-button-container-height: 48px;
        --md-outlined-button-container-height: 48px;
        font-size: 0.98rem;
        font-weight: 600;
    }

    .primary-cta {
        --md-filled-button-container-color: var(--md-sys-color-primary);
        --md-filled-button-label-text-color: var(--md-sys-color-on-primary);
    }

    .secondary-cta {
        --md-outlined-button-label-text-color: #ffffff;
        --md-outlined-button-icon-color: #ffffff;
        --md-outlined-button-outline-color: rgba(255, 255, 255, 0.45);
        --md-outlined-button-outline-width: 2px;
        background: rgba(255, 255, 255, 0.1);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border-radius: 999px;
    }

    .hero-highlights {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-start;
        gap: 12px;
        margin-top: 18px;
        font-size: 0.85rem;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.88);
    }

    .highlight-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .highlight-pill .material-symbols-outlined {
        font-size: 17px;
        color: var(--md-sys-color-primary);
    }

    .highlight-dot {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: currentColor;
        opacity: 0.4;
    }

    /* Main Content Container */
    .landing-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 56px;
        padding: 8px 24px 72px;
        max-width: 1080px;
        width: 100%;
        box-sizing: border-box;
    }

    .section-block {
        width: 100%;
    }

    .demo-block {
        scroll-margin-top: 24px;
    }

    /* Features Grid */
    .features-section {
        position: relative;
        display: flex;
        flex-direction: column;
        width: 100%;
        gap: 28px;
    }

    .features-section::before,
    .features-section::after {
        content: "";
        position: absolute;
        z-index: 0;
        border-radius: 50%;
        pointer-events: none;
    }

    @keyframes float-glow-a {
        0%,
        100% {
            transform: translate3d(0, 0, 0);
        }
        50% {
            transform: translate3d(140px, 110px, 0);
        }
    }

    @keyframes float-glow-b {
        0%,
        100% {
            transform: translate3d(0, 0, 0);
        }
        50% {
            transform: translate3d(-150px, -100px, 0);
        }
    }

    .features-section::before {
        width: 380px;
        height: 380px;
        left: -2%;
        top: 8%;
        background: radial-gradient(circle, rgba(240, 179, 106, 0.24) 0%, transparent 70%);
        animation: float-glow-a 22s ease-in-out infinite;
        will-change: transform;
    }

    .features-section::after {
        width: 400px;
        height: 400px;
        right: -4%;
        bottom: -2%;
        background: radial-gradient(circle, rgba(217, 104, 40, 0.22) 0%, transparent 70%);
        animation: float-glow-b 26s ease-in-out infinite;
        will-change: transform;
    }

    .features-section > * {
        position: relative;
        z-index: 1;
    }

    .section-header {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 8px;
    }

    .section-heading {
        font-size: clamp(1.45rem, 3vw, 1.85rem);
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #f8f0e7;
        margin: 0;
    }

    .section-subheading {
        font-size: 0.98rem;
        line-height: 1.5;
        color: rgba(248, 240, 231, 0.72);
        max-width: 560px;
        margin: 0;
    }

    .group-label {
        font-size: 1.18rem;
        font-weight: 700;
        letter-spacing: -0.015em;
        color: #f8f0e7;
        margin: 0 0 4px;
        padding-bottom: 14px;
        border-bottom: 1px solid #2e2118;
        width: 100%;
    }

    .features-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 24px;
        width: 100%;
        align-items: start;
    }

    .feature-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 22px;
        width: 100%;
    }

    .feature-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
    }

    .item-icon {
        font-size: 20px;
        color: var(--md-sys-color-primary);
        margin-top: 2px;
        flex-shrink: 0;
    }

    /* Shared Card Styles */
    .feature-card,
    .banner-card {
        position: relative;
        overflow: hidden;
        background: #1c130d;
        border: 1px solid #2e2118;
        border-radius: 14px;
        box-sizing: border-box;
    }

    .feature-card > *,
    .banner-card > * {
        position: relative;
        z-index: 1;
    }

    .feature-card {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 18px;
        padding: 28px;
        background: rgba(28, 19, 13, 0.78);
    }

    .integration-card::after {
        content: "";
        position: absolute;
        z-index: 0;
        width: 150px;
        height: 150px;
        border-radius: 50%;
        left: 50%;
        bottom: 0;
        transform: translate(-50%, 200%);
        box-shadow: 0 -200px 180px 30px rgba(240, 179, 106, 0.26);
        pointer-events: none;
    }

    .feature-icon-wrapper,
    .banner-icon-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 42px;
        height: 42px;
        border-radius: 10px;
        background: #2a1c12;
        color: var(--md-sys-color-primary);
        flex-shrink: 0;
    }

    .integration-logo-img {
        width: 48px;
        height: 48px;
        display: block;
        border-radius: 12px;
        object-fit: contain;
        flex-shrink: 0;
    }

    .footer-logo-img {
        width: 46px;
        height: 46px;
        display: block;
        border-radius: 11px;
        flex-shrink: 0;
    }

    .feature-icon-wrapper .material-symbols-outlined,
    .banner-icon-wrapper .material-symbols-outlined {
        font-size: 24px;
    }

    .feature-content,
    .banner-content {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .feature-content h4,
    .banner-content h3 {
        font-size: 1.02rem;
        font-weight: 700;
        letter-spacing: -0.01em;
        color: #f8f0e7;
        margin: 0;
    }

    .feature-content p,
    .banner-content p {
        font-size: 0.9rem;
        line-height: 1.55;
        color: rgba(248, 240, 231, 0.72);
        margin: 0;
    }

    /* Banner Cards (Integration & Footer CTA) */
    .banner-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 24px 28px;
        width: 100%;
        gap: 20px;
    }

    .integration-card {
        background: #1c130d;
    }

    .banner-left {
        display: flex;
        align-items: center;
        gap: 18px;
        text-align: left;
    }

    .integration-link {
        text-decoration: none;
        flex-shrink: 0;
        display: inline-flex;
    }

    .integration-btn {
        --md-outlined-button-label-text-color: var(--md-sys-color-primary);
        --md-outlined-button-icon-color: var(--md-sys-color-primary);
        --md-outlined-button-outline-color: color-mix(in srgb, var(--md-sys-color-primary) 40%, rgba(255, 255, 255, 0.15));
        font-weight: 600;
    }

    .integration-btn .link-icon {
        font-size: 18px;
    }

    /* Footer */
    .landing-footer {
        display: flex;
        justify-content: center;
        width: 100%;
        background: #0f0a06;
        border-top: 1px solid #2a1d14;
        box-sizing: border-box;
    }

    .footer-inner {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 28px;
        padding: 48px 24px 40px;
        max-width: 1080px;
        width: 100%;
        box-sizing: border-box;
    }

    .footer-divider {
        width: 100%;
        height: 1px;
        background: rgba(255, 255, 255, 0.1);
    }

    .footer-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        flex-wrap: wrap;
        gap: 16px;
    }

    .footer-links {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
        justify-content: center;
    }

    .footer-link,
    .churchapps-link {
        display: inline-flex;
        align-items: center;
        color: rgba(248, 240, 231, 0.8);
        text-decoration: none;
        font-weight: 600;
        transition: opacity 0.15s ease;
    }

    .footer-link {
        gap: 6px;
        font-size: 0.88rem;
        opacity: 0.82;
    }

    .footer-link:hover,
    .churchapps-link:hover {
        opacity: 1;
        color: #ffffff;
        text-decoration: underline;
    }

    .footer-link .material-symbols-outlined {
        font-size: 18px;
    }

    .link-divider {
        opacity: 0.35;
    }

    .footer-credits {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.85rem;
        font-weight: 500;
        opacity: 0.72;
        color: rgba(248, 240, 231, 0.78);
    }

    .churchapps-link {
        gap: 3px;
        font-size: 0.85rem;
        letter-spacing: 0.01em;
    }

    .churchapps-link .open-icon {
        font-size: 14px;
    }

    @media (max-width: 900px) {
        .hero-inner {
            flex-direction: column;
            text-align: center;
            gap: 36px;
        }

        .hero-section {
            align-items: center;
            text-align: center;
        }

        .hero-actions,
        .hero-highlights {
            justify-content: center;
        }

        .hero-sheets {
            flex: none;
            width: 100%;
            max-width: 360px;
            height: 310px;
            margin-top: 8px;
        }

        .sheet-card {
            width: 185px;
        }

        .sheet-dark {
            top: 4px;
            right: 56px;
        }

        .sheet-light {
            top: 18px;
            left: 56px;
        }

        .features-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .features-section::before {
            width: 460px;
            height: 460px;
            left: -20%;
            top: 4%;
            background: radial-gradient(circle, rgba(240, 179, 106, 0.32) 0%, transparent 70%);
        }

        .features-section::after {
            width: 460px;
            height: 460px;
            right: -20%;
            bottom: 4%;
            background: radial-gradient(circle, rgba(217, 104, 40, 0.3) 0%, transparent 70%);
        }
    }

    @media (max-width: 600px) {
        .hero-band {
            padding: 64px 16px 56px;
        }

        .hero-sheets {
            flex: none;
            max-width: 270px;
            height: 270px;
        }

        .sheet-dark {
            right: 42px;
        }

        .sheet-light {
            left: 42px;
        }

        .sheet-card {
            width: 156px;
        }

        .hero-brand {
            gap: 12px;
        }

        .hero-logo-img {
            width: 50px;
            height: 50px;
            border-radius: 12px;
        }

        .hero-actions {
            flex-direction: column;
        }

        .cta-btn,
        .large-cta {
            width: 100%;
        }

        .highlight-dot {
            display: none;
        }

        .landing-container {
            padding: 8px 14px 48px;
            gap: 36px;
        }

        .features-grid {
            grid-template-columns: 1fr;
            gap: 12px;
        }

        .footer-inner {
            padding: 32px 14px 32px;
            gap: 20px;
        }

        .banner-card {
            flex-direction: column;
            text-align: center;
            padding: 22px 18px;
        }

        .banner-left {
            flex-direction: column;
            text-align: center;
        }

        .integration-link,
        .integration-btn {
            width: 100%;
            box-sizing: border-box;
        }

        .footer-bottom {
            flex-direction: column-reverse;
            text-align: center;
        }
    }
</style>
