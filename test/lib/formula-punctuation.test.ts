import { expect, it } from 'vitest'
import { rehypeFormulaPunctuation } from '../../lib/rehypeFormulaPunctuation'

const formula = () => ({ type: 'element', properties: { className: ['math', 'math-inline'] }, children: [{ type: 'text', value: 'x' }] })
const text = (value: string) => ({ type: 'text', value })

it.each([
    [', then y', 'x,', ' then y'],
    ['-axis. As', 'x-axis.', ' As'],
    [' and y', 'x', ' and y'],
])('keeps the punctuation of %j with its formula', (after, inside, outside) => {
    const math = formula()
    const rest = text(after)
    rehypeFormulaPunctuation()({ type: 'root', children: [{ type: 'element', children: [math, rest] }] })
    expect(math.children.map(child => child.value).join('')).toBe(inside)
    expect(rest.value).toBe(outside)
})
