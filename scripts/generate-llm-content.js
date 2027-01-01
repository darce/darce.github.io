const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const matter = require('gray-matter')
const { formatFigure, stripMdxComponents } = require('./lib/strip-mdx-components')

const SITE_URL = 'https://darce.xyz'
const SITE_NAME = 'Daniel Arcé'
const SITE_DESCRIPTION = require('../lib/siteMeta.json').description
const CONTACT = {
    email: 'daniel.arce@gmail.com',
    github: 'https://github.com/darce',
    linkedin: 'https://www.linkedin.com/in/danarce/',
}

const CONTENT_DIR = path.join(__dirname, '..', 'content')
const PUBLIC_DIR = path.join(__dirname, '..', 'public')

// The title is the word that the navigation of the site uses (lib/routes.ts).
const STATIC_PAGES = [
    { loc: '/', title: 'Home', priority: '1.0', label: 'What Daniel Arcé builds and for whom, with selected projects' },
    { loc: '/work/', title: 'Work', priority: '0.9', label: 'All projects: websites and products made with teams, his own tools, and software for archives and exhibitions' },
    { loc: '/about/', title: 'About', priority: '0.8', label: 'What he has done, what he works on now, and how to reach him' },
    { loc: '/research/', title: 'Research', priority: '0.7', label: 'Essays and studies from his own daily work' },
    { loc: '/privacy/', title: 'Privacy', priority: '0.3', label: 'Privacy policy' },
]

// ---------------------------------------------------------------------------
// Read content
// ---------------------------------------------------------------------------

function readSection(subDir) {
    const dir = path.join(CONTENT_DIR, subDir)
    if (!fs.existsSync(dir)) return []

    return fs.readdirSync(dir)
        .filter(f => f.endsWith('.mdx'))
        .map(f => {
            const filePath = path.join(dir, f)
            const raw = fs.readFileSync(filePath, 'utf-8')
            const { data, content } = matter(raw)
            const slug = f.replace('.mdx', '')
            return { slug, data, content, section: subDir }
        })
        .sort((a, b) => (a.data.index ?? 0) - (b.data.index ?? 0))
}

// ---------------------------------------------------------------------------
// Generate llms.txt
// ---------------------------------------------------------------------------

/** One list entry in the format of llmstxt.org: a link with a name, then optional notes. */
function llmsEntry(title, url, notes) {
    const name = title.replace(/[[\]]/g, '\\$&')
    return `- [${name}](${url})${notes ? `: ${notes}` : ''}`
}

function generateLlmsTxt(projects, research) {
    const lines = [
        `# ${SITE_URL.replace('https://', '')}`,
        `> The portfolio of ${SITE_NAME}: what he built, what he wrote about it, and how to reach him.`,
        `> ${SITE_DESCRIPTION}`,
        '',
        '## Pages',
        ...STATIC_PAGES
            .filter(p => p.loc !== '/privacy/')
            .map(p => llmsEntry(p.title, `${SITE_URL}${p.loc}`, p.label)),
        llmsEntry('Full text', `${SITE_URL}/llms-full.txt`, 'The full text of the About page, the projects and the research, in one plain-text file'),
        '',
        '## Projects',
        ...projects.map(p => llmsEntry(p.data.title, `${SITE_URL}/projects/${p.slug}/`, p.data.description)),
        '',
        '## Research',
        ...research.map(r => llmsEntry(r.data.title, `${SITE_URL}/research/${r.slug}/`, r.data.description)),
        '',
        '## Contact',
        llmsEntry('Email', `mailto:${CONTACT.email}`),
        llmsEntry('GitHub', CONTACT.github),
        llmsEntry('LinkedIn', CONTACT.linkedin),
        '',
    ]
    return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Generate llms-full.txt
// ---------------------------------------------------------------------------

function absolutizeLocalLinks(content, siteUrl = SITE_URL) {
    const protectedCode = []
    let marker = '\uE000'
    while (content.includes(marker)) marker += '\uE000'
    const protect = code => {
        const placeholder = `${marker}${protectedCode.length}\uE001`
        protectedCode.push(code)
        return placeholder
    }
    const baseUrl = siteUrl.replace(/\/$/, '')
    return content
        .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm, protect)
        .replace(/`[^`\n]+`/g, protect)
        .replace(/\]\(\/(?!\/)([^)\s]+)/g, `](${baseUrl}/$1`)
        .replace(new RegExp(`${marker}(\\d+)\uE001`, 'g'), (_, index) => protectedCode[Number(index)])
}

function generateLlmsFullTxt(projects, research, about) {
    const sections = []

    sections.push(`# ${SITE_NAME}`)
    sections.push(SITE_DESCRIPTION)
    sections.push('')

    // About
    if (about.length > 0) {
        sections.push('## About')
        sections.push(absolutizeLocalLinks(stripMdxComponents(about[0].content), SITE_URL))
        sections.push('')
    }

    // Projects
    sections.push('## Projects')
    sections.push('')
    for (const p of projects) {
        sections.push(`### ${p.data.title}`)
        if (p.data.subtitle) sections.push(`*${p.data.subtitle}*`)
        if (p.data.year) sections.push(`Year: ${p.data.year}`)
        if (p.data.tags?.length) sections.push(`Tags: ${p.data.tags.join(', ')}`)
        if (p.data.description) sections.push(`Summary: ${p.data.description}`)
        if (p.data.details) sections.push(p.data.details)
        sections.push('')
        if (p.data.masthead) {
            sections.push(absolutizeLocalLinks(formatFigure(p.data.masthead)), '')
        }
        sections.push(absolutizeLocalLinks(stripMdxComponents(p.content), SITE_URL))
        sections.push('')
    }

    // Research
    sections.push('## Research')
    sections.push('')
    for (const r of research) {
        sections.push(`### ${r.data.title}`)
        if (r.data.subtitle) sections.push(`*${r.data.subtitle}*`)
        if (r.data.tags?.length) sections.push(`Tags: ${r.data.tags.join(', ')}`)
        if (r.data.description) sections.push(`Summary: ${r.data.description}`)
        if (r.data.details) sections.push(r.data.details)
        sections.push('')
        if (r.data.masthead) {
            sections.push(absolutizeLocalLinks(formatFigure(r.data.masthead)), '')
        }
        sections.push(absolutizeLocalLinks(stripMdxComponents(r.content), SITE_URL))
        sections.push('')
    }

    return sections.join('\n')
}

