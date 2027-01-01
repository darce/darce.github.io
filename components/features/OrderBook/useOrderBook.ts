import { useState, useMemo } from 'react'
import { OrderBookData, OrderBookEntry } from '../../../types'
import { useWebSocket } from './useWebSocket'

const BINANCE_WS_URL = 'wss://stream.binance.com:9443/ws'

const isNumber = (text: unknown) => typeof text === 'string' && text.trim() !== '' && Number.isFinite(Number(text))

const parseSide = (side: unknown): OrderBookEntry[] | null =>
    Array.isArray(side) && side.every(level => Array.isArray(level) && isNumber(level[0]) && isNumber(level[1]))
        ? side.map(([price, size]) => ({ price: Number(price), size: Number(size) }))
        : null

const parseBinanceMessage = (symbol: string) => (event: MessageEvent): OrderBookData | null => {
    try {
        const wsData = JSON.parse(event.data)
        const bids = parseSide(wsData.bids ?? wsData.b)
        const asks = parseSide(wsData.asks ?? wsData.a)
        return bids && asks ? { symbol, bids, asks } : null
    } catch {
        return null
    }
}

const buildBinanceWsUrl = (symbol: string, depthLevels: number = 20, updateSpeed: number = 100): string => {
    const streamName = `${symbol.toLowerCase()}@depth${depthLevels}@${updateSpeed}ms`
    return `${BINANCE_WS_URL}/${streamName}`
}

export interface UseOrderBookOptions {
    /** Initial symbol to fetch */
    initialSymbol?: string
    /** Whether the hook is enabled (default: true). Set to false to disable all data fetching. */
    enabled?: boolean
}

export interface UseOrderBookResult {
    /** The book of the selected symbol, or null until its first message arrives */
    data: OrderBookData | null
    /** True while there is no book for the selected symbol */
    loading: boolean
    error: string | null
    isConnected: boolean
    symbol: string
    setSymbol: (symbol: string) => void
    refresh: () => void
}

/**
 * Custom hook for real-time order book data via Binance WebSocket.
 * Connects directly to Binance's public WebSocket stream — no proxy needed.
 */
export function useOrderBook({
    initialSymbol = 'XRPUSDT',
    enabled = true
}: UseOrderBookOptions = {}): UseOrderBookResult {
    const [symbol, setSymbol] = useState(initialSymbol)
    const wsUrl = useMemo(() => buildBinanceWsUrl(symbol), [symbol])
    const parseMessage = useMemo(() => parseBinanceMessage(symbol), [symbol])

    const {
        data,
        isConnected,
        error,
        reconnect
    } = useWebSocket<OrderBookData>({
        url: wsUrl,
        enabled,
        parseMessage
    })

    const currentData = data?.symbol === symbol ? data : null
    return {
        data: currentData,
        loading: !currentData,
        error,
        isConnected,
        symbol,
        setSymbol,
        refresh: reconnect
    }
}
