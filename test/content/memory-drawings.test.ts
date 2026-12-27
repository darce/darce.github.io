import fs from 'node:fs'

function drawing(name: string) {
    const svg = fs.readFileSync(`public/images/research/${name}.svg`, 'utf8')
    return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
}

function points(path: Element) {
    return Array.from(path.getAttribute('d')!.matchAll(/([\d.]+),([\d.]+)/g),
        ([, x, y]) => ({ x: Number(x), y: Number(y) }))
}

type Point = { x: number, y: number }

function length(a: Point, b: Point) {
    return Math.hypot(a.x - b.x, a.y - b.y)
}

describe.each(['', '-dark'])('memory drawings %s', suffix => {
    it('fits ten average packets along each axis of the median task', () => {
        const root = drawing('econ-tokens' + suffix)
        const faces = [...root.querySelectorAll('path[stroke-width="1.25"]')].map(points)
        expect(faces).toHaveLength(6)
        function dimensions(top: Point[], front: Point[]) {
            return [length(top[0], top[1]), length(top[0], top[3]), length(front[0], front[3])]
        }
        const task = dimensions(faces[0], faces[1])
        const packet = dimensions(faces[3], faces[4])
        // The SVG rounds each projected endpoint to a tenth of a unit.
        task.forEach((edge, i) => {
            expect(Math.abs(edge / 10 - packet[i])).toBeLessThan(0.15)
            expect(Math.abs(packet[i] - packet[0])).toBeLessThan(0.15)
        })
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
