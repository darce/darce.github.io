import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import vm from 'node:vm'
import matter from 'gray-matter'
import { createRequire } from 'node:module'
import { allContentFiles, articles } from '../support/content'
import { buildItemPath } from '../../lib/routes'

const { nestHeadings, stripMdxComponents } = createRequire(import.meta.url)('../../scripts/lib/strip-mdx-components.js') as {
    stripMdxComponents: (content: string) => string
    nestHeadings: (text: string, top: number) => string
}
const { absolutizeLocalLinks } = createRequire(import.meta.url)('../../scripts/generate-llm-content.js') as { absolutizeLocalLinks: (content: string, siteUrl?: string) => string }
const full = fs.readFileSync(path.join(process.cwd(), 'public/llms-full.txt'), 'utf8')
const index = fs.readFileSync(path.join(process.cwd(), 'public/llms.txt'), 'utf8')

const fences = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm
const articleStarts = articles.map(({ file }) => {
    const { data } = matter(fs.readFileSync(file, 'utf8'))
    return full.indexOf(`\n### ${data.title}\n`)
})

function articleText(title: string) {
    const marker = `\n### ${title}\n`
    const start = full.indexOf(marker)
    expect(start).toBeGreaterThan(0)
    const boundaries = [...articleStarts, full.indexOf('\n## Research\n'), full.length]
    return full.slice(start + marker.length, Math.min(...boundaries.filter(position => position > start)))
}

