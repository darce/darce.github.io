import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { Theme } from '@radix-ui/themes'
import OrderBookView from '../../components/features/OrderBook/OrderBookView'
import type { OrderBookEntry } from '../../types'

const level = (price: number, size: number): OrderBookEntry => ({ price, size })
const levels = (length: number, start: number, step: number) => Array.from({ length }, (_, index) => level(start + index * step, index + 1))

const show = (bids: OrderBookEntry[], asks: OrderBookEntry[]) => render(
    <OrderBookView
        data={{ symbol: 'XRPUSDT', bids, asks }}
        symbol="XRPUSDT"
        loading={false}
        isConnected
        onSymbolChange={vi.fn()}
        onRefresh={vi.fn()}
    />,
    { wrapper: Theme }
)

const cards = () => Object.fromEntries(['Best Bid', 'Best Ask', 'Spread', 'Order Imbalance'].map(label =>
    [label, screen.getByText(label).nextElementSibling!.textContent]))

/** The text of the cells in each row of the table for the bids (0) or the asks (1). */
const tableRows = (side: 0 | 1) => within(screen.getAllByRole('table')[side]).getAllByRole('row').slice(1)
    .map(row => [...row.children].map(cell => cell.textContent))

describe('OrderBookView', () => {
    beforeEach(() => {
        // The scroll area of the tables needs it, and jsdom does not have it.
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    })
    afterEach(() => { vi.unstubAllGlobals() })

    it('shows each level of the chart in the tables', () => {
        const bids = levels(20, 100, -1)
        const asks = levels(20, 101, 1).map(entry => ({ ...entry, size: entry.size * 2 }))
        show(bids, asks)
        const chart = screen.getByRole('heading', { name: 'Order Book Depth' }).nextElementSibling!
        expect(chart.children).toHaveLength(15)
        for (const side of [0, 1] as const) {
            const rows = tableRows(side)
            expect(rows).toHaveLength(chart.children.length)
            for (const [index, row] of [...chart.children].entries()) {
                const price = row.children[1].children[side].textContent
                const amount = row.children[side === 0 ? 0 : 2].textContent
                expect(rows[index]).toEqual([price, Number(amount).toFixed(4)])
            }
        }
    })

    it.each([
        [1234567, '1,234,567.0000'],
        [2.5, '2.5000'],
        [0.12345678, '0.12345678'],
        [0.00001, '0.00001'],
        [0.00000000123456, '0.00000000123456'],
        [0, '0.0000'],
    ])('writes the amount %d in full as %s in both tables', (size, full) => {
        show([level(1, size)], [level(2, size)])
        expect(tableRows(0)[0][1]).toBe(full)
        expect(tableRows(1)[0][1]).toBe(full)
    })

    it.each<[string, OrderBookEntry[], OrderBookEntry[], string[]]>([
        ['two filled sides', [level(2, 3)], [level(2.5, 1)], ['$2.0000', '$2.5000', '$0.5000', '50.00%']],
        ['equal sides', [level(2, 3)], [level(2.5, 3)], ['$2.0000', '$2.5000', '$0.5000', '0.00%']],
        ['no levels', [], [], ['–', '–', '–', '–']],
        ['only zeros', [level(2, 0)], [level(2.5, 0)], ['–', '–', '–', '–']],
        ['no bids', [], [level(2.5, 1)], ['–', '$2.5000', '–', '-100.00%']],
        ['no asks', [level(2, 3)], [], ['$2.0000', '–', '–', '100.00%']],
    ])('fills the cards for a book with %s', (_, bids, asks, [bid, ask, spread, imbalance]) => {
        const { container } = show(bids, asks)
        expect(cards()).toEqual({ 'Best Bid': bid, 'Best Ask': ask, Spread: spread, 'Order Imbalance': imbalance })
        expect(container.textContent).not.toMatch(/NaN|Infinity/)
    })
})
