import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { describe, expect, it } from 'vitest'
import { articles, allContentFiles } from '../support/content'

const studies = [
    ...articles.filter(article => article.section === 'projects').map(article => article.file),
    path.resolve('content/research/visual-search-workbench-process.mdx'),
    path.resolve('content/research/visual-search-workbench-screen-reference.mdx'),
]

describe.each(studies)('%s', file => {
    const { data, content } = matter(fs.readFileSync(file, 'utf8'))

    it('uses the study layout without legacy components or wrappers', () => {
        expect(data.articleLayout).toBe('study')
        expect(content).not.toMatch(/<\/?(?:DiagramPair|Diagram|SearchWorkflow|AsciiScreen)\b|data-(?:flow|essay)-|maxWidth:|\?v=/)
        for (const [, row] of content.matchAll(/<Row>([\s\S]*?)<\/Row>/g)) {
            expect(row.match(/<Side>/g)).toHaveLength(1)
        }
    })
})

describe.each(allContentFiles)('%s', file => {
    const { content } = matter(fs.readFileSync(file, 'utf8'))
    it('reserves each drawing’s height in both themes', () => {
        const seen = new Set<string>()
        for (const [tag] of content.matchAll(/<Drawing\b[^>]*>/g)) {
            const name = tag.match(/\bname="([^"]+)"/)?.[1]
            const folder = tag.match(/\bfolder="([^"]+)"/)?.[1] ?? 'research'
            const height = tag.match(/\bheight=\{(\d+)\}/)?.[1]
            expect(tag).toMatch(/\balt="[^"]+"/)
            expect(name).toBeDefined()
            expect(height).toBeDefined()
            const base = path.join('public/images', folder, name!)
            if (studies.includes(file)) expect(seen.has(base)).toBe(false)
            seen.add(base)
            for (const suffix of ['.svg', '-dark.svg']) {
                const svg = fs.readFileSync(base + suffix, 'utf8')
                const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
                expect(root.getAttribute('height')).toBe(height)
            }
        }
    })
})

it.each([
    ['visual-search-workbench', 'look-at-the-selection-by-place-or-time'],
    ['workbay', 'review-the-interface-as-well-as-the-code'],
    ['bauhausdances', 'implementation'],
])('preserves the linked heading in %s', (slug, id) => {
    const source = fs.readFileSync(`content/projects/${slug}.mdx`, 'utf8')
    expect(source).toContain(`<h3 id="${id}">`)
})
