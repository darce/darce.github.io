import fs from 'node:fs'

function drawing(name: string) {
    const svg = fs.readFileSync(`public/images/research/${name}.svg`, 'utf8')
    return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
}

function points(path: Element) {
    return Array.from(path.getAttribute('d')!.matchAll(/([\d.]+),([\d.]+)/g),
        ([, x, y]) => ({ x: Number(x), y: Number(y) }))
}

describe.each(['', '-dark'])('memory drawings %s', suffix => {
    it('shows 1,000 equal tiles with one red tile for the average packet', () => {
        const root = drawing('econ-tokens' + suffix)
        const lines = [...root.querySelectorAll('path[stroke-width="0.75"][d*="L"]')].map(points)
        const depth = 1 + lines.filter(([a, b]) => b.y > a.y).length
        const width = 1 + lines.filter(([a, b]) => b.y < a.y).length
        expect([depth, width]).toEqual([25, 40])
        expect(depth * width).toBe(1000)

        const floor = points(root.querySelector('path')!)
        const accent = [...root.querySelectorAll('text')].find(t => t.textContent === 'Average packet')!.getAttribute('fill')
        const tiles = root.querySelectorAll(`path[fill="${accent}"]`)
        expect(tiles).toHaveLength(1)
        const tile = points(tiles[0])
        for (const [end, count] of [[1, depth], [3, width]]) {
            for (const axis of ['x', 'y'] as const) {
                const step = (floor[end][axis] - floor[0][axis]) / count
                expect(Math.abs(tile[end][axis] - tile[0][axis] - step)).toBeLessThan(0.11)
            }
        }
    })

    it('places the question at 0.12 depth and 0.36 width on the map', () => {
        const root = drawing('memory-search' + suffix)
        const [origin, far, , right] = points(root.querySelector('path')!)
        const accent = [...root.querySelectorAll('text')].find(t => t.textContent === 'Question')!.getAttribute('fill')
        const [foot, head] = points(root.querySelector(`path[stroke="${accent}"][stroke-width="1.25"]`)!)
        expect(head.x).toBe(foot.x)
        expect(head.y).toBeLessThan(foot.y)
        for (const axis of ['x', 'y'] as const) {
            const expected = origin[axis] + 0.12 * (far[axis] - origin[axis]) + 0.36 * (right[axis] - origin[axis])
            expect(Math.abs(foot[axis] - expected)).toBeLessThan(0.11)
        }
    })
})

it.each(['economics-of-agent-memory', 'agent-memory', 'interrogating-agent-memory'])(
    '%s reserves the height of both themes for each drawing',
    slug => {
        const source = fs.readFileSync(`content/research/${slug}.mdx`, 'utf8')
        const tags = source.match(/<Drawing\b[^>]*>/g) ?? []
        expect(tags.length).toBeGreaterThan(0)
        for (const tag of tags) {
            const name = tag.match(/\bname="([^"]+)"/)![1]
            const height = tag.match(/\bheight=\{(\d+)\}/)![1]
            for (const suffix of ['', '-dark']) {
                expect(drawing(name + suffix).getAttribute('height')).toBe(height)
            }
        }
    },
)
