import fs from 'fs'
import path from 'path'

const images = path.join(process.cwd(), 'public/images')
const read = (file: string) => fs.readFileSync(path.join(images, file), 'utf8')
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
const pairs = ['projects', 'research'].flatMap(folder => fs.readdirSync(path.join(images, folder))
    .filter(file => file.endsWith('.svg') && !file.endsWith('-card.svg') && !file.endsWith('-dark.svg'))
    .map(file => path.join(folder, file.slice(0, -'.svg'.length))))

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

const lightPalette = ['#171920', '#b91c34', '#e7eaef']
const darkPalette = ['#e4e7ef', '#ff5270', '#13151a']

function luminance(hex: string) {
    const [r, g, b] = [1, 3, 5].map(i => {
        const value = parseInt(hex.slice(i, i + 2), 16) / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe.each(pairs)('%s', name => {
    const light = read(name + '.svg')
    const dark = read(name + '-dark.svg')
    const root = parse(light)
    const height = Number(root.getAttribute('height'))

    it('changes only ink, accent and paper between themes', () => {
        expect(root.tagName).toBe('svg')
        expect(root.getAttribute('width')).toBe('336')
        expect(height).toBeGreaterThanOrEqual(120)
        expect(height).toBeLessThanOrEqual(290)
        expect(root.getAttribute('viewBox')).toBe(`0 0 336 ${height}`)
        expect(dark).toBe(lightPalette.reduce((svg, color, i) => svg.replaceAll(color, darkPalette[i]), light))
        expect(root.querySelector('style, [style], [font-weight], linearGradient, radialGradient, filter, [filter]')).toBeNull()
        for (const node of [root, ...root.querySelectorAll('*')]) {
            for (const property of ['fill', 'stroke', 'color']) {
                expect([null, 'none', ...lightPalette]).toContain(node.getAttribute(property))
            }
        }
    })

    it('keeps label contrast at least 4.5 to 1 in both themes', () => {
        for (const [svg, palette] of [[root, lightPalette], [parse(dark), darkPalette]] as const) {
            const background = luminance(palette[2])
            for (const label of svg.querySelectorAll('text, tspan')) {
                const fill = label.closest('[fill]')?.getAttribute('fill')
                expect(palette).toContain(fill)
                const ink = luminance(fill!)
                const ratio = (Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05)
                expect(ratio, label.textContent ?? '').toBeGreaterThanOrEqual(4.5)
            }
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
    // Rotate the exposed face, four units above the floor, about the same pivot.
    const outline = [[0, 0], [0.8, 0], [0.8, 0.36], [0.36, 0.36], [0.36, 1.32], [0, 1.32]]
    const start = outline.map(([x, y]): Point => [32 * x, 32 * y, 4])
    const floor: Point[] = [[-39, -39, 0], [39, -39, 0], [39, 39, 0], [-39, 39, 0]]
    const turned = start.map(aroundZ)
    const tipped = start.map(aroundX)
    const root = parse(read('research/rotation-turns.svg'))
    const faces = Array.from(root.querySelectorAll('path[d$="Z"]'), face => ({
        stroke: face.getAttribute('stroke'),
        points: face.getAttribute('d')!.slice(1, -1).split(/[L ]/).map(pair => pair.split(',').map(Number)),
        thin: face.getAttribute('stroke-width') === '0.75',
    }))
    const floors = faces.filter(face => face.thin && face.points.length === 4)
    const plates = faces.filter(face => face.points.length === 6)
    expect(floors).toHaveLength(6)
    expect(plates).toHaveLength(6)
    const arrows = faces.filter(face => face.thin && face.points.length === 3)
    expect(arrows).toHaveLength(3)
    const [origin, x, , y] = floors[0].points
    const directions = [x, y].map(end => end.map((value, i) => (value - origin[i]) / 78))
    directions.push([0, -1])
    for (const [index, arrow] of arrows.entries()) {
        const [tip, left, right] = arrow.points
        // Each arrowhead extends eight units from the middle of its base.
        directions[index].forEach((direction, axis) => {
            const extent = tip[axis] - (left[axis] + right[axis]) / 2
            expect(Math.abs(extent - 8 * direction)).toBeLessThan(0.12)
        })
    }
    for (const [column, poses] of [
        [start, turned, turned.map(aroundX)],
        [start, tipped, tipped.map(aroundZ)],
    ].entries()) {
        for (const [row, pose] of poses.entries()) {
            const index = column * 3 + row
            const placed = pose.map(([x, y, z]): Point => [x + 8, y - 18, z])
            for (const [face, shape] of [[floors[index], floor], [plates[index], placed]] as const) {
                expect(face.stroke).toBe(row === 2 && !face.thin ? '#b91c34' : '#171920')
                expect(face.points).toHaveLength(shape.length)
                shape.forEach(([x, y, z], i) => {
                    const u = 1 + column * 178 + (78 + x + y) * Math.sqrt(3) / 2
                    const v = 59.4 + row * 92 + (x - y) / 2 - z
                    expect(Math.abs(face.points[i][0] - u)).toBeLessThanOrEqual(0.06)
                    expect(Math.abs(face.points[i][1] - v)).toBeLessThanOrEqual(0.06)
                })
            }
        }
    }
})
