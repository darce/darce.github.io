import fs from 'fs'
import path from 'path'

// A drawing has its real size on every screen, so it must fit a 360px phone.
const DRAWINGS = [
    ...['memory-loop', 'memory-vector', 'memory-layers', 'memory-boundary', 'memory-window'].map(name => `research/${name}`),
    ...['workbay-journey', 'workbay-uxmap'].map(name => `projects/${name}`),
    ...['econ-scale', 'econ-gap', 'econ-design'].map(name => `research/${name}`),
]
const MAX_WIDTH = 312
const MIN_FONT_SIZE = 13
const CHARACTER = 0.61 // em, the widest font of the list
const MARGIN = 4

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]

describe.each(DRAWINGS)('%s.svg', name => {
    const svg = fs.readFileSync(path.join(process.cwd(), 'public/images', `${name}.svg`), 'utf8')
    const root = svg.match(/<svg\b[^>]*>/)![0]
    const width = Number(attribute(root, 'width'))
    const height = Number(attribute(root, 'height'))
    const labels = [...svg.matchAll(/(<text\b[^>]*>)([\s\S]*?)<\/text>/g)].map(([, tag, words]) => {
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
