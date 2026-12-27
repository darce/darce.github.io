import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import Footer from '../../components/layout/Footer/Footer'
import { getMdxContent } from '../../lib/getMdxContent'

it('lists each footer link in its own item without text separators', async () => {
    const { parsedMdxArray } = await getMdxContent({ subDir: 'footer' })
    render(<Footer footerData={parsedMdxArray} />)

    const footer = screen.getByRole('contentinfo')
    const list = within(footer).getByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items.map(item => within(item).getByRole('link').textContent)).toEqual([
        'Privacy', 'Contact', 'Page list for AI',
    ])
    expect(footer).not.toHaveTextContent(/[|·]/)
})
