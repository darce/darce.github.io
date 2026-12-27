import fs from 'fs'
import path from 'path'

// A drawing has its real size on every screen, so it must fit a 360px phone.
const DRAWINGS = [
    ...['memory-loop', 'memory-vector', 'memory-layers', 'memory-boundary', 'memory-window'].map(name => `research/${name}`),
    ...['workbay-journey', 'workbay-uxmap'].map(name => `projects/${name}`),
    ...['econ-scale', 'econ-gap', 'econ-design'].map(name => `research/${name}`),
    ...['ccw', 'cw', 'apply', 'perspective', 'f-projection', 'combine-1', 'combine-2', 'combine-3', 'combine-4'].map(name => `research/rotation-${name}`),
]
const MAX_WIDTH = 312
const MIN_FONT_SIZE = 13
const MIN_INDEX_SIZE = 10
const CHARACTER = 0.61 // em, the widest font of the list
const MARGIN = 4

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]

describe.each(DRAWINGS)('%s.svg', name => {
    const svg = fs.readFileSync(path.join(process.cwd(), 'public/images', `${name}.svg`), 'utf8')
    const root = svg.match(/<svg\b[^>]*>/)![0]
    const width = Number(attribute(root, 'width'))
    const height = Number(attribute(root, 'height'))
    const labels = [...svg.matchAll(/(<text\b[^>]*>)([\s\S]*?)<\/text>/g)].map(([, tag, content]) => {
        // An index is a part of its label. The full size of each letter is a safe upper limit.
        const words = content.replace(/<\/?tspan\b[^>]*>/g, '')
        const size = Number(attribute(tag, 'font-size'))
        const length = [...words].length * size * CHARACTER
        const anchor = attribute(tag, 'text-anchor') ?? 'start'
        const left = Number(attribute(tag, 'x')) - length * ({ start: 0, middle: 0.5, end: 1 }[anchor] ?? NaN)
        const baseline = Number(attribute(tag, 'y'))
        return { tag, words, size, left, right: left + length, top: baseline - size * 0.8, bottom: baseline + size * 0.25 }
    })

    it('fits a phone at its real size', () => {
        const problems = []
        if (!(width <= MAX_WIDTH)) problems.push(`the width is ${width}, the limit is ${MAX_WIDTH}`)
        if (attribute(root, 'viewBox') !== `0 0 ${width} ${height}`) problems.push('the viewBox and the size differ')
        expect(problems).toEqual([])
    })

    it('has readable labels', () => {
        expect(labels).not.toHaveLength(0)
        expect(labels.flatMap(({ tag, words, size }) => [
            ...(size >= MIN_FONT_SIZE ? [] : [`"${words}" has the font size ${size}, the minimum is ${MIN_FONT_SIZE}`]),
            ...(/font-weight/.test(tag) ? [`"${words}" has a font weight`] : []),
            ...(/;|—/.test(words) ? [`"${words}" holds a semicolon or an em dash`] : []),
        ])).toEqual([])
    })

    it('keeps its labels inside the plate and apart from each other', () => {
        const inside = (label: typeof labels[number]) => label.left >= MARGIN && label.right <= width - MARGIN
            && label.top >= MARGIN && label.bottom <= height - MARGIN
        expect(labels.flatMap((a, index) => [
            ...(inside(a) ? [] : [`"${a.words}" is less than ${MARGIN}px from the edge of the plate`]),
            ...labels.slice(index + 1)
                .filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
                .map(b => `"${a.words}" and "${b.words}" overlap`),
        ])).toEqual([])
    })
})

// A <pattern> is no option: some browsers round its tile to whole pixels, and the field then holds more squares.
it('draws the 300,000 tokens of the task as 40 x 25 = 1,000 squares', () => {
    const svg = fs.readFileSync(path.join(process.cwd(), 'public/images/research/econ-scale.svg'), 'utf8')
    expect(svg).not.toMatch(/<pattern\b/)
    const fields = [...svg.matchAll(/<path\b[^>]*stroke-dasharray[^>]*>/g)]
    expect(fields).toHaveLength(1)
    const field = fields[0][0]
    const [dash, gap] = attribute(field, 'stroke-dasharray')!.split(' ').map(Number)
    expect(attribute(field, 'stroke-width')).toBe(String(dash))
    expect(attribute(field, 'stroke-linecap')).toBeUndefined()

    const lines = [...attribute(field, 'd')!.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)/g)].map(line => line.slice(1).map(Number))
    expect(lines.map(([, y]) => y)).toEqual(lines.map((_, row) => lines[0][1] + row * (dash + gap)))
    // The last square of a line is whole, and no gap follows it.
    const squares = lines.map(([, , length]) => (length + gap) / (dash + gap))
    expect(new Set(squares)).toEqual(new Set([40]))
    expect(lines).toHaveLength(25)
    expect(squares.reduce((sum, count) => sum + count, 0)).toBe(1000)
})

it.each([1, 2, 3, 4])('writes the name of the turn in combine-%i with a small, lower index', step => {
    const svg = fs.readFileSync(path.join(process.cwd(), 'public/images/research', `rotation-combine-${step}.svg`), 'utf8')
    const [, index, axis] = svg.match(/>R(<tspan\b[^>]*>)([xz])<\/tspan><\/text>/)!
    expect(axis).toBe(step === 1 || step === 4 ? 'z' : 'x')
    expect(Number(attribute(index, 'dy'))).toBeGreaterThan(0)
    expect(Number(attribute(index, 'font-size'))).toBeGreaterThanOrEqual(MIN_INDEX_SIZE)
    expect(Number(attribute(index, 'font-size'))).toBeLessThan(MIN_FONT_SIZE)
})

// The rules of the text: x points right, y to the back and z up, and every turn follows the right hand.
describe('the letter L in the four drawings of two turns', () => {
    type Point = [number, number, number]
    const aroundZ = ([x, y, z]: Point): Point => [-y, x, z]
    const aroundX = ([x, y, z]: Point): Point => [x, -z, y]
    const view = ([x, y, z]: Point) => [148 + 98 * (x + 0.42 * y), 172 - 98 * (z + 0.42 * y)]
    const start: Point[] = [[0, 0, 0], [0.8, 0, 0], [0.8, 0.36, 0], [0.36, 0.36, 0], [0.36, 1.32, 0], [0, 1.32, 0]]
    const turned = start.map(aroundZ)
    const tipped = start.map(aroundX)

    it.each([
        ['combine-1', start, turned],
        ['combine-2', turned, turned.map(aroundX)],
        ['combine-3', start, tipped],
        ['combine-4', tipped, tipped.map(aroundZ)],
    ])('%s shows the position before and after the turn', (name, before, after) => {
        const svg = fs.readFileSync(path.join(process.cwd(), 'public/images/research', `rotation-${name}.svg`), 'utf8')
        const polygons = svg.match(/<polygon\b[^>]*>/g)!
        const shapes = [
            [before, polygons.filter(tag => attribute(tag, 'stroke-dasharray'))],
            [after, polygons.filter(tag => attribute(tag, 'stroke') === '#d9253f')],
        ] as const
        for (const [corners, tags] of shapes) {
            expect(tags).toHaveLength(1)
            const points = attribute(tags[0], 'points')!.split(' ').map(point => point.split(',').map(Number))
            expect(points).toHaveLength(corners.length)
            const distances = corners.map(view).flatMap(([x, y], index) => [Math.abs(points[index][0] - x), Math.abs(points[index][1] - y)])
            expect(Math.max(...distances)).toBeLessThanOrEqual(0.06)
        }
    })
})
