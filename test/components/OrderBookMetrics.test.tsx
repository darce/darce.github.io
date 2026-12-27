import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Theme } from '@radix-ui/themes'
import { BestAsk, BestBid, OrderImbalance, Spread } from '../../components/features/OrderBook/OrderBookMetrics'
import { MetricsCards } from '../../components/features/OrderBook/components'
import { calculateMetrics } from '../../components/features/OrderBook/metrics'
import type { OrderBookData, OrderBookEntry } from '../../types'

const book = vi.hoisted(() => ({ data: null as OrderBookData | null }))
vi.mock('../../components/features/OrderBook/useOrderBook', () => ({ useOrderBook: () => book }))

const level = (price: number, size: number): OrderBookEntry => ({ price, size })
const data = (bids: OrderBookEntry[], asks: OrderBookEntry[]): OrderBookData => ({ symbol: 'XRPUSDT', lastUpdateId: 1, bids, asks })

/** The text and the color of the four cards. */
const cards = () => ['Best Bid', 'Best Ask', 'Spread', 'Order Imbalance'].map(label => {
    const value = screen.getByText(label).nextElementSibling!
    return [value.textContent, value.getAttribute('data-accent-color')]
})

const NONE = ['–', null]

describe('the order book cards', () => {
    beforeEach(() => { book.data = null })

    it.each<[string, OrderBookData | null, Array<Array<string | null>>]>([
        ['no data', null, [NONE, NONE, NONE, NONE]],
        ['an empty book', data([], []), [NONE, NONE, NONE, NONE]],
        ['only zeros', data([level(2, 0)], [level(2.5, 0)]), [NONE, NONE, NONE, NONE]],
        ['no bids', data([], [level(2.5, 1)]), [NONE, ['$2.5000', 'red'], NONE, ['-100.00%', 'red']]],
        ['no asks', data([level(2, 3)], []), [['$2.0000', 'green'], NONE, NONE, ['100.00%', 'green']]],
        ['a zero before the best bid', data([level(3, 0), level(2, 1)], [level(2.5, 1)]),
            [['$2.0000', 'green'], ['$2.5000', 'red'], ['$0.5000', null], ['0.00%', 'green']]],
        ['a normal book', data([level(2, 3)], [level(2.5, 1)]),
            [['$2.0000', 'green'], ['$2.5000', 'red'], ['$0.5000', null], ['50.00%', 'green']]],
    ])('show the same values in the text and in the row of four cards for %s', (_, value, expected) => {
        book.data = value
        const text = render(<><BestBid /><BestAsk /><Spread /><OrderImbalance /></>, { wrapper: Theme })
        expect(cards()).toEqual(expected)
        text.unmount()

        render(<MetricsCards {...calculateMetrics(value)} />, { wrapper: Theme })
        expect(cards()).toEqual(expected)
    })
})