function checkOutline(source: string, exported: string, top: number) {
    const prose = exported.replace(fences, '')
    const headings = Array.from(source.replace(fences, '').matchAll(/^(#{1,6}) (.+)$|<h([1-6])\b[^>]*>(.*?)<\/h\3>/gm),
        ([, hashes, text, level, html]) => ({ level: hashes?.length ?? Number(level), text: text ?? html }))
    const highest = Math.min(...headings.map(heading => heading.level))
    expect(prose.match(/^#{1,6} .+$/gm) ?? []).toEqual(headings.map(({ level, text }) =>
        '#'.repeat(Math.min(6, top + level - highest)) + ' ' + text))
}

// llmstxt.org: a list entry is a link with a name, then optional notes after a colon.
const entryPattern = /^- \[((?:\\[[\]]|[^[\]\\])+)\]\(((?:https:\/\/|mailto:)[^\s()]+)\)(?:: (\S.*))?$/
const listEntries = (text: string) => text.split('\n').filter(line => line.startsWith('- '))
const escapeTitle = (title: string) => title.replace(/[[\]]/g, '\\$&')

/** Run the generator on a small site in a temporary folder. */
function withGeneratedSite(contentFiles: Record<string, string>, check: (site: { read: (file: string) => string; generate: (...args: string[]) => void }) => void) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-export-'))
    try {
        for (const dir of ['scripts/lib', 'lib', 'public', 'content/research', 'content/projects']) fs.mkdirSync(path.join(root, dir), { recursive: true })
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
            '![Diagram](/images/research/memory-index.svg?v=2)',
            '[Places](/projects/visual-search-workbench/#look-at-the-selection-by-place-or-time)',
            '[External](https://example.com/path)',
            '[Protocol relative](//example.com/path)',
            '`[Inline](/inline/)`',
            '```md\n[Fenced](/fenced/)\n```',
            '~~~md\n![Fenced image](/image.svg)\n~~~',
        ].join('\n')
        expect(absolutizeLocalLinks(source, 'https://darce.xyz/')).toBe([
            '[PhotoShelter](https://darce.xyz/projects/photoshelter/ "Portfolio")',
            '![Diagram](https://darce.xyz/images/research/memory-index.svg?v=2)',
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
        const source = '<section>\n<div>\n<div>Inspect the photograph.</div>\nFollow the diagram.\n</div>\n</section>\n\n' + example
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
    it('keeps figure evidence and its explanation in the text alternative', () => {
        const source = '<Figure src="menu.gif" alt="Focus moving through a menu" caption="Keyboard navigation." width={640} height={446}>\n\nFocus must cross component boundaries.\n\n</Figure>'
        const text = stripMdxComponents(source)
        expect(text).toContain('![Focus moving through a menu](/images/menu.gif)')
        expect(text).toContain('*Keyboard navigation.*')
        expect(text).toContain('Focus must cross component boundaries.')
        expect(text).not.toMatch(/<\/?Figure\b|width=/)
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
        const body = absolutizeLocalLinks(nestHeadings(stripMdxComponents(content), 4))
        const article = articleText(data.title)
        expect(article).toContain(body)
        const metadata = article.slice(0, article.indexOf(body))
        const link = data.links?.[0]
        expect(metadata.match(/^Link:.*$/gm) ?? []).toEqual(link ? [`Link: [${escapeTitle(link.label)}](${link.url})`] : [])
        const evidence = [...(content.match(fences) ?? []), ...(content.match(/\$\$[\s\S]*?\$\$/g) ?? [])]
        for (const block of evidence) expect(article).toContain(block)
    })
    it.each(articles)('$section/$slug keeps its headings below its title and preserves each media alternative', ({ file }) => {
        const { data, content } = matter(fs.readFileSync(file, 'utf8'))
        const article = articleText(data.title)
        expect(article.replace(fences, '')).not.toMatch(/^#{1,3} /m)
        checkOutline(content, article, 4)
        for (const [tag] of content.replace(fences, '').matchAll(/<(?:Figure|Drawing|Video)\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
            const alt = tag.match(/\salt\s*=\s*(["'])([\s\S]*?)\1/)?.[2]
            expect(alt, tag).toBeTruthy()
            expect(article).toContain(`![${alt}](`)
        }
    })
    it('shifts headings up to level six and leaves code unchanged', () => {
        const code = '```sh\n# Shell comment\n```\n\n~~~md\n## Example\n~~~'
        withGeneratedSite({
            'content/projects/example.mdx': matter.stringify(`## Start\n\n${code}\n\n##### End`, { title: 'Example' }),
        }, ({ generate, read }) => {
            generate('--skip-sitemap')
            const text = read('public/llms-full.txt')
            expect(text).toContain(`#### Start\n\n${code}\n\n###### End`)
        })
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
        const body = full.split('## About\n')[1].split('\n## Projects\n')[0]
        expect(body).toContain(absolutizeLocalLinks(nestHeadings(stripMdxComponents(content), 3)))
        checkOutline(content, body, 3)
        expect(full).not.toMatch(/<\/?(?:Intro|AboutCard)\b/)
    })
})

it('unwraps article rows, sides, bands and code disclosures while preserving drawings', () => {
    const source = '<Row>Text.<Side><Drawing name="memory-index" alt="Index" height={184} caption="Lookup." /></Side></Row>\n<Band><MoreCode label="Show code">Example.</MoreCode></Band>'
    expect(stripMdxComponents(source)).toBe('Text.![Index](/images/research/memory-index.svg)\n\n*Lookup.*\nExample.')
})

it('escapes brackets in the title and the first link label without a description', () => {
    withGeneratedSite({
        'content/research/brackets.mdx': matter.stringify('Text.', {
            title: 'Arrays [part 1]',
            links: [{ label: 'Tool [1]', url: 'https://example.com/' }, { label: 'Other', url: 'https://example.org/' }],
        }),
    }, ({ generate, read }) => {
        generate('--skip-sitemap')
        const entry = listEntries(read('public/llms.txt')).find(line => line.includes('/research/brackets/'))
        expect(entry).toBe('- [Arrays \\[part 1\\]](https://darce.xyz/research/brackets/)')
        expect(entry).toMatch(entryPattern)
        expect(read('public/llms-full.txt').match(/^Link:.*$/gm)).toEqual(['Link: [Tool \\[1\\]](https://example.com/)'])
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

describe.each(['research', 'projects'])('content/%s', folder => {
    it.each(['Artist credit', 'A red canvas'])('exports the masthead once with caption "%s"', caption => {
        const masthead = { src: 'research/art.jpg', alt: 'A red canvas', caption }
        withGeneratedSite({
            [`content/${folder}/art.mdx`]: matter.stringify('Article text.', { title: 'Art', masthead }),
        }, ({ generate, read }) => {
            generate('--skip-sitemap')
            const article = read('public/llms-full.txt').split('### Art\n')[1].split('\n## ')[0].trim()
            const image = '![A red canvas](https://darce.xyz/images/research/art.jpg)'
            expect(article).toBe([image, caption === masthead.alt ? '' : `*${caption}*`, 'Article text.'].filter(Boolean).join('\n\n'))
        })
    })
})
