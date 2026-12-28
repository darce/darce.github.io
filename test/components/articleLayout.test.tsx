import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fireEvent, render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ProjectDetails from '../../components/features/ProjectDetails/ProjectDetails'
import { parseMarkdownFile } from '../../lib/markdownUtils'

vi.mock('../../components/common/ImageViewer/ImageViewer', () => ({
    default: ({ src }: { src: string }) => <dialog>{src}</dialog>,
}))

async function renderArticle(body: string, layout = 'steps') {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'article-layout-'))
    try {
        const dir = path.join(root, 'content', 'research')
        fs.mkdirSync(dir, { recursive: true })
        const file = path.join(dir, 'sample.mdx')
        fs.writeFileSync(file, `---
title: Sample
subtitle: Example
articleLayout: ${layout}
---
${body}`)
        const { metaData, mdxSource } = await parseMarkdownFile(file)
        if (!mdxSource) throw new Error('Missing MDX')
        const result = render(<div className="theme--dark">
            <ProjectDetails project={{ slug: 'sample', metaData, mdxSource }} />
        </div>)
        return result.container.querySelector(`[data-article-layout="${layout}"]`)!
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
}

it('groups prose before Side and keeps unpaired prose in a single cell', async () => {
    const body = await renderArticle(`<Row>

## Heading

<span id="old-heading"></span>

<Side>

$$
x > y
$$

</Side>

After the formula.

</Row>

<Row>

By itself.

</Row>`)
    const [row, single] = body.firstElementChild!.children
    expect(row.children).toHaveLength(3)
    expect(row.children[0].querySelector('h2')).toHaveTextContent('Heading')
    expect(row.children[0].querySelector('h2 + span')).toHaveAttribute('id', 'old-heading')
    expect(row.children[0].querySelector('p')).toBeNull()
    expect(row.children[1].querySelector('p')).toHaveTextContent('After the formula.')
    expect(row.children[2].querySelector('.math-display')).toHaveAttribute('tabindex', '0')
    expect(single.children).toHaveLength(1)
    expect(single.querySelector('p')).toHaveTextContent('By itself.')
})

it('starts a heading-free row with its paragraph and keeps later headings there', async () => {
    const body = await renderArticle(`<Row>

Opening paragraph.

### Later heading

<Side>

Beside the opening.

</Side>

</Row>`)
    const row = body.querySelector('[data-article-row]')!
    expect(row.children).toHaveLength(2)
    expect(row.children[0].firstElementChild).toHaveTextContent('Opening paragraph.')
    expect(row.children[0].querySelector('h3')).toHaveTextContent('Later heading')
    expect(row.children[1]).toHaveAttribute('data-article-side')
})

it('reserves both theme variants and opens the active drawing in the viewer', async () => {
    const body = await renderArticle('<Drawing name="angle" height={244} alt="Angle" />')
    const images = body.querySelectorAll('img')
    expect([...images].map(image => image.getAttribute('src'))).toEqual([
        '/images/research/angle.svg', '/images/research/angle-dark.svg',
    ])
    expect(images[0].className).toMatch(/light/)
    expect(images[1].className).toMatch(/dark/)
    // Vitest stubs CSS modules, so check the visibility rules in compiled Sass.
    const sass = createRequire(import.meta.url)('sass') as typeof import('sass')
    const { css } = sass.compile('components/features/ProjectDetails/ArticleLayout.module.scss', {
        logger: sass.Logger.silent,
    })
    expect(css).toMatch(/\.drawing img\.dark\s*\{\s*display: none/)
    expect(css).toMatch(/:global\(\.theme--dark\) \.drawing img\.light\s*\{\s*display: none/)
    expect(css).toMatch(/:global\(\.theme--dark\) \.drawing img\.dark\s*\{\s*display: block/)
    const print = css.split('@media print').at(-1)!
    expect(print).toMatch(/\.projectDetails \.drawing img\.light\s*\{\s*display: block/)
    expect(print).toMatch(/\.projectDetails \.drawing img\.dark\s*\{\s*display: none/)
    expect(print).toMatch(/\.projectDetails pre\s*\{\s*white-space: pre-wrap;\s*overflow-wrap: anywhere/)
    expect(images[0]).not.toHaveAttribute('loading', 'lazy')
    expect(images[1]).toHaveAttribute('loading', 'lazy')
    for (const image of images) {
        expect(image).toHaveAttribute('width', '336')
        expect(image).toHaveAttribute('height', '244')
        expect(image).toHaveAttribute('alt', 'Angle')
    }
    expect(body.querySelector('figcaption')).toBeNull()
    fireEvent.click(images[1])
    expect(document.querySelector('dialog')).toHaveTextContent('research/angle-dark.svg')
})

it('uses native details and keeps only explicit captions in a study', async () => {
    const body = await renderArticle(`<Band>
<Figure src="sample.jpg" alt="Photograph" />
<Drawing name="line" folder="projects" height={100} alt="Line" caption="Scale" />
</Band>

<MoreCode label="Show the complete code">

\`\`\`ts
const x = 1
\`\`\`

</MoreCode>`, 'study')
    expect(body.querySelectorAll('figure')).toHaveLength(2)
    expect(body.querySelectorAll('figcaption')).toHaveLength(1)
    expect(body.querySelector('figcaption')).toHaveTextContent('Scale')
    expect(body.querySelector('details > summary')).toHaveTextContent('Show the complete code')
    expect(body.querySelector('details > pre code')).toHaveTextContent('const x = 1')
})
