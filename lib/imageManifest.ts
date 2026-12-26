import rawManifest from './generated/image-manifest.json'

export interface ImageCandidate { w: number; src: string }
export interface ImageManifestEntry {
    width: number
    height: number
    hash: string
    avif: ImageCandidate[]
    webp: ImageCandidate[]
    fallback: { type: 'image/jpeg' | 'image/png'; candidates: ImageCandidate[] }
}
export type ImageManifest = Record<string, ImageManifestEntry>

// scripts/generate-image-variants.js repeats this list to write the files. Change both.
const WIDTHS = [320, 480, 640, 960, 1280]

const manifest = rawManifest as unknown as Record<string, ImageManifestEntry | [width: number, height: number, hash: string]>

export const getImageEntry = (src: string): ImageManifestEntry | undefined => {
    const key = src.replace(/^\/+/, '').replace(/\?.*$/, '')
    const source = manifest[key]
    if (!source) return undefined
    // A list in the old format has complete entries.
    if (!Array.isArray(source)) return source

    const [width, height, hash] = source
    const [, name, extension] = key.match(/^(.*)(\.[^.]*)$/)!
    const widths = WIDTHS.filter(w => w <= width)
    if (widths.length === 0) widths.push(width)
    const candidates = (format: string): ImageCandidate[] =>
        widths.map(w => ({ w, src: `/images/_gen/${name}.${hash}-${w}.${format}` }))

    return {
        width,
        height,
        hash,
        avif: candidates('avif'),
        webp: candidates('webp'),
        fallback: extension.toLowerCase() === '.png'
            ? { type: 'image/png', candidates: candidates('png') }
            : { type: 'image/jpeg', candidates: candidates('jpg') },
    }
}

/** "url 320w, url 480w" — empty string for an empty list */
export const toSrcSet = (candidates: ImageCandidate[]): string =>
    candidates.map((c) => `${c.src} ${c.w}w`).join(', ')

/** smallest candidate with w >= target, else the largest; undefined for empty */
export const pickFallbackSrc = (candidates: ImageCandidate[], target = 640): string | undefined => {
    if (candidates.length === 0) return undefined
    const sorted = [...candidates].sort((a, b) => a.w - b.w)
    return (sorted.find((c) => c.w >= target) ?? sorted[sorted.length - 1]).src
}
