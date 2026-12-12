/// <reference types="vitest/jsdom" />

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import {
    decorateOutboundAttributionUrl,
    deriveArticleSlug,
    initOutboundAttribution,
    isAltContextAttributionTarget,
} from '../../lib/telemetry/outbound-attribution'

describe('deriveArticleSlug', () => {
    it.each([
        ['/', 'home'],
        ['/projects/altcontext', 'altcontext'],
        ['/research/agent-memory/', 'agent-memory'],
        ['/research//Agent_Memory///', 'agent_memory'],
        ['/research/Some%20Odd!%E2%9C%93/', 'some-odd'],
        ['/research/malformed%ZZ', 'malformed-zz'],
        ['/research/研究', 'page'],
        [`/research/${'A'.repeat(65)}`, 'a'.repeat(64)],
    ])('derives the article slug from %s', (pathname, slug) => {
        expect(deriveArticleSlug(pathname)).toBe(slug)
    })
})

describe('outbound attribution URLs', () => {
    it.each([
        ['https://demo.altcontext.com/guide/', 'demo.altcontext.com', '/guide/', '', ''],
        ['https://altcontext.com/#signup', 'altcontext.com', '/', '', '#signup'],
        ['https://www.altcontext.com/?ref=existing&ref=other#top', 'www.altcontext.com', '/', 'ref=existing&ref=other&', '#top'],
    ])('decorates %s and preserves its query and hash', (rawHref, targetHost, targetPath, query, hash) => {
        const utms = 'utm_source=darce.xyz&utm_medium=article&utm_campaign=altcontext&utm_content=page_link'

        expect(decorateOutboundAttributionUrl(rawHref, '/projects/altcontext')).toEqual({
            href: `https://${targetHost}${targetPath}?${query}${utms}${hash}`,
            targetHost,
            targetPath,
            articleSlug: 'altcontext',
            ctaSlot: 'page_link',
            decorated: true,
        })
    })

    it('normalizes the hostname of a protocol-relative target', () => {
        const rawHref = '//DeMo.AltContext.COM./guide/'
        expect(isAltContextAttributionTarget(new URL(rawHref, 'https://darce.xyz'))).toBe(true)
        expect(decorateOutboundAttributionUrl(rawHref, '/')).toMatchObject({
            targetHost: 'demo.altcontext.com',
            articleSlug: 'home',
            decorated: true,
        })
    })

    it.each(['partner', ''])('preserves a URL with an existing utm_source=%s', (source) => {
        const rawHref = `https://altcontext.com/?utm_source=${source}&utm_campaign=custom&ref=a%20b#top`

        expect(decorateOutboundAttributionUrl(rawHref, '/research/agent-memory/', ' Header CTA ')).toEqual({
            href: rawHref,
            targetHost: 'altcontext.com',
            targetPath: '/',
            articleSlug: 'agent-memory',
            ctaSlot: 'header-cta',
            decorated: false,
        })
    })

    it.each([
        'https://example.com/',
        'https://altcontext.com.example.com/',
        'https://marketing.altcontext.com/',
        'mailto:hello@altcontext.com',
        'javascript:void(0)',
        'http://altcontext.com/',
        'https://user:password@altcontext.com/',
        'https://:password@demo.altcontext.com/',
        '/projects/altcontext',
    ])('rejects %s', (rawHref) => {
        expect(isAltContextAttributionTarget(new URL(rawHref, 'https://darce.xyz'))).toBe(false)
        expect(decorateOutboundAttributionUrl(rawHref, '/')).toBeNull()
    })

    it('rejects a malformed URL', () => {
        expect(decorateOutboundAttributionUrl('https://[', '/')).toBeNull()
    })
})

const appendAnchor = (href: string, parent = document.body): HTMLAnchorElement => {
    const anchor = document.createElement('a')
    anchor.setAttribute('href', href)
    parent.append(anchor)
    return anchor
}

const activateLink = (target: Element, type: 'click' | 'auxclick' = 'click', button = 0) => {
    const observeActivation = vi.fn()
    target.addEventListener(type, (event) => {
        observeActivation(target.closest<HTMLAnchorElement>('a[href]')?.href, event.defaultPrevented)
        // The fixture observes the live link, then suppresses jsdom's external navigation.
        event.preventDefault()
    }, { once: true })
    target.dispatchEvent(new MouseEvent(type, { button, bubbles: true, cancelable: true }))
    return observeActivation
}

