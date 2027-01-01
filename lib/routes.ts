export type ContentSection = 'projects' | 'research'

export interface NavItem {
    href: string
    label: string
}

export const NAV_ITEMS: NavItem[] = [
    { href: '/', label: 'home' },
    { href: '/work', label: 'work' },
    { href: '/research', label: 'research' },
    { href: '/about', label: 'about' },
]

export const buildItemPath = (section: ContentSection, slug: string): string =>
    `/${section}/${slug}`

export const resolveNavPath = (asPath: string): string => {
    const path = asPath.split(/[?#]/)[0] || '/'
    if (path.startsWith('/work') || path.startsWith('/projects')) {
        return '/work'
    }
    if (path.startsWith('/research')) {
        return '/research'
    }
    if (path.startsWith('/about')) {
        return '/about'
    }
    return path
}
