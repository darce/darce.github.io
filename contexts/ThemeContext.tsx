import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'

type Appearance = 'light' | 'dark'

interface ThemeContextValue {
    appearance: Appearance
    isReady: boolean
    toggle: () => void
}

export const THEME_STORAGE_KEY = 'theme-preference'
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

const ThemeContext = createContext<ThemeContextValue>({
    appearance: 'dark',
    isReady: false,
    toggle: () => {},
})

export const useTheme = () => useContext(ThemeContext)

const getInitialAppearance = (): Appearance => {
    if (typeof window === 'undefined') return 'dark'
    try {
        const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
        if (stored === 'dark' || stored === 'light') return stored
    } catch {
        // Storage can be blocked by browser privacy settings.
    }
    return 'dark'
}

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
    const [appearance, setAppearance] = useState<Appearance>('dark')
    const [isReady, setIsReady] = useState(false)
    // Keep successive toggles in order even when React batches updates.
    const currentAppearance = useRef<Appearance>('dark')

    const applyAppearance = useCallback((next: Appearance) => {
        currentAppearance.current = next
        setAppearance(next)
    }, [])

    useBeforePaint(() => {
        const syncAppearance = () => applyAppearance(getInitialAppearance())
        const handleStorage = ({ key, storageArea }: StorageEvent) => {
            if (key !== THEME_STORAGE_KEY && key !== null) return
            try {
                if (storageArea === window.localStorage) syncAppearance()
            } catch {
                // Keep the current appearance if browser storage becomes unavailable.
            }
        }

        syncAppearance()
        setIsReady(true)
        window.addEventListener('storage', handleStorage)
        return () => window.removeEventListener('storage', handleStorage)
    }, [applyAppearance])

    const toggle = useCallback(() => {
        const next = currentAppearance.current === 'dark' ? 'light' : 'dark'
        applyAppearance(next)
        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, next)
        } catch {
            // The toggle still works for the current page when storage is blocked.
        }
    }, [applyAppearance])

    return (
        <ThemeContext.Provider value={{ appearance, isReady, toggle }}>
            {children}
        </ThemeContext.Provider>
    )
}
