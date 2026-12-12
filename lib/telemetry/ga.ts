import type { NextWebVitalsMetric } from 'next/app'

import { getEffectiveTrafficClass, parseTrafficModeFromSearch } from './traffic-mode'

declare global {
    interface Window {
        gtag?: (...args: unknown[]) => void
        [key: `ga-disable-${string}`]: boolean | undefined
    }
}

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? 'G-MHTZJGSKZL'

export const isGaEnabled = (providers: Set<string>): boolean =>
    providers.has('ga') && GA_MEASUREMENT_ID.length > 0

export const installGaTrafficModeOptOut = (): void => {
    if (typeof window === 'undefined') {
        return
    }

    const key = `ga-disable-${GA_MEASUREMENT_ID}` as const
    if (Object.getOwnPropertyDescriptor(window, key)?.configurable === false) {
        return
    }

    // gtag checks this property before sending automatic events or setting cookies.
    let optedOut = window[key] === true
    Object.defineProperty(window, key, {
        configurable: true,
        get: () => optedOut || getEffectiveTrafficClass() !== 'public',
        set: (value: boolean) => { optedOut = value === true },
    })
}

const cleanPagePath = (path: string): string => {
    const [pathWithSearch] = path.split('#', 1)
    const searchStart = pathWithSearch.indexOf('?')
    if (searchStart === -1) {
        return path
    }

    // The router can still hold the original URL after replaceState.
    const override = parseTrafficModeFromSearch(pathWithSearch.slice(searchStart))
    return override
        ? `${pathWithSearch.slice(0, searchStart)}${override.cleanedSearch}${path.slice(pathWithSearch.length)}`
        : path
}

export const trackGaPageView = (path: string): void => {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function' || getEffectiveTrafficClass() !== 'public') {
        return
    }

    window.gtag('config', GA_MEASUREMENT_ID, {
        page_path: cleanPagePath(path),
    })
}

export const trackGaWebVital = (metric: NextWebVitalsMetric): void => {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function' || getEffectiveTrafficClass() !== 'public') {
        return
    }

    window.gtag('event', metric.name, {
        value: metric.name === 'CLS' ? Math.round(metric.value * 1000) : Math.round(metric.value),
        metric_id: metric.id,
        metric_value: metric.value,
        non_interaction: true,
    })
}
