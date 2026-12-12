const ATTRIBUTION_HOSTS = new Set(['altcontext.com', 'www.altcontext.com', 'demo.altcontext.com'])

export type OutboundClickProps = {
    targetHost: string
    targetPath: string
    articleSlug: string
    ctaSlot: string
}

type OutboundAttribution = OutboundClickProps & {
    href: string
    decorated: boolean
}

const normalizeToken = (value: string): string =>
    value.toLowerCase()
        .replace(/^[^a-z0-9_-]+|[^a-z0-9_-]+$/g, '')
        .replace(/[^a-z0-9_-]+/g, '-')
        .slice(0, 64)

export const deriveArticleSlug = (pathname: string): string => {
    const segment = pathname.replace(/\/+$/, '').split('/').pop()
    if (!segment) {
        return 'home'
    }

    let slug = segment
    try {
        slug = decodeURIComponent(segment)
    } catch {
        // Use the raw segment if a percent escape is malformed.
    }
    return normalizeToken(slug) || 'page'
}

const normalizeHostname = (hostname: string): string => hostname.toLowerCase().replace(/\.$/, '')

export const isAltContextAttributionTarget = (url: URL): boolean =>
    url.protocol === 'https:'
    && !url.username
    && !url.password
    && ATTRIBUTION_HOSTS.has(normalizeHostname(url.hostname))

export const decorateOutboundAttributionUrl = (
    rawHref: string,
    currentPathname: string,
    ctaSlot?: string,
): OutboundAttribution | null => {
    let url: URL
    try {
        url = new URL(rawHref, 'https://darce.xyz')
    } catch {
        return null
    }
    if (!isAltContextAttributionTarget(url)) {
        return null
    }

    const articleSlug = deriveArticleSlug(currentPathname)
    const slot = normalizeToken(ctaSlot ?? '') || 'page_link'
    const decorated = !url.searchParams.has('utm_source')
    if (decorated) {
        url.searchParams.set('utm_source', 'darce.xyz')
        url.searchParams.set('utm_medium', 'article')
        url.searchParams.set('utm_campaign', articleSlug)
        url.searchParams.set('utm_content', slot)
    }

    return {
        href: url.toString(),
        targetHost: normalizeHostname(url.hostname),
        targetPath: url.pathname,
        articleSlug,
        ctaSlot: slot,
        decorated,
    }
}

const getCtaSlot = (anchor: HTMLAnchorElement): string => {
    const explicitSlot = normalizeToken(anchor.getAttribute('data-acx-cta') ?? '')
    if (explicitSlot) {
        return explicitSlot
    }

    const landmark = anchor.closest('article, main, header, footer, nav')?.localName
    return landmark === 'article' || landmark === 'main' ? 'article_link' : landmark ?? 'page_link'
}

export const initOutboundAttribution = (trackClick: (props: OutboundClickProps) => void): (() => void) => {
    if (typeof document === 'undefined') {
        return () => undefined
    }

    const handleClick = (event: MouseEvent): void => {
        if (event.type === 'auxclick' && event.button !== 1) {
            return
        }

        const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
        if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download')) {
            return
        }

        const result = decorateOutboundAttributionUrl(anchor.href, window.location.pathname, getCtaSlot(anchor))
        if (!result) {
            return
        }

        const { href, decorated, ...props } = result
        if (decorated) {
            anchor.setAttribute('href', href)
        }
        trackClick(props)
    }

    const options = { capture: true, passive: true }
    document.addEventListener('click', handleClick, options)
    document.addEventListener('auxclick', handleClick, options)

    return () => {
        document.removeEventListener('click', handleClick, true)
        document.removeEventListener('auxclick', handleClick, true)
    }
}
