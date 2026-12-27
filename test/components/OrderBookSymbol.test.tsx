import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Theme } from '@radix-ui/themes'
import { useOrderBook } from '../../components/features/OrderBook/useOrderBook'
import OrderBook from '../../components/features/OrderBook/OrderBook'
import { OrderBookProvider } from '../../components/features/OrderBook/OrderBookProvider'
import { BestAsk, BestBid, OrderImbalance, Spread } from '../../components/features/OrderBook/OrderBookMetrics'

/** A connection that the test opens and feeds. Unlike a browser, it still delivers messages after close(). */
class FalseWebSocket {
    static all: FalseWebSocket[] = []
    onopen: (() => void) | null = null
    onmessage: ((event: { data: string }) => void) | null = null
    onerror: ((event: Event) => void) | null = null
    onclose: (() => void) | null = null
    constructor(readonly url: string) { FalseWebSocket.all.push(this) }
    close() {}

    static last(pair: string) {
        const socket = FalseWebSocket.all.findLast(({ url }) => url.includes(`/${pair}@`))
        if (!socket) throw new Error(`no connection for ${pair}`)
        return socket
    }
    send(lastUpdateId: number, bid: string, ask: string) {
        act(() => {
            this.onopen?.()
            this.onmessage?.({ data: JSON.stringify({ lastUpdateId, bids: [[bid, '3']], asks: [[ask, '1']] }) })
        })
    }
    fail() {
        act(() => {
            this.onerror?.(new Event('error'))
            this.onclose?.()
        })
    }
}

/** The values of all cards with this label. In the article, the first is in the text and the second at the top. */
const values = (label: string) => screen.getAllByText(label).map(card => card.nextElementSibling!.textContent)
const cards = () => ['Best Bid', 'Best Ask', 'Spread', 'Order Imbalance'].map(values)
const twice = (...expected: string[]) => expected.map(value => [value, value])

const XRP = twice('$2.0000', '$2.5000', '$0.5000', '50.00%')
const BTC = twice('$60,000.00', '$60,010.00', '$10.0000', '50.00%')
const EMPTY = twice('–', '–', '–', '–')

const showArticle = () => render(
    <OrderBookProvider>
        <BestBid /><BestAsk /><Spread /><OrderImbalance />
        <OrderBook />
    </OrderBookProvider>,
    { wrapper: Theme }
)

/** Selects BTC/USDT with the keyboard: a letter on the closed menu selects the pair that starts with it. */
const selectBitcoin = async () => {
    const menu = screen.getByRole('combobox')
    menu.focus()
    await userEvent.keyboard('bt')
    expect(menu).toHaveTextContent('BTC/USDT')
    return menu
}

/** The menu is still the same element with the focus, and nothing of the first pair is left. */
const expectNoOldPair = (menu: HTMLElement, container: HTMLElement) => {
    expect(container.textContent).not.toMatch(/\$|Loading|Update ID|XRPUSDT/)
    expect(container).toHaveTextContent('BTCUSDT')
    expect(screen.getByRole('combobox')).toBe(menu)
    expect(menu).toHaveFocus()
}

describe('a change of the trading pair', () => {
    beforeEach(() => {
        FalseWebSocket.all = []
        vi.stubGlobal('WebSocket', FalseWebSocket)
        // Radix needs it, and jsdom does not have it.
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    })
    afterEach(() => { vi.unstubAllGlobals() })

    it('hides the prices of the old pair until the first message of the new pair', async () => {
        const { container } = showArticle()
        FalseWebSocket.last('xrpusdt').send(1, '2', '2.5')
        expect(cards()).toEqual(XRP)
        expect(container).toHaveTextContent('XRPUSDT · Update ID: 1')

        const menu = await selectBitcoin()
        expect(cards()).toEqual(EMPTY)
        expectNoOldPair(menu, container)

        FalseWebSocket.last('btcusdt').send(7, '60000', '60010')
        expect(cards()).toEqual(BTC)
        expect(container).toHaveTextContent('BTCUSDT · Update ID: 7')
        expect(screen.getByRole('combobox')).toBe(menu)
    })

    it('waits for fresh prices when returning before the other pair sends a message', () => {
        const { result } = renderHook(() => useOrderBook())
        const old = FalseWebSocket.last('xrpusdt')
        old.send(1, '2', '2.5')
        expect(result.current.data?.lastUpdateId).toBe(1)

        act(() => result.current.setSymbol('BTCUSDT'))
        expect(result.current.data).toBeNull()
        act(() => result.current.setSymbol('XRPUSDT'))
        expect(result.current.data).toBeNull()

        old.send(2, '2.1', '2.6')
        expect(result.current.data).toBeNull()
        FalseWebSocket.last('xrpusdt').send(3, '2.2', '2.7')
        expect(result.current.data?.lastUpdateId).toBe(3)
    })

    it('keeps prices while reconnecting to the same pair', () => {
        vi.useFakeTimers()
        try {
            const { result } = renderHook(() => useOrderBook())
            const old = FalseWebSocket.last('xrpusdt')
            old.send(1, '2', '2.5')
            old.fail()
            old.send(2, '2.1', '2.6')
            expect(result.current.isConnected).toBe(false)
            act(() => { vi.advanceTimersByTime(1000) })
            const retry = FalseWebSocket.last('xrpusdt')
            expect(retry).not.toBe(old)
            expect(result.current.data?.lastUpdateId).toBe(1)
            retry.send(3, '2.2', '2.7')
            expect(result.current.data?.lastUpdateId).toBe(3)
        } finally {
            vi.useRealTimers()
        }
    })

    it('ignores a late message of the old connection', async () => {
        const { container } = showArticle()
        const old = FalseWebSocket.last('xrpusdt')
        old.send(1, '2', '2.5')
        const menu = await selectBitcoin()

        old.send(2, '2.1', '2.6')
        expect(cards()).toEqual(EMPTY)
        expectNoOldPair(menu, container)

        FalseWebSocket.last('btcusdt').send(7, '60000', '60010')
        old.send(3, '2.2', '2.7')
        expect(cards()).toEqual(BTC)
        expect(container).toHaveTextContent('BTCUSDT · Update ID: 7')
    })

    it.each<[string, () => ReturnType<typeof render>, number]>([
        ['in the article', showArticle, 2],
        ['without a provider', () => render(<OrderBook />, { wrapper: Theme }), 1],
    ])('keeps the menu and shows no old price if the new connection fails %s', async (_, show, count) => {
        const { container } = show()
        FalseWebSocket.last('xrpusdt').send(1, '2', '2.5')
        const menu = await selectBitcoin()

        FalseWebSocket.last('btcusdt').fail()
        expect(values('Best Bid')).toEqual(Array(count).fill('–'))
        expectNoOldPair(menu, container)
    })
})
