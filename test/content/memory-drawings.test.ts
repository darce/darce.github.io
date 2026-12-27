import fs from 'node:fs'

function drawing(name: string) {
    const svg = fs.readFileSync(`public/images/research/${name}.svg`, 'utf8')
    return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
}

it('compares one average packet with 40 by 25 equal squares for the median task', () => {
    const root = drawing('econ-tokens')
    expect(root.querySelector('pattern')).toBeNull()
    const squares = [...root.querySelectorAll('path')]
    expect(squares).toHaveLength(1001)
    expect(root.querySelectorAll('path[stroke="#d9253f"]')).toHaveLength(1)

    const field = new Set<string>()
    for (const square of squares) {
        const position = square.getAttribute('d')!.match(/^M(\d+),(\d+)h2v2h-2Z$/)
        expect(position).toBeTruthy()
        expect(square.getAttribute('stroke-width')).toBe('2')
        if (square.getAttribute('stroke') === '#171920') field.add(`${position![1]},${position![2]}`)
    }
    for (let row = 0; row < 25; row++) {
        for (let column = 0; column < 40; column++) {
            expect(field.has(`${1 + column * 8},${41 + row * 8}`)).toBe(true)
        }
    }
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
