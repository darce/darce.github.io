import React, { createContext, useContext, ReactNode } from 'react'
import { useOrderBook } from './useOrderBook'
import { OrderBookData } from '../../../types'

/**
 * Context for sharing order book data AND symbol state between components
 * This prevents multiple WebSocket connections and keeps symbols in sync
 */
interface OrderBookContextValue {
  data: OrderBookData | null
  symbol: string
  setSymbol: (symbol: string) => void
  loading: boolean
  isConnected: boolean
  refresh: () => void
}

const OrderBookContext = createContext<OrderBookContextValue | null>(null)

/**
 * Hook to access the shared OrderBook context
 */
export const useOrderBookContext = () => useContext(OrderBookContext)

/**
 * Provider that shares a single WebSocket connection and symbol state
 * All OrderBook components and inline metrics inside this will stay in sync
 *
 * Every article loads this file, so it must not import Radix components.
 */
export const OrderBookProvider: React.FC<{
  initialSymbol?: string
  children: ReactNode
}> = ({ initialSymbol = 'XRPUSDT', children }) => {
  const { data, loading, isConnected, symbol, setSymbol, refresh } = useOrderBook({
    initialSymbol
  })

  return (
    <OrderBookContext.Provider value={{ data, symbol, setSymbol, loading, isConnected, refresh }}>
      {children}
    </OrderBookContext.Provider>
  )
}
