/// <reference types="vitest/jsdom" />

import type { NextWebVitalsMetric } from 'next/app'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    TRAFFIC_MODE_COOKIE_NAME,
    TRAFFIC_MODE_STORAGE_KEY,
    buildTrafficModeCookie,
    isDevOrPreviewHost,
    parseCookieValue,
    parseTrafficMode,
    parseTrafficModeFromSearch,
    resolveEffectiveTrafficClass,
} from '../../lib/telemetry/traffic-mode'

describe('traffic mode parameters and cookies', () => {
    it('validates stored modes', () => {
        expect(parseTrafficMode('public')).toBe('public')
        expect(parseTrafficMode('internal')).toBe('internal')
        expect(parseTrafficMode('off')).toBe('off')
        expect(parseTrafficMode('dev')).toBeNull()
        expect(parseTrafficMode(true)).toBeNull()
    })

    it('prefers the explicit mode and strips both controls while preserving the rest of the query', () => {
        expect(parseTrafficModeFromSearch('?q=a%20b&acx_ignore=1&q=c&acx_%6dode=off&acx_mode=public&flag')).toEqual({
            mode: 'off',
            cleanedSearch: '?q=a%20b&q=c&flag',
        })
    })

    it.each([
        ['1', 'internal'],
        ['true', 'internal'],
        ['0', 'public'],
        ['false', 'public'],
    ])('interprets acx_ignore=%s as %s', (value, mode) => {
        expect(parseTrafficModeFromSearch(`?acx_ignore=${value}`)).toEqual({ mode, cleanedSearch: '' })
    })

    it('ignores invalid and unrelated parameters', () => {
        expect(parseTrafficModeFromSearch('?acx_mode=dev&acx_ignore=yes')).toBeNull()
        expect(parseTrafficModeFromSearch('?campaign=summer')).toBeNull()
    })

    it('parses the matching cookie by name and safely rejects malformed encoding', () => {
        expect(parseCookieValue('prefix_acx_traffic_mode=off; acx_traffic_mode=%69nternal', TRAFFIC_MODE_COOKIE_NAME))
            .toBe('internal')
        expect(parseCookieValue('prefix_acx_traffic_mode=off', TRAFFIC_MODE_COOKIE_NAME)).toBeNull()
        expect(parseCookieValue('acx_traffic_mode=%ZZ', TRAFFIC_MODE_COOKIE_NAME)).toBeNull()
    })

    it('writes host-only cookies and clears the same path on public mode', () => {
        expect(buildTrafficModeCookie('internal', 'darce.xyz', true))
            .toBe('acx_traffic_mode=internal; Path=/; Max-Age=31536000; SameSite=Lax; Secure')
        expect(buildTrafficModeCookie('off', 'localhost', false))
            .toBe('acx_traffic_mode=off; Path=/; Max-Age=31536000; SameSite=Lax')
        expect(buildTrafficModeCookie('public', 'darce.xyz', true))
            .toBe('acx_traffic_mode=; Path=/; Max-Age=0; SameSite=Lax; Secure')
    })
})

describe('effective traffic class', () => {
    it.each([
        'localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0', 'sample.localhost', 'sample.local',
        'sample.ts.net', 'sample.pages.dev', 'sample.sslip.io', 'sample.invalid', 'SAMPLE.TEST.',
    ])('classifies %s as dev unless explicitly opted out', (hostname) => {
        expect(resolveEffectiveTrafficClass({ hostname, storedMode: 'public' })).toBe('dev')
        expect(resolveEffectiveTrafficClass({ hostname, storedMode: 'internal' })).toBe('dev')
        expect(resolveEffectiveTrafficClass({ hostname, storedMode: 'off' })).toBe('off')
    })

    it('recognizes file URLs and keeps ordinary hosts public by default', () => {
        expect(isDevOrPreviewHost('', 'file:')).toBe(true)
        expect(isDevOrPreviewHost('notlocalhost')).toBe(false)
        expect(resolveEffectiveTrafficClass({ hostname: 'darce.xyz' })).toBe('public')
        expect(resolveEffectiveTrafficClass({ hostname: 'darce.xyz', storedMode: 'internal' })).toBe('internal')
    })

    it('classifies WebDriver on a public host as dev unless opted out', () => {
        const context = { hostname: 'darce.xyz', webdriver: true }
        expect(resolveEffectiveTrafficClass({ ...context, storedMode: 'internal' })).toBe('dev')
        expect(resolveEffectiveTrafficClass({ ...context, storedMode: 'off' })).toBe('off')
    })
})

