import fs from 'fs'
import path from 'path'

const articles = [
    ...fs.readdirSync('content/projects').filter(file => file.endsWith('.mdx')).map(file => 'projects/' + file),
    'research/visual-search-workbench-process.mdx',
    'research/visual-search-workbench-screen-reference.mdx',
]

function drawing(folder: string, name: string) {
    const svg = fs.readFileSync(path.join('public/images', folder, name + '.svg'), 'utf8')
    return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
}

for (const article of articles) {
    const mdx = fs.readFileSync(path.join('content', article), 'utf8')
    for (const [tag] of mdx.matchAll(/<Drawing\b[^>]*>/g)) {
        const name = tag.match(/\bname="([^"]+)"/)?.[1]
        const folder = tag.match(/\bfolder="([^"]+)"/)?.[1] ?? 'research'
        const height = tag.match(/\bheight=\{(\d+)\}/)?.[1]
        it(`${article} reserves the height of both ${name} drawings`, () => {
            if (!name || !height) throw new Error(tag)
            for (const suffix of ['', '-dark']) {
                const svg = drawing(folder, name + suffix)
                expect(svg.getAttribute('height')).toBe(height)
                expect(svg.getAttribute('viewBox')).toBe(`0 0 336 ${height}`)
            }
        })
    }
}

it.each([
    ['search-map', '#b91c34', '#e7eaef'],
    ['search-map-dark', '#ff5270', '#13151a'],
])('%s has six selected pins and six photographs', (name, accent, paper) => {
    const svg = drawing('research', name)
    expect(svg.querySelectorAll(`path[fill="${accent}"]`)).toHaveLength(6)
    // Each print has one inset four-sided picture frame. The sun has more vertices.
    const details = svg.querySelectorAll(`path[fill="${paper}"][stroke-width="0.75"]`)
    const frames = [...details].filter(node => node.getAttribute('d')?.split(',').length === 5)
    expect(frames).toHaveLength(6)
})
