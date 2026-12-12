export type TrafficMode = 'public' | 'internal' | 'off'
export type TrafficClass = 'public' | 'internal' | 'dev'

export const TRAFFIC_MODE_STORAGE_KEY = 'acx_traffic_mode'
export const TRAFFIC_MODE_COOKIE_NAME = 'acx_traffic_mode'

const MODE_QUERY_PARAM = 'acx_mode'
const IGNORE_QUERY_PARAM = 'acx_ignore'
const DEV_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']
const DEV_HOST_SUFFIXES = ['.localhost', '.local', '.ts.net', '.pages.dev', '.sslip.io', '.invalid', '.test']

type EffectiveTrafficClass = TrafficClass | 'off'

declare global {
    interface Window {
        __acxTrafficMode?: {
            get: () => TrafficMode
            set: (mode: TrafficMode) => void
            status: () => { mode: TrafficMode; trafficClass: EffectiveTrafficClass }
        }
    }
}

export const parseTrafficMode = (raw: unknown): TrafficMode | null =>
    raw === 'public' || raw === 'internal' || raw === 'off' ? raw : null

const parseIgnoreMode = (raw: string | null): TrafficMode | null => {
    switch (raw) {
        case '1':
        case 'true':
            return 'internal'
        case '0':
        case 'false':
            return 'public'
        default:
            return null
    }
}

export const parseTrafficModeFromSearch = (search: string): { mode: TrafficMode; cleanedSearch: string } | null => {
    if (!search) {
        return null
    }

    const params = new URLSearchParams(search)
    const mode = parseTrafficMode(params.get(MODE_QUERY_PARAM)) ?? parseIgnoreMode(params.get(IGNORE_QUERY_PARAM))
    if (!mode) {
        return null
    }

    // Keep unrelated parameters in their original order and encoding.
    const cleaned = search.replace(/^\?/, '').split('&').filter((entry) => {
        const param = new URLSearchParams(`?${entry}`)
        return !param.has(MODE_QUERY_PARAM) && !param.has(IGNORE_QUERY_PARAM)
    }).join('&')

    return { mode, cleanedSearch: cleaned ? `?${cleaned}` : '' }
}

export const parseCookieValue = (cookieHeader: string, name: string): string | null => {
    const prefix = `${name}=`
    const cookie = cookieHeader.split(';').map((entry) => entry.trim()).find((entry) => entry.startsWith(prefix))
    if (!cookie) {
        return null
    }

    try {
        return decodeURIComponent(cookie.slice(prefix.length))
    } catch {
        return null
    }
}

export const buildTrafficModeCookie = (mode: TrafficMode, _hostname: string, isHttps: boolean): string => {
    const value = mode === 'public' ? '' : mode
    const maxAge = mode === 'public' ? 0 : 31536000
    // Omitting Domain keeps the preference scoped to the current host.
    return `${TRAFFIC_MODE_COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${isHttps ? '; Secure' : ''}`
}

export const isDevOrPreviewHost = (hostname: string, protocol?: string): boolean => {
    const host = hostname.toLowerCase().replace(/\.$/, '')
    return protocol === 'file:' || DEV_HOSTS.includes(host) || DEV_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
}

export const resolveEffectiveTrafficClass = ({ storedMode, hostname, protocol, webdriver }: {
    storedMode?: TrafficMode | null
    hostname: string
    protocol?: string
    webdriver?: boolean
}): EffectiveTrafficClass => {
    if (storedMode === 'off') {
        return 'off'
    }
    if (webdriver || isDevOrPreviewHost(hostname, protocol)) {
        return 'dev'
    }
    return storedMode === 'internal' ? 'internal' : 'public'
}

let inMemoryMode: TrafficMode | null = null

const readLocalStorageMode = (): TrafficMode | null => {
    try {
        return parseTrafficMode(window.localStorage.getItem(TRAFFIC_MODE_STORAGE_KEY))
    } catch {
        return null
    }
}

const readCookieMode = (): TrafficMode | null => {
    try {
        return parseTrafficMode(parseCookieValue(document.cookie, TRAFFIC_MODE_COOKIE_NAME))
    } catch {
        return null
    }
}

const readPersistedMode = (): TrafficMode => {
    const localMode = readLocalStorageMode()
    const cookieMode = readCookieMode()
    // A partial write can leave different values in the two stores.
    return localMode === 'off' || cookieMode === 'off' ? 'off' : localMode ?? cookieMode ?? 'public'
}

const getTrafficMode = (): TrafficMode =>
    parseTrafficModeFromSearch(window.location.search)?.mode ?? inMemoryMode ?? readPersistedMode()

const setTrafficMode = (raw: TrafficMode): void => {
    const mode = parseTrafficMode(raw)
    if (!mode) {
        return
    }

    try {
        if (mode === 'public') {
            window.localStorage.removeItem(TRAFFIC_MODE_STORAGE_KEY)
        } else {
            window.localStorage.setItem(TRAFFIC_MODE_STORAGE_KEY, mode)
        }
    } catch {
        // Try the cookie independently when localStorage is unavailable.
    }

    try {
        const { hostname, protocol } = window.location
        document.cookie = buildTrafficModeCookie(mode, hostname, protocol === 'https:')
    } catch {
        // The preference can still apply for the current page.
    }

    inMemoryMode = readPersistedMode() === mode ? null : mode
}

export const getEffectiveTrafficClass = (): EffectiveTrafficClass => {
    if (typeof window === 'undefined') {
        return 'public'
    }

    const { hostname, protocol } = window.location
    return resolveEffectiveTrafficClass({
        storedMode: getTrafficMode(),
        hostname,
        protocol,
        webdriver: window.navigator.webdriver,
    })
}

export const initTrafficMode = (): void => {
    if (typeof window === 'undefined') {
        return
    }

    const override = parseTrafficModeFromSearch(window.location.search)
    if (override) {
        setTrafficMode(override.mode)
        const url = new URL(window.location.href)
        url.search = override.cleanedSearch
        try {
            window.history.replaceState(window.history.state, '', url)
        } catch {
            // Some browsing contexts restrict history updates.
        }
    }

    window.__acxTrafficMode ??= {
        get: getTrafficMode,
        set: setTrafficMode,
        status: () => ({ mode: getTrafficMode(), trafficClass: getEffectiveTrafficClass() }),
    }
}