describe('browser telemetry', () => {
    const originalUrl = window.location.href
    const measurementId = 'G-TRAFFIC-MODE'
    const gaOptOut = `ga-disable-${measurementId}` as const
    const metric: NextWebVitalsMetric = {
        id: 'test-lcp', name: 'LCP', startTime: 0, value: 120, label: 'web-vital',
    }

    beforeEach(() => {
        vi.resetModules()
        jsdom.reconfigure({ url: 'https://darce.xyz/' })
        window.history.replaceState(null, '', '/')
        vi.stubEnv('NODE_ENV', 'production')
        vi.stubEnv('NEXT_PUBLIC_ALTCTX_TRACK_DEV', undefined)
        vi.stubEnv('NEXT_PUBLIC_ALTCTX_BACKEND_URL', undefined)
        vi.stubEnv('NEXT_PUBLIC_ALTCTX_INGEST_API_KEY', undefined)
        vi.stubEnv('NEXT_PUBLIC_ANALYTICS_PROVIDERS', 'altcontext,ga')
        vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', measurementId)
        vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 })))
        vi.stubGlobal('gtag', vi.fn())
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.restoreAllMocks()
        vi.clearAllTimers()
        vi.unstubAllGlobals()
        vi.unstubAllEnvs()
        delete window.__acxTrafficMode
        delete window[gaOptOut]
        document.cookie = buildTrafficModeCookie('public', window.location.hostname, true)
        jsdom.reconfigure({ url: originalUrl })
    })

    it('persists the URL override, preserves router state and hash, and exposes console controls', async () => {
        const { initAnalytics } = await import('../../lib/telemetry/analytics')
        const state = { router: 'state' }
        window.history.replaceState(state, '', '/path?acx_mode=internal&q=a%20b#section')

        const cleanup = initAnalytics()
        cleanup()

        expect(window.location.href).toBe('https://darce.xyz/path?q=a%20b#section')
        expect(window.history.state).toEqual(state)
        expect(localStorage.getItem(TRAFFIC_MODE_STORAGE_KEY)).toBe('internal')
        expect(parseCookieValue(document.cookie, TRAFFIC_MODE_COOKIE_NAME)).toBe('internal')
        expect(window.__acxTrafficMode?.get()).toBe('internal')
        expect(window.__acxTrafficMode?.status()).toEqual({ mode: 'internal', trafficClass: 'internal' })

        window.__acxTrafficMode?.set('public')

        expect(localStorage.getItem(TRAFFIC_MODE_STORAGE_KEY)).toBeNull()
        expect(parseCookieValue(document.cookie, TRAFFIC_MODE_COOKIE_NAME)).toBeNull()
        expect(window.__acxTrafficMode?.get()).toBe('public')
        expect(window[gaOptOut]).toBe(false)
    })

    it('honors an off cookie even when localStorage contains a different mode', async () => {
        const { getEffectiveTrafficClass } = await import('../../lib/telemetry/traffic-mode')
        document.cookie = buildTrafficModeCookie('off', window.location.hostname, true)
        localStorage.setItem(TRAFFIC_MODE_STORAGE_KEY, 'internal')

        expect(getEffectiveTrafficClass()).toBe('off')
    })

    it('mutes the current page when both preference writes fail', async () => {
        const { trackPageView } = await import('../../lib/telemetry/analytics')
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('storage blocked') })
        vi.spyOn(document, 'cookie', 'set').mockImplementation(() => { throw new Error('cookies blocked') })
        window.history.replaceState(null, '', '/?acx_mode=off')

        trackPageView('/?acx_mode=off')

        expect(window.location.search).toBe('')
        expect(window.__acxTrafficMode?.status()).toEqual({ mode: 'off', trafficClass: 'off' })
        expect(fetch).not.toHaveBeenCalled()
        expect(window.gtag).not.toHaveBeenCalled()
    })

    it.each([
        { hostname: 'darce.xyz', mode: 'internal', classification: 'internal' },
        { hostname: 'preview.pages.dev', mode: 'public', classification: 'dev' },
    ])('labels $classification AltContext requests and opts out of GA4', async ({ hostname, mode, classification }) => {
        const path = `/path?acx_mode=${mode}&utm_source=test`
        jsdom.reconfigure({ url: `https://${hostname}${path}` })
        const { trackPageView, trackWebVital } = await import('../../lib/telemetry/analytics')

        expect(window[gaOptOut]).toBe(true)
        trackPageView(path)
        trackWebVital(metric)

        expect(window.gtag).not.toHaveBeenCalled()
        expect(fetch).toHaveBeenCalledTimes(1)
        const [url, options] = vi.mocked(fetch).mock.calls[0]
        expect(url).toBe('https://marketing.altcontext.com/v1/events')
        expect(options?.headers).toMatchObject({ 'X-ACX-Traffic-Class': classification })
        expect(JSON.parse(String(options?.body))).toMatchObject({
            eventType: 'page_view', path: '/path', utm: { source: 'test' },
            traffic: { propertyId: 'darce.xyz', trafficClass: classification },
        })
    })

    it('hard-mutes both providers even when a Web Vital arrives before the first page view', async () => {
        window.history.replaceState(null, '', '/?acx_mode=off')
        const { trackPageView, trackWebVital } = await import('../../lib/telemetry/analytics')

        expect(window[gaOptOut]).toBe(true)
        trackWebVital(metric)
        trackPageView('/?acx_mode=off')
        vi.runAllTimers()

        expect(fetch).not.toHaveBeenCalled()
        expect(window.gtag).not.toHaveBeenCalled()
        expect(localStorage.getItem(TRAFFIC_MODE_STORAGE_KEY)).toBe('off')
    })

    it('sends public metrics and keeps traffic controls out of GA page paths', async () => {
        const path = '/notes?acx_mode=public&q=a%20b#section'
        window.history.replaceState(null, '', path)
        const { trackPageView, trackWebVital } = await import('../../lib/telemetry/analytics')

        expect(window[gaOptOut]).toBe(false)
        trackPageView(path)
        trackWebVital(metric)

        expect(window.gtag).toHaveBeenCalledWith('config', measurementId, { page_path: '/notes?q=a%20b#section' })
        expect(window.gtag).toHaveBeenCalledWith('event', 'LCP', expect.objectContaining({ value: 120 }))
        const [, options] = vi.mocked(fetch).mock.calls[0]
        expect(options?.headers).toMatchObject({ 'X-ACX-Traffic-Class': 'public' })
    })

    it('requires an explicit development opt-in for AltContext', async () => {
        vi.stubEnv('NODE_ENV', 'development')
        jsdom.reconfigure({ url: 'http://localhost:3000/' })
        const { trackAltContextPageView } = await import('../../lib/telemetry/altcontext')

        trackAltContextPageView()
        expect(fetch).not.toHaveBeenCalled()

        vi.stubEnv('NEXT_PUBLIC_ALTCTX_TRACK_DEV', '1')
        trackAltContextPageView()
        expect(fetch).toHaveBeenCalledTimes(1)
        expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toMatchObject({ 'X-ACX-Traffic-Class': 'dev' })
    })
})
