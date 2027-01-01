import { createRequire } from 'node:module'
import { expect, it } from 'vitest'

const { stripMdxComponents } = createRequire(import.meta.url)('../../scripts/lib/strip-mdx-components.js') as {
    stripMdxComponents: (content: string) => string
}

it('unwraps the layout while preserving prose, formulas and literal code', () => {
    const code = '```tsx\nconst row = <Row><Side /></Row>\n```'
    const formula = '$$\nx > y\n$$'
    const source = `<Row>

## Compare

<Side>

${formula}

<MoreCode label="Show x > y">

${code}

</MoreCode>

</Side>

</Row>

<Band>
<Figure src="projects/sample.jpg" alt="x > y" />
</Band>`
    expect(stripMdxComponents(source)).toBe(`## Compare\n\n${formula}\n\n${code}\n\n![x > y](/images/projects/sample.jpg)`)
})

it('exports the light drawing and only an explicit caption', () => {
    expect(stripMdxComponents(`<Drawing name="angle" height={244} alt="a > b" />

<Drawing folder='projects' name='line' alt='Line' caption='b > c' />`))
        .toBe('![a > b](/images/research/angle.svg)\n\n![Line](/images/projects/line.svg)\n\n*b > c*')
})

it.each([1, 2, 3, 4, 5, 6])('preserves the level of h%i outside code', level => {
    const heading = `<h${level} id="example">An <em>example</em></h${level}>`
    const code = '```html\n' + heading + '\n```'
    expect(stripMdxComponents(`<section>${heading}Body.</section>\n\n${code}`))
        .toBe(`${'#'.repeat(level)} An example\n\nBody.\n\n${code}`)
})

it('keeps the address of a link with attributes before and after href', () => {
    const source = '<small>Portrait by <a class="credit" href="https://example.com/" rel="author">Liam Maloney</a>.</small>'
    expect(stripMdxComponents(source)).toBe('Portrait by [Liam Maloney](https://example.com/).')
})
