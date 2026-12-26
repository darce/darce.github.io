import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { brotliDecompressSync } from 'node:zlib'
import matter from 'gray-matter'

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8')

const block = [...read('styles/global.scss').matchAll(/@font-face\s*\{[^}]*\}/g)]
    .map(match => match[0])
    .find(rule => /font-family:\s*'Roboto Flex'/.test(rule)) ?? ''
const file = block.match(/url\('([^']+)'\)/)?.[1] ?? ''

/** Reads the `cmap` table of a WOFF2 file: the code of each character that has a glyph. */
const readCharacters = (font: Buffer): Set<number> => {
    if (font.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file')

    // The directory follows the header of 48 bytes. The tables follow it in the same order, compressed together.
    let position = 48
    const readBase128 = () => {
        let value = 0
        let byte: number
        do {
            byte = font.readUInt8(position++)
            value = value * 128 + (byte & 127)
        } while (byte & 128)
        return value
    }
    let length = 0
    let cmapStart = -1
    for (let tables = font.readUInt16BE(12); tables > 0; tables--) {
        const flags = font.readUInt8(position++)
        const tag = flags & 63 // 0 is cmap, 10 is glyf, 11 is loca, and 63 means that the name follows.
        if (tag === 63) position += 4
        const originalLength = readBase128()
        const version = flags >> 6
        const isTransformed = tag === 10 || tag === 11 ? version !== 3 : version !== 0
        if (tag === 0) cmapStart = length
        length += isTransformed ? readBase128() : originalLength
    }
    if (cmapStart < 0) throw new Error('no cmap table')
    const cmap = brotliDecompressSync(font.subarray(position, position + font.readUInt32BE(20))).subarray(cmapStart)

    const characters = new Set<number>()
    for (let index = 0; index < cmap.readUInt16BE(2); index++) {
        const table = cmap.subarray(cmap.readUInt32BE(4 + index * 8 + 4))
        const format = table.readUInt16BE(0)
        if (format === 4) {
            const size = table.readUInt16BE(6) // Two bytes for each segment
            for (let segment = 0; segment < size; segment += 2) {
                const end = table.readUInt16BE(14 + segment)
                const start = table.readUInt16BE(16 + size + segment)
                const delta = table.readUInt16BE(16 + size * 2 + segment)
                const offsetAt = 16 + size * 3 + segment
                const offset = table.readUInt16BE(offsetAt)
                for (let code = start; code <= end; code++) {
                    const glyph = offset ? table.readUInt16BE(offsetAt + offset + (code - start) * 2) : code
                    if ((offset && !glyph) || ((glyph + delta) & 0xffff) === 0) continue
                    characters.add(code)
                }
            }
        } else if (format === 12) {
            for (let group = 0; group < table.readUInt32BE(12); group++) {
                const [start, end, glyph] = [0, 4, 8].map(at => table.readUInt32BE(16 + group * 12 + at))
                for (let code = start; code <= end; code++) if (glyph + code - start) characters.add(code)
            }
        }
    }
    return characters
}

const title = matter(read('content/header/masthead.mdx')).data.title as string
const capitals = [...title.toUpperCase()]

describe('the font of the site title', () => {
    it('is the same file in the preload and in the style sheet', () => {
        expect(file).toMatch(/^\/fonts\/.+\.woff2$/)
        const preloads = [...read('pages/_app.tsx').matchAll(/<link\s[^>]*rel="preload"[^>]*>/g)]
            .map(match => match[0].match(/href="([^"]+)"/)?.[1])
        expect(preloads).toContain(file)
        expect(preloads.filter(href => href?.includes('RobotoFlex'))).toEqual([file])
    })

    it('stays small', () => {
        const { size } = fs.statSync(path.join(process.cwd(), 'public', file))
        expect(size).toBeGreaterThan(0)
        expect(size).toBeLessThan(40_000)
    })

    it('covers every character of the title in capitals', () => {
        expect(title).toMatch(/\S/)
        const characters = readCharacters(fs.readFileSync(path.join(process.cwd(), 'public', file)))
        expect(capitals.filter(character => !characters.has(character.codePointAt(0)!))).toEqual([])
    })

    it('declares a unicode-range that covers every character of the title in capitals', () => {
        const ranges = [...(block.match(/unicode-range:([^;]+);/)?.[1] ?? '').matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi)]
            .map(([, from, to]) => [Number.parseInt(from, 16), Number.parseInt(to ?? from, 16)])
        const missing = capitals.filter(character => {
            const code = character.codePointAt(0)!
            return !ranges.some(([from, to]) => code >= from && code <= to)
        })
        expect(missing).toEqual([])
    })
})
