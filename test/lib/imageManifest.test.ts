import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { getImageEntry, pickFallbackSrc, toSrcSet } from '../../lib/imageManifest'
import manifest from '../../lib/generated/image-manifest.json'

const candidates = [
    { w: 320, src: 'small' }, { w: 480, src: 'medium' }, { w: 960, src: 'large' },
]

const publicDirectory = path.join(process.cwd(), 'public')
const sources = Object.keys(manifest)

const publicUrls = (directory: string): string[] =>
    fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name)
        return entry.isDirectory()
            ? publicUrls(file)
            : `/${path.relative(publicDirectory, file).split(path.sep).join('/')}`
    })

describe('responsive image data', () => {
    // The script writes the files and the library builds their URLs. This fails
    // when their lists of widths, or their rules for a name, are not the same.
    it('returns exactly the generated files over all sources', () => {
        const urls = sources.flatMap(src => {
            const entry = getImageEntry(src)!
            return [...entry.avif, ...entry.webp, ...entry.fallback.candidates].map(candidate => candidate.src)
        })
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.sort()).toEqual(publicUrls(path.join(publicDirectory, 'images', '_gen')).sort())
    })
    it('gives each candidate the width and the type of its file', async () => {
        const checks: Promise<void>[] = []
        for (const src of sources) {
            const { avif, webp, fallback } = getImageEntry(src)!
            const files = [[avif, 'avif'], [webp, 'webp'], [fallback.candidates, fallback.type === 'image/png' ? 'png' : 'jpg']] as const
            for (const [candidates, extension] of files) {
                expect(candidates.length).toBeGreaterThan(0)
                const format = { avif: 'heif', webp: 'webp', jpg: 'jpeg', png: 'png' }[extension]
                for (const { w, src: url } of candidates) {
                    expect(url).toMatch(new RegExp(`-${w}\\.${extension}$`))
                    checks.push(sharp(path.join(publicDirectory, url)).metadata().then(metadata => {
                        expect(metadata, url).toMatchObject({ width: w, format })
                    }))
                }
            }
        }
        await Promise.all(checks)
    }, 60_000)
    it('resolves generated entries with leading slash or query parameters', () => {
        const [src] = sources
        const entry = getImageEntry(src)
        expect(entry).toBeDefined()
        expect(getImageEntry(`/${src}?preview=1`)).toEqual(entry)
        expect(getImageEntry('a-missing-image.png')).toBeUndefined()
    })
    it('returns an entry of a list in the old format as it is', async () => {
        const entry = {
            width: 640, height: 480, hash: 'abc',
            avif: [{ w: 320, src: '/images/_gen/old.abc-320.avif' }],
            webp: [{ w: 320, src: '/images/_gen/old.abc-320.webp' }],
            fallback: { type: 'image/png', candidates: [{ w: 320, src: '/images/_gen/old.abc-320.png' }] },
        }
        vi.resetModules()
        vi.doMock('../../lib/generated/image-manifest.json', () => ({ default: { 'old.png': entry } }))
        try {
            const library = await import('../../lib/imageManifest')
            expect(library.getImageEntry('/old.png')).toEqual(entry)
        } finally {
            vi.doUnmock('../../lib/generated/image-manifest.json')
            vi.resetModules()
        }
    })
    it('formats source candidates using their declared widths', () => {
        const parsed = toSrcSet(candidates).split(',').map(value => {
            const match = value.trim().match(/^(\S+)\s+(\d+)w$/)
            expect(match).not.toBeNull()
            return { src: match![1], w: Number(match![2]) }
        })
        expect(parsed).toEqual(candidates)
        expect(toSrcSet([])).toBe('')
    })
    it('selects the smallest adequate candidate independently of input order', () => {
        const target = candidates[0].w + 1
        expect(pickFallbackSrc([...candidates].reverse(), target)).toBe(candidates[1].src)
    })
    it('uses the largest candidate above the available range and tolerates an empty manifest entry', () => {
        expect(pickFallbackSrc(candidates, candidates.at(-1)!.w + 1)).toBe(candidates.at(-1)!.src)
        expect(pickFallbackSrc([])).toBeUndefined()
    })
})
