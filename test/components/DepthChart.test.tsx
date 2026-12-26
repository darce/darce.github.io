import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import DepthChart from '../../components/features/OrderBook/components/DepthChart'

const level = (price: number, size: number) => ({ price, size })

/** The rows of the chart. The first cell is the bid, the last cell is the ask. */
const rows = () => [...screen.getByRole('heading', { name: 'Order Book Depth' }).nextElementSibling!.children] as HTMLElement[]
const bar = (cell: Element) => (cell.matches('[style*="width"]') ? cell : cell.querySelector('[style*="width"]')) as HTMLElement | null

describe('DepthChart', () => {
    it.each([
        ['fewer bids than asks', 1, 3],
        ['fewer asks than bids', 3, 1],
        ['no bids', 0, 2],
        ['no asks', 2, 0],
    ])('keeps every level and its side with %s', (_, bidCount, askCount) => {
        const bids = Array.from({ length: bidCount }, (_, index) => level(20 - index, 100 + index))
        const asks = Array.from({ length: askCount }, (_, index) => level(30 + index, 200 + index))
        render(<DepthChart bids={bids} asks={asks} />)

        expect(rows()).toHaveLength(Math.max(bidCount, askCount))
        for (const [index, row] of rows().entries()) {
            expect(row.children, 'bid, prices and ask keep their columns').toHaveLength(3)
            const [bid, prices, ask] = row.children
            expect(bid.textContent).toBe(bids[index] ? String(bids[index].size) : '')
            expect(ask.textContent).toBe(asks[index] ? String(asks[index].size) : '')
            expect(prices.textContent!.match(/\$[\d.,]+/g)).toEqual(
                [bids[index], asks[index]].filter(Boolean).map(({ price }) => `$${price.toFixed(4)}`)
            )
        }
    })

    it.each([
        [1234567, '1.235M', '1,234,567.0000'],
        [12345.6, '12.35K', '12,345.6000'],
        [999.99, '1K', '999.9900'],
        [999999, '1M', '999,999.0000'],
        [2.5, '2.5', '2.5000'],
        [0.001234, '0.001234', '0.001234'],
        [0.00001, '0.00001', '0.00001'],
        [0.00000000123456, '1.235E-9', '0.00000000123456'],
        [0, '0', '0.0000'],
    ])('writes %d as %s and keeps the full amount in the title', (size, short, full) => {
        render(<DepthChart bids={[level(1, size)]} asks={[]} />)
        const amount = rows()[0].firstElementChild!
        expect(amount.textContent).toBe(short)
        expect(amount.querySelector('[title]')).toHaveAttribute('title', full)
    })

    it('keeps a linear scale and a visible bar next to one huge order', () => {
        render(<DepthChart
            bids={[level(20, 1_000_000), level(19, 1), level(18, 250_000)]}
            asks={[level(21, 1), level(22, 500_000), level(23, 0)]}
        />)
        const bars = rows().map(row => [bar(row.children[0]), bar(row.children[2])])
        const widths = bars.map(pair => pair.map(element => element && Number.parseFloat(element.style.width)))
        expect(widths[0][0]).toBe(100)
        expect(widths[1][0]).toBeCloseTo(0.0001, 8)
        expect(widths[2][0]).toBe(25)
        expect(widths[0][1]).toBeCloseTo(0.0001, 8)
        expect(widths[1][1]).toBe(50)
        for (const element of bars.flat().filter(element => element !== null)) expect(element).toHaveStyle({ minWidth: '1px' })
        expect(bars[2][1], 'an amount of zero has no bar').toBeNull()
    })

    it('draws an empty book without rows', () => {
        render(<DepthChart bids={[]} asks={[]} />)
        expect(rows()).toHaveLength(0)
    })

    it('draws a book with only zeros without NaN', () => {
        // The server markup shows an invalid width that the DOM of the test silently drops.
        const book = <DepthChart bids={[level(1, 0), level(0.9, 0)]} asks={[level(1.1, 0)]} />
        expect(renderToStaticMarkup(book)).not.toContain('NaN')
        render(book)
        expect(rows()).toHaveLength(2)
        expect(rows().flatMap(row => [...row.children].map(bar)).filter(Boolean)).toHaveLength(0)
    })
})
