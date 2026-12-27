import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import vm from 'node:vm'
import matter from 'gray-matter'
import { createRequire } from 'node:module'
import { allContentFiles, articles } from '../support/content'
import { buildItemPath } from '../../lib/routes'

const { stripMdxComponents } = createRequire(import.meta.url)('../../scripts/lib/strip-mdx-components.js') as { stripMdxComponents: (content: string) => string }
const { absolutizeLocalLinks } = createRequire(import.meta.url)('../../scripts/generate-llm-content.js') as { absolutizeLocalLinks: (content: string, siteUrl?: string) => string }
const full = fs.readFileSync(path.join(process.cwd(), 'public/llms-full.txt'), 'utf8')
const index = fs.readFileSync(path.join(process.cwd(), 'public/llms.txt'), 'utf8')

// llmstxt.org: a list entry is a link with a name, then optional notes after a colon.
const entryPattern = /^- \[((?:\\[[\]]|[^[\]\\])+)\]\(((?:https:\/\/|mailto:)[^\s()]+)\)(?:: (\S.*))?$/
const listEntries = (text: string) => text.split('\n').filter(line => line.startsWith('- '))
const escapeTitle = (title: string) => title.replace(/[[\]]/g, '\\$&')

/** Run the generator on a small site in a temporary folder. */
function withGeneratedSite(contentFiles: Record<string, string>, check: (site: { read: (file: string) => string; generate: (...args: string[]) => void }) => void) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-export-'))
    try {
        for (const dir of ['scripts/lib', 'lib', 'public', 'content/research']) fs.mkdirSync(path.join(root, dir), { recursive: true })
        for (const file of ['scripts/generate-llm-content.js', 'scripts/lib/strip-mdx-components.js', 'lib/siteMeta.json']) fs.copyFileSync(file, path.join(root, file))
        for (const [file, text] of Object.entries(contentFiles)) fs.writeFileSync(path.join(root, file), text)
        const nodeRequire = createRequire(import.meta.url)
        check({
            read: file => fs.readFileSync(path.join(root, file), 'utf8'),
            generate: (...args) => vm.runInNewContext(fs.readFileSync('scripts/generate-llm-content.js', 'utf8'), {
                __dirname: path.join(root, 'scripts'), process: { argv: ['node', 'generator', ...args] }, console,
                require: (id: string) => id === 'child_process' ? { execSync: () => '2026-01-01' }
                    : id.startsWith('.') ? nodeRequire(path.resolve(root, 'scripts', id)) : nodeRequire(id),
            }),
        })
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
}

