import { useLayoutEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Theme } from '@radix-ui/themes'
import { useOrderBook } from '../../components/features/OrderBook/useOrderBook'
import styles from '../../components/features/OrderBook/OrderBook.module.scss'
import OrderBook from '../../components/features/OrderBook/OrderBook'
import { OrderBookProvider, useOrderBookContext } from '../../components/features/OrderBook/OrderBookProvider'
import { BestAsk, BestBid, OrderImbalance, Spread } from '../../components/features/OrderBook/OrderBookMetrics'

const bookMessage = (bid: string, ask: string) => ({
    data: JSON.stringify({ bids: [[bid, '3']], asks: [[ask, '1']] })
})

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
    send(bid: string, ask: string) {
        act(() => {
            this.onopen?.()
            this.onmessage?.(bookMessage(bid, ask))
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

const unavailable = 'Live prices are not available. Reload the page to try again.'
const lostConnection = 'Live prices are not available. Select Refresh to try again.'

describe('order book connections', () => {
    beforeEach(() => {
        FalseWebSocket.all = []
        vi.stubGlobal('WebSocket', FalseWebSocket)
        // Radix needs it, and jsdom does not have it.
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    })
    afterEach(() => { vi.unstubAllGlobals() })

    it('keeps the last book after invalid messages and accepts empty lists', () => {
        showArticle()
        const socket = FalseWebSocket.last('xrpusdt')
        socket.send('2', '2.5')
        expect(cards()).toEqual(XRP)
        for (const message of [
            { bids: [['NaN', '3']], asks: [] },
            { bids: [], asks: [['3', '2junk']] },
            { bids: [['2']], asks: [] },
            { error: { code: 1, msg: 'x' } },
            { result: null, id: 1 },
            null,
            { bids: [['2', '3']] },
        ]) {
            const data = JSON.stringify(message)
            act(() => socket.onmessage!({ data }))
            expect(cards(), data).toEqual(XRP)
        }
        act(() => socket.onmessage!({ data: JSON.stringify({ bids: [], asks: [] }) }))
        expect(cards()).toEqual(EMPTY)
    })

    it('retries a new pair after one second even if the old pair failed three times', () => {
        vi.useFakeTimers()
        try {
            const { result } = renderHook(() => useOrderBook())
            for (const delay of [1000, 2000]) {
                const socket = FalseWebSocket.last('xrpusdt')
                socket.fail()
                act(() => { vi.advanceTimersByTime(delay) })
                expect(FalseWebSocket.last('xrpusdt')).not.toBe(socket)
            }
            FalseWebSocket.last('xrpusdt').fail()
            act(() => result.current.setSymbol('BTCUSDT'))
            const bitcoin = FalseWebSocket.last('btcusdt')
            bitcoin.fail()
            act(() => { vi.advanceTimersByTime(999) })
            expect(FalseWebSocket.last('btcusdt')).toBe(bitcoin)
            act(() => { vi.advanceTimersByTime(1) })
            expect(FalseWebSocket.last('btcusdt')).not.toBe(bitcoin)
        } finally {
            vi.useRealTimers()
        }
    })

    it('announces a failure before the first book only once', () => {
        const { container } = showArticle()
        expect(screen.getByText('Loading order book data...')).toBeVisible()
        act(() => FalseWebSocket.last('xrpusdt').onerror?.(new Event('error')))
        expect(screen.getByRole('status')).toHaveTextContent(unavailable)
        expect(screen.getByText(unavailable)).toBeVisible()
        expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull()
        expect(container.textContent).not.toMatch(/Loading|WebSocket/)
        expect(cards().flat()).toEqual(['–', '–', '–', '–'])
    })

    it('announces a close without an error before the first book', () => {
        showArticle()
        act(() => FalseWebSocket.last('xrpusdt').onclose?.())
        expect(screen.getByRole('status')).toHaveTextContent(unavailable)
        expect(screen.queryByText('Loading order book data...')).toBeNull()
    })

    it('replaces the message only when the retry delivers a book', () => {
        vi.useFakeTimers()
        try {
            showArticle()
            FalseWebSocket.last('xrpusdt').fail()
            act(() => { vi.advanceTimersByTime(1000) })
            const retry = FalseWebSocket.last('xrpusdt')
            act(() => retry.onopen?.())
            expect(screen.getByRole('status')).toHaveTextContent(unavailable)
            retry.send('2', '2.5')
            expect(screen.queryByText(unavailable)).toBeNull()
            expect(cards()).toEqual(XRP)
        } finally {
            vi.useRealTimers()
        }
    })

    it('announces a lost connection and hides stale prices', () => {
        const { container } = showArticle()
        const socket = FalseWebSocket.last('xrpusdt')
        socket.send('2', '2.5')
        socket.fail()
        expect(screen.getByRole('status')).toHaveTextContent(lostConnection)
        expect(screen.getByRole('status').nextElementSibling).toHaveClass(styles.hiddenLevels)
        expect(screen.getByText(lostConnection)).toBeVisible()
        expect(screen.queryByRole('cell', { name: '$2.0000' })).toBeNull()
        expect(container.textContent).not.toMatch(/WebSocket|Connecting/)
        expect(cards()).toEqual(EMPTY)
    })

    it('reconnects immediately with Refresh after losing the connection', () => {
        showArticle()
        const socket = FalseWebSocket.last('xrpusdt')
        socket.send('2', '2.5')
        socket.fail()
        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
        const retry = FalseWebSocket.last('xrpusdt')
        expect(retry).not.toBe(socket)
        retry.send('3', '3.5')
        expect(screen.queryByText(lostConnection)).toBeNull()
        expect(values('Best Bid')).toEqual(['$3.0000', '$3.0000'])
    })

    it('clears live prices on Refresh until a valid book arrives', () => {
        showArticle()
        FalseWebSocket.last('xrpusdt').send('2', '2.5')
        expect(screen.getByText('Live')).toBeVisible()
        expect(cards()).toEqual(XRP)
        expect(screen.getByRole('cell', { name: '$2.0000' })).toBeVisible()

        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
        const expectCleared = () => {
            expect(screen.getByText('Connecting...')).toBeVisible()
            expect(screen.queryByText('Live')).toBeNull()
            expect(cards()).toEqual(EMPTY)
            expect(screen.queryAllByRole('cell', { name: /^\$/ })).toHaveLength(0)
        }
        expectCleared()
        const retry = FalseWebSocket.last('xrpusdt')
        act(() => {
            retry.onopen!()
            retry.onmessage!({ data: '{"error":{"code":1,"msg":"x"}}' })
        })
        expectCleared()
        act(() => retry.onmessage!(bookMessage('3', '3.5')))
        expect(screen.getByText('Live')).toBeVisible()
        expect(cards()).toEqual(twice('$3.0000', '$3.5000', '$0.5000', '50.00%'))
        expect(screen.getByRole('cell', { name: '$3.0000' })).toBeVisible()
    })

    it('shows the new connection attempt and keeps focus on Refresh', async () => {
        showArticle()
        const socket = FalseWebSocket.last('xrpusdt')
        socket.send('2', '2.5')
        socket.fail()
        expect(screen.getByText(lostConnection)).toBeVisible()
        const refresh = screen.getByRole('button', { name: 'Refresh' })
        refresh.focus()
        await userEvent.keyboard('{Enter}')
        expect(screen.queryByText(lostConnection)).toBeNull()
        expect(screen.getByRole('status').nextElementSibling).not.toHaveClass(styles.hiddenLevels)
        expect(screen.getByText('Connecting...')).toBeVisible()
        expect(cards()).toEqual(EMPTY)
        expect(screen.getByRole('button', { name: 'Refresh' })).toBe(refresh)
        expect(refresh).toBeEnabled()
        expect(refresh).toHaveFocus()

        FalseWebSocket.last('xrpusdt').fail()
        expect(screen.getByText(lostConnection)).toBeVisible()
    })

    it('hides the prices of the old pair until the first message of the new pair', async () => {
        const { container } = showArticle()
        FalseWebSocket.last('xrpusdt').send('2', '2.5')
        expect(cards()).toEqual(XRP)
        expect(screen.getByRole('cell', { name: '$2.0000' })).toBeVisible()

        const menu = await selectBitcoin()
        expect(cards()).toEqual(EMPTY)
        expectNoOldPair(menu, container)

        FalseWebSocket.last('btcusdt').send('60000', '60010')
        expect(cards()).toEqual(BTC)
        expect(screen.getByRole('cell', { name: '$60,000.00' })).toBeVisible()
        expect(screen.getByRole('combobox')).toBe(menu)
    })

    it('hides an update delivered after the pair changes but before socket cleanup', async () => {
        function LateUpdate() {
            const { symbol, loading } = useOrderBookContext()!
            useLayoutEffect(() => {
                if (symbol !== 'BTCUSDT') return
                const old = FalseWebSocket.last('xrpusdt')
                expect(old.onmessage).toBeTypeOf('function')
                old.onmessage?.({ data: JSON.stringify({ bids: [['2.1', '3']], asks: [['2.6', '1']] }) })
            }, [symbol])
            return <output>{loading ? 'Waiting' : 'Ready'}</output>
        }
        const { container } = render(
            <OrderBookProvider><LateUpdate /><OrderBook /></OrderBookProvider>,
            { wrapper: Theme },
        )
        FalseWebSocket.last('xrpusdt').send('2', '2.5')
        const menu = await selectBitcoin()
        expectNoOldPair(menu, container)
        expect(screen.getByText('Waiting')).toBeVisible()
    })

    it('ignores callbacks queued before a socket was replaced', () => {
        const { result } = renderHook(() => useOrderBook())
        const original = FalseWebSocket.last('xrpusdt')
        original.send('1', '1.5')
        expect(result.current.isConnected).toBe(true)
        const { onopen, onerror, onmessage, onclose } = original
        act(() => result.current.refresh())
        act(() => onopen?.())
        expect(result.current.isConnected).toBe(false)
        FalseWebSocket.last('xrpusdt').send('2', '2.5')
        act(() => {
            onerror?.(new Event('error'))
            onmessage!(bookMessage('1', '1.5'))
            onclose?.()
        })
        expect(result.current.error).toBeNull()
        expect(result.current.isConnected).toBe(true)
        expect(result.current.data?.bids[0].price).toBe(2)
    })

    it('waits for fresh prices when returning before the other pair sends a message', () => {
        const { result } = renderHook(() => useOrderBook())
        const old = FalseWebSocket.last('xrpusdt')
        const { onmessage } = old
        old.send('2', '2.5')
        expect(result.current.data?.bids[0].price).toBe(2)

        act(() => result.current.setSymbol('BTCUSDT'))
        expect(result.current.data).toBeNull()
        act(() => result.current.setSymbol('XRPUSDT'))
        expect(result.current.data).toBeNull()

        act(() => onmessage!(bookMessage('2.1', '2.6')))
        expect(result.current.data).toBeNull()
        FalseWebSocket.last('xrpusdt').send('2.2', '2.7')
        expect(result.current.data?.bids[0].price).toBe(2.2)
    })

    it('keeps prices while reconnecting to the same pair', () => {
        vi.useFakeTimers()
        try {
            const { result } = renderHook(() => useOrderBook())
            const old = FalseWebSocket.last('xrpusdt')
            const { onmessage } = old
            old.send('2', '2.5')
            old.fail()
            act(() => onmessage!(bookMessage('2.1', '2.6')))
            expect(result.current.isConnected).toBe(false)
            act(() => { vi.advanceTimersByTime(1000) })
            const retry = FalseWebSocket.last('xrpusdt')
            expect(retry).not.toBe(old)
            expect(result.current.data?.bids[0].price).toBe(2)
            retry.send('2.2', '2.7')
            expect(result.current.data?.bids[0].price).toBe(2.2)
        } finally {
            vi.useRealTimers()
        }
    })

    it('ignores a late message of the old connection', async () => {
        const { container } = showArticle()
        const old = FalseWebSocket.last('xrpusdt')
        const { onmessage } = old
        old.send('2', '2.5')
        const menu = await selectBitcoin()

        act(() => onmessage!(bookMessage('2.1', '2.6')))
        expect(cards()).toEqual(EMPTY)
        expectNoOldPair(menu, container)

        FalseWebSocket.last('btcusdt').send('60000', '60010')
        act(() => onmessage!(bookMessage('2.2', '2.7')))
        expect(cards()).toEqual(BTC)
        expect(screen.getByRole('cell', { name: '$60,000.00' })).toBeVisible()
    })

    it.each<[string, () => ReturnType<typeof render>, number]>([
        ['in the article', showArticle, 2],
        ['without a provider', () => render(<OrderBook />, { wrapper: Theme }), 1],
    ])('keeps the menu and shows no old price if the new connection fails %s', async (_, show, count) => {
        const { container } = show()
        FalseWebSocket.last('xrpusdt').send('2', '2.5')
        const menu = await selectBitcoin()

        FalseWebSocket.last('btcusdt').fail()
        expect(values('Best Bid')).toEqual(Array(count).fill('–'))
        expectNoOldPair(menu, container)
    })
})