// ---------------------------------------------------------------------------
// Generate sitemap.xml
// ---------------------------------------------------------------------------

const REPO_ROOT = path.join(__dirname, '..')
const gitDateCache = new Map()

/** Last commit date (YYYY-MM-DD) touching relPath, so lastmod only moves when
 *  the content does. CI must check out full history (fetch-depth: 0) or every
 *  shallow clone collapses these to null. */
function gitLastModified(relPath) {
    if (gitDateCache.has(relPath)) return gitDateCache.get(relPath)
    let date = null
    try {
        date = execSync(`git log -1 --format=%cs -- "${relPath}"`, {
            cwd: REPO_ROOT,
            encoding: 'utf-8',
        }).trim() || null
    } catch {
        date = null
    }
    gitDateCache.set(relPath, date)
    return date
}

function generateSitemap(projects, research) {
    const repoDate = gitLastModified('.')
    const lastmodFor = (relPath) => {
        const date = relPath ? gitLastModified(relPath) : repoDate
        if (date) return date
        console.warn(`sitemap: no git date for ${relPath || 'repo'}, falling back to build date`)
        return new Date().toISOString().split('T')[0]
    }

    const staticPages = STATIC_PAGES.map(p => ({ ...p, lastmod: lastmodFor(null) }))
    const dynamicPages = [
        ...projects.map(p => ({ loc: `/projects/${p.slug}/`, priority: '0.6', lastmod: lastmodFor(`content/projects/${p.slug}.mdx`) })),
        ...research.map(r => ({ loc: `/research/${r.slug}/`, priority: '0.6', lastmod: lastmodFor(`content/research/${r.slug}.mdx`) })),
    ]

    const allPages = [...staticPages, ...dynamicPages]
    const urls = allPages
        .map(({ loc, priority, lastmod }) =>
            `  <url>\n    <loc>${SITE_URL}${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <priority>${priority}</priority>\n  </url>`
        )
        .join('\n')

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
    const projects = readSection('projects')
    const research = readSection('research')
    const about = readSection('about')

    const llmsTxt = generateLlmsTxt(projects, research)
    const llmsFullTxt = generateLlmsFullTxt(projects, research, about)

    fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llmsTxt)
    fs.writeFileSync(path.join(PUBLIC_DIR, 'llms-full.txt'), llmsFullTxt)

    console.log(`Generated llms.txt (${llmsTxt.length} bytes)`)
    console.log(`Generated llms-full.txt (${llmsFullTxt.length} bytes)`)
    // Test prerequisites still refresh both text exports, but must not rewrite
    // canonical history-derived dates in a shallow or synthetic lane checkout.
    // Production generation (including prebuild) retains sitemap generation.
    if (!process.argv.includes('--skip-sitemap')) {
        fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), generateSitemap(projects, research))
        console.log(`Generated sitemap.xml (${STATIC_PAGES.length + projects.length + research.length} URLs)`)
    }
}

if (typeof module !== 'undefined') {
    module.exports = { absolutizeLocalLinks }
}
if (typeof module === 'undefined' || require.main === module) {
    main()
}