describe('generated text exports reflect the current source inventory', () => {
    it('absolutizes local links and images while preserving code and other URLs', () => {
        const source = [
            '[PhotoShelter](/projects/photoshelter/ "Portfolio")',
            '![Diagram](/images/research/memory-loop.svg?v=2)',
            '[Places](/projects/visual-search-workbench/#look-at-the-selection-by-place-or-time)',
            '[External](https://example.com/path)',
            '[Protocol relative](//example.com/path)',
            '`[Inline](/inline/)`',
            '```md\n[Fenced](/fenced/)\n```',
            '~~~md\n![Fenced image](/image.svg)\n~~~',
        ].join('\n')
        expect(absolutizeLocalLinks(source, 'https://darce.xyz/')).toBe([
            '[PhotoShelter](https://darce.xyz/projects/photoshelter/ "Portfolio")',
            '![Diagram](https://darce.xyz/images/research/memory-loop.svg?v=2)',
            '[Places](https://darce.xyz/projects/visual-search-workbench/#look-at-the-selection-by-place-or-time)',
            '[External](https://example.com/path)',
            '[Protocol relative](//example.com/path)',
            '`[Inline](/inline/)`',
            '```md\n[Fenced](/fenced/)\n```',
            '~~~md\n![Fenced image](/image.svg)\n~~~',
        ].join('\n'))
    })
    it('contains no local destinations outside code', () => {
        const fullWithoutCode = full.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm, '').replace(/`[^`\n]+`/g, '')
        expect(fullWithoutCode).not.toMatch(/\]\(\/(?!\/)/)
    })
    it('unwraps nested layout containers and preserves literal HTML examples', () => {
        const example = '```html\n<div>Example markup</div>\n```'
        const source = '<section>\n<div data-flow-row="query">\n<div>Inspect the photograph.</div>\nFollow the diagram.\n</div>\n</section>\n\n' + example
        const text = stripMdxComponents(source)
        expect(text).toContain('Inspect the photograph.')
        expect(text).toContain('Follow the diagram.')
        expect(text).toContain(example)
        expect(text.replace(example, '')).not.toMatch(/<\/?(?:section|div)\b/)
    })
    it('exports both WorkBay drawings with their alternatives and absolute image links', () => {
        const images = [...full.matchAll(/!\[([^\]\n]+)\]\(https:\/\/darce\.xyz\/images\/projects\/(workbay-[a-z]+)\.svg\)/g)]
        expect(images.map(match => match[2])).toEqual(['workbay-task', 'workbay-screens'])
    })
    it('preserves workflow meaning and captions for readers of the text export', () => {
        const source = '<SearchWorkflow kind="similar" label="Open a photograph, choose Find similar, and return with Back to text results.">Schematic: the chosen photograph remains the reference.</SearchWorkflow>'
        const text = stripMdxComponents(source)
        expect(text).toContain('Open a photograph, choose Find similar, and return with Back to text results.')
        expect(text).toContain('Schematic: the chosen photograph remains the reference.')
        expect(text).not.toMatch(/SearchWorkflow|kind=|label=/)
    })
    it('keeps inset figure evidence and its explanation in the text alternative', () => {
        const source = '<Figure src="menu.gif" alt="Focus moving through a menu" caption="Keyboard navigation." width={640} height={446} inspectable>\n\nFocus must cross component boundaries.\n\n</Figure>'
        const text = stripMdxComponents(source)
        expect(text).toContain('![Focus moving through a menu](/images/menu.gif)')
        expect(text).toContain('*Keyboard navigation.*')
        expect(text).toContain('Focus must cross component boundaries.')
        expect(text).not.toMatch(/<\/?Figure\b|width=|inspectable/)
    })
    it('keeps the poster, the alternative, and the caption of a clip', () => {
        const source = 'Before.\n\n<Video\n  src="menu-clip"\n  alt="A highlight moves through a menu"\n  caption="The menu under keyboard control."\n  width={640}\n  height={446}\n/>\n\nAfter.'
        const text = stripMdxComponents(source)
        expect(text).toBe('Before.\n\n![A highlight moves through a menu](/images/menu-clip-poster.webp)\n\n*The menu under keyboard control.*\n\nAfter.')
    })
    it.each(articles)('$section/$slug retains its metadata, body, technical examples, and diagram alternatives', ({ file, section, slug }) => {
        const { data, content } = matter(fs.readFileSync(file, 'utf8'))
        expect(index).toContain(`https://darce.xyz${buildItemPath(section, slug)}/`)
        expect(index).toContain(data.description ?? data.title)
        expect(full).toContain(`### ${data.title}`)
        expect(full).toContain(data.subtitle)
        if (data.details) expect(full).toContain(data.details)
        expect(full).toContain(absolutizeLocalLinks(stripMdxComponents(content), 'https://darce.xyz').trim())
        const evidence = [...(content.match(/^```[^\n]*\n[\s\S]*?^```/gm) ?? []), ...(content.match(/\$\$[\s\S]*?\$\$/g) ?? [])]
        for (const block of evidence) expect(full).toContain(block)
    })
    it('names each entry of the index with a link', () => {
        const entries = listEntries(index)
        expect(entries.length).toBeGreaterThan(articles.length)
        for (const entry of entries) expect(entry).toMatch(entryPattern)
    })
    it.each(articles)('$section/$slug has its own title as the name of its link', ({ file, section, slug }) => {
        const { data } = matter(fs.readFileSync(file, 'utf8'))
        const link = `- [${escapeTitle(data.title)}](https://darce.xyz${buildItemPath(section, slug)}/)`
        expect(listEntries(index)).toContain(data.description ? `${link}: ${data.description}` : link)
    })
    it('names the pages as the navigation does and ends their list with the full text', () => {
        const pages = listEntries(index.split('## Pages\n')[1].split('\n\n')[0]).map(entry => entry.match(entryPattern)?.slice(1, 3))
        expect(pages).toEqual([
            ['Home', 'https://darce.xyz/'],
            ['Work', 'https://darce.xyz/work/'],
            ['About', 'https://darce.xyz/about/'],
            ['Research', 'https://darce.xyz/research/'],
            ['Full text', 'https://darce.xyz/llms-full.txt'],
        ])
    })
    it('retains the About body rather than only its wrapper or an arbitrary character count', () => {
        const about = allContentFiles.find(file => path.basename(path.dirname(file)) === 'about')!
        const { content } = matter(fs.readFileSync(about, 'utf8'))
        expect(full).toContain(absolutizeLocalLinks(stripMdxComponents(content), 'https://darce.xyz').trim())
        expect(full).not.toMatch(/<\/?(?:AsciiScreen|Intro|AboutCard|PullQuote)\b/)
    })
})

it('preserves existing diagram alternatives, paired diagrams, and their captions', () => {
    const source = '<DiagramPair>\n<Diagram src="/images/research/rotation-ccw.svg?v=7" alt="Positive turn with y up" caption="A geometric convention, not a measurement." />\n<Diagram src="/images/research/rotation-cw.svg?v=7" alt="Same turn with screen y down" />\n</DiagramPair>'
    const text = stripMdxComponents(source)
    expect(text).toContain('![Positive turn with y up](/images/research/rotation-ccw.svg?v=7)')
    expect(text).toContain('*A geometric convention, not a measurement.*')
    expect(text).toContain('![Same turn with screen y down](/images/research/rotation-cw.svg?v=7)')
    expect(text).not.toMatch(/DiagramPair|<Diagram/)
})


it('escapes brackets in a title and writes only the link without a description', () => {
    withGeneratedSite({
        'content/research/brackets.mdx': '---\ntitle: "Arrays [part 1]"\n---\nText.',
    }, ({ generate, read }) => {
        generate('--skip-sitemap')
        const entry = listEntries(read('public/llms.txt')).find(line => line.includes('/research/brackets/'))
        expect(entry).toBe('- [Arrays \\[part 1\\]](https://darce.xyz/research/brackets/)')
        expect(entry).toMatch(entryPattern)
    })
})

it('test-only generation updates text exports idempotently without touching the sitemap', () => {
    withGeneratedSite({
        'public/sitemap.xml': 'canonical sitemap sentinel',
        'content/research/example.mdx': '---\ntitle: Fresh article\nsubtitle: Export check\n---\nFresh evidence.',
    }, ({ generate, read }) => {
        generate('--skip-sitemap')
        const generatedIndex = read('public/llms.txt')
        expect(generatedIndex).toContain('https://darce.xyz/llms-full.txt')
        expect(generatedIndex).not.toContain('meanbias.com')
        const first = read('public/llms-full.txt')
        expect(first).toContain('Fresh evidence.')
        generate('--skip-sitemap')
        expect(read('public/llms-full.txt')).toBe(first)
        expect(read('public/sitemap.xml')).toBe('canonical sitemap sentinel')
        generate()
        expect(read('public/sitemap.xml')).toContain('/research/example/')
    })
})
