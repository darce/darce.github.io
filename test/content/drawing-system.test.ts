import fs from 'fs'
import path from 'path'

const images = path.join(process.cwd(), 'public/images')
const read = (file: string) => fs.readFileSync(path.join(images, file), 'utf8')
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
const pairs = ['projects', 'research'].flatMap(folder => fs.readdirSync(path.join(images, folder))
    .filter(file => file.endsWith('-dark.svg'))
    .map(file => path.join(folder, file.slice(0, -'-dark.svg'.length))))

it('includes the rotation and order book drawings', () => {
    const names = ['directions', 'matrix', 'perspective', 'projection', 'turns'].map(name => 'rotation-' + name)
    expect(pairs).toEqual(expect.arrayContaining([...names, 'order-book-levels'].map(name => path.join('research', name))))
})

function bounds(label: Element) {
    const size = Number(label.getAttribute('font-size'))
    const baseline = Number(label.getAttribute('y'))
    const anchor = label.getAttribute('text-anchor') ?? 'start'
    const words = label.textContent ?? ''
    expect(words).not.toMatch(/[;—]/)
    // Conservative advance in the widest monospace fallback, including indices.
    const length = [...words].length * size * 0.61
    const left = Number(label.getAttribute('x')) - length * ({ start: 0, middle: 0.5, end: 1 }[anchor] ?? NaN)
    let bottom = baseline + size * 0.25
    expect(size).toBeGreaterThanOrEqual(13)
    for (const index of label.querySelectorAll('tspan')) {
        const indexSize = Number(index.getAttribute('font-size'))
        expect(indexSize).toBeGreaterThanOrEqual(10)
        bottom = Math.max(bottom, baseline + Number(index.getAttribute('dy')) + indexSize * 0.25)
    }
    return { words, left, right: left + length, top: baseline - 0.8 * size, bottom }
}

describe.each(pairs)('%s', name => {
    const light = read(name + '.svg')
    const dark = read(name + '-dark.svg')
    const root = parse(light)
    const height = Number(root.getAttribute('height'))

    it('changes only ink and accent between themes', () => {
        expect(root.tagName).toBe('svg')
        expect(root.getAttribute('width')).toBe('336')
        expect(height).toBeGreaterThan(0)
        expect(root.getAttribute('viewBox')).toBe(`0 0 336 ${height}`)
        expect(dark).toBe(light.replaceAll('#171920', '#e4e7ef').replaceAll('#d9253f', '#ff5270'))
        expect(root.querySelector('style, [style], [font-weight]')).toBeNull()
        for (const node of [root, ...root.querySelectorAll('*')]) {
            for (const property of ['fill', 'stroke', 'color']) {
                expect([null, 'none', '#171920', '#d9253f']).toContain(node.getAttribute(property))
            }
        }
        for (const rect of root.querySelectorAll('rect')) {
            expect(rect.getAttribute('width')).toBe('8')
            expect(rect.getAttribute('height')).toBe('8')
        }
    })

    it('keeps readable labels inside the canvas and apart', () => {
        const labels = Array.from(root.querySelectorAll('text'), bounds)
        for (const [i, a] of labels.entries()) {
            expect(a.left >= 0 && a.right <= 336 && a.top >= 0 && a.bottom <= height, a.words).toBe(true)
            for (const b of labels.slice(i + 1)) {
                expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
                    `"${a.words}" overlaps "${b.words}"`).toBe(true)
            }
        }
    })
})

it('projects both orders of right-handed quarter turns onto the same floor', () => {
    type Point = [number, number, number]
    const aroundZ = ([x, y, z]: Point): Point => [-y, x, z]
    const aroundX = ([x, y, z]: Point): Point => [x, -z, y]
    const start: Point[] = [[0, 0, 0], [0.8, 0, 0], [0.8, 0.36, 0], [0.36, 0.36, 0], [0.36, 1.32, 0], [0, 1.32, 0]]
    const floor: Point[] = [[-1.42, 0, 0], [1, 0, 0], [1, 1.42, 0], [-1.42, 1.42, 0]]
    const turned = start.map(aroundZ)
    const tipped = start.map(aroundX)
    const root = parse(read('research/rotation-turns.svg'))
    const polygons = root.querySelectorAll('polygon')
    expect(polygons).toHaveLength(12)
    for (const [column, poses] of [
        [start, turned, turned.map(aroundX)],
        [start, tipped, tipped.map(aroundZ)],
    ].entries()) {
        for (const [row, pose] of poses.entries()) {
            for (const [layer, shape] of [floor, pose].entries()) {
                const polygon = polygons[column * 6 + row * 2 + layer]
                expect(polygon.getAttribute('stroke')).toBe(row === 2 && layer === 1 ? '#d9253f' : '#171920')
                const points = polygon.getAttribute('points')!.split(' ').map(pair => pair.split(',').map(Number))
                expect(points).toHaveLength(shape.length)
                shape.forEach(([x, y, z], i) => {
                    const u = 74 + column * 176 + 51 * (x + 0.42 * y)
                    const v = 64 + row * 96 - 51 * (z + 0.42 * y)
                    expect(Math.abs(points[i][0] - u)).toBeLessThanOrEqual(0.06)
                    expect(Math.abs(points[i][1] - v)).toBeLessThanOrEqual(0.06)
                })
            }
        }
    }
})