describe('outbound click handling', () => {
    const originalUrl = window.location.href
    const demoGuide = 'https://demo.altcontext.com/guide/'

    beforeEach(() => {
        jsdom.reconfigure({ url: 'https://darce.xyz/' })
        window.history.replaceState(null, '', '/research/agent-memory/')
    })

    afterEach(() => {
        document.body.replaceChildren()
        jsdom.reconfigure({ url: originalUrl })
    })

    it('decorates a dynamically added link before activation and tracks the click once', () => {
        const trackClick = vi.fn()
        onTestFinished(initOutboundAttribution(trackClick))
        const article = document.createElement('article')
        document.body.append(article)
        const anchor = appendAnchor(`${demoGuide}?ref=existing#intro`, article)
        anchor.setAttribute('data-acx-cta', ' Try the Demo! ')
        const child = document.createElement('span')
        anchor.append(child)

        const activation = activateLink(child)

        expect(activation).toHaveBeenCalledWith(
            `${demoGuide}?ref=existing&utm_source=darce.xyz&utm_medium=article&utm_campaign=agent-memory&utm_content=try-the-demo#intro`,
            false,
        )
        expect(trackClick.mock.calls).toEqual([[{
            targetHost: 'demo.altcontext.com',
            targetPath: '/guide/',
            articleSlug: 'agent-memory',
            ctaSlot: 'try-the-demo',
        }]])
    })

    it.each([
        ['article', 'article_link'],
        ['main', 'article_link'],
        ['header', 'header'],
        ['footer', 'footer'],
        ['nav', 'nav'],
        ['div', 'page_link'],
    ])('uses the %s context for a middle-click', (landmark, ctaSlot) => {
        const trackClick = vi.fn()
        onTestFinished(initOutboundAttribution(trackClick))
        const container = document.createElement(landmark)
        document.body.append(container)
        const anchor = appendAnchor(demoGuide, container)

        const activation = activateLink(anchor, 'auxclick', 1)

        expect(activation).toHaveBeenCalledWith(
            `${demoGuide}?utm_source=darce.xyz&utm_medium=article&utm_campaign=agent-memory&utm_content=${ctaSlot}`,
            false,
        )
        expect(trackClick.mock.calls).toEqual([[{
            targetHost: 'demo.altcontext.com',
            targetPath: '/guide/',
            articleSlug: 'agent-memory',
            ctaSlot,
        }]])
    })

    it('tracks each activation while preserving an explicitly tagged link', () => {
        const trackClick = vi.fn()
        onTestFinished(initOutboundAttribution(trackClick))
        const authoredHref = '//altcontext.com/?utm_source=partner#signup'
        const anchor = appendAnchor(authoredHref)

        activateLink(anchor)
        activateLink(anchor, 'auxclick', 1)

        expect(anchor.getAttribute('href')).toBe(authoredHref)
        expect(trackClick).toHaveBeenCalledTimes(2)
    })

    it('ignores downloads, unlisted hosts, and right clicks', () => {
        const trackClick = vi.fn()
        onTestFinished(initOutboundAttribution(trackClick))
        const download = appendAnchor(demoGuide)
        download.setAttribute('download', '')
        const other = appendAnchor('https://example.com/')
        const rightClick = appendAnchor(demoGuide)

        activateLink(download)
        activateLink(other)
        activateLink(rightClick, 'auxclick', 2)

        expect([download.href, other.href, rightClick.href]).toEqual([demoGuide, 'https://example.com/', demoGuide])
        expect(trackClick).not.toHaveBeenCalled()
    })

    it('removes both delegated listeners on cleanup', () => {
        const trackClick = vi.fn()
        const cleanup = initOutboundAttribution(trackClick)
        const anchor = appendAnchor(demoGuide)

        cleanup()
        activateLink(anchor)
        activateLink(anchor, 'auxclick', 1)

        expect(anchor.href).toBe(demoGuide)
        expect(trackClick).not.toHaveBeenCalled()
    })

    describe('analytics integration', () => {
        beforeEach(() => {
            vi.resetModules()
            vi.stubEnv('NODE_ENV', 'production')
            vi.stubEnv('NEXT_PUBLIC_ANALYTICS_PROVIDERS', 'altcontext')
            vi.stubEnv('NEXT_PUBLIC_ALTCTX_BACKEND_URL', 'https://marketing.altcontext.com')
            vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 })))
        })

        afterEach(() => {
            window.__acxTrafficMode?.set('public')
            delete window.__acxTrafficMode
            vi.unstubAllGlobals()
            vi.unstubAllEnvs()
        })

        it('sends unsampled outbound_click telemetry with the current traffic class', async () => {
            window.history.replaceState(null, '', '?acx_mode=internal')
            vi.spyOn(Math, 'random').mockReturnValue(0.99)
            const { initAnalytics } = await import('../../lib/telemetry/analytics')
            onTestFinished(initAnalytics())

            activateLink(appendAnchor(`${demoGuide}?ref=existing#intro`))

            expect(fetch).toHaveBeenCalledTimes(1)
            const [url, options] = vi.mocked(fetch).mock.calls[0]
            expect(url).toBe('https://marketing.altcontext.com/v1/events')
            expect(options).toMatchObject({
                method: 'POST',
                headers: { 'X-ACX-Traffic-Class': 'internal' },
                keepalive: true,
            })
            expect(JSON.parse(String(options?.body))).toMatchObject({
                eventType: 'outbound_click',
                path: '/research/agent-memory/',
                props: {
                    targetHost: 'demo.altcontext.com',
                    targetPath: '/guide/',
                    articleSlug: 'agent-memory',
                    ctaSlot: 'page_link',
                },
                traffic: { propertyId: 'darce.xyz', trafficClass: 'internal' },
            })
        })

        it('honors acx_mode=off while still decorating the link for navigation', async () => {
            window.history.replaceState(null, '', '?acx_mode=off')
            const { initAnalytics } = await import('../../lib/telemetry/analytics')
            onTestFinished(initAnalytics())

            const activation = activateLink(appendAnchor(demoGuide))

            expect(activation).toHaveBeenCalledWith(
                `${demoGuide}?utm_source=darce.xyz&utm_medium=article&utm_campaign=agent-memory&utm_content=page_link`,
                false,
            )
            expect(fetch).not.toHaveBeenCalled()
        })

        it('installs attribution only when the AltContext provider is enabled', async () => {
            vi.stubEnv('NEXT_PUBLIC_ANALYTICS_PROVIDERS', 'none')
            const { initAnalytics } = await import('../../lib/telemetry/analytics')
            onTestFinished(initAnalytics())

            const activation = activateLink(appendAnchor(demoGuide))

            expect(activation).toHaveBeenCalledWith(demoGuide, false)
            expect(fetch).not.toHaveBeenCalled()
        })
    })
})
