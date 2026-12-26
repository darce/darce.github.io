import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8')

const block = [...read('styles/global.scss').matchAll(/@font-face\s*\{[^}]*\}/g)]
    .map(match => match[0])
    .find(rule => /font-family:\s*'Roboto Flex'/.test(rule)) ?? ''
const file = block.match(/url\('([^']+)'\)/)?.[1] ?? ''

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
        const ranges = [...(block.match(/unicode-range:([^;]+);/)?.[1] ?? '').matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi)]
            .map(([, from, to]) => [Number.parseInt(from, 16), Number.parseInt(to ?? from, 16)])
        const title = matter(read('content/header/masthead.mdx')).data.title as string
        expect(title).toMatch(/\S/)
        const missing = [...title.toUpperCase()].filter(character => {
            const code = character.codePointAt(0)!
            return !ranges.some(([from, to]) => code >= from && code <= to)
        })
        expect(missing).toEqual([])
    })
})
