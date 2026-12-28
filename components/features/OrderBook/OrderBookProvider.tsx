import React, { createContext, useContext, ReactNode } from 'react'
import { useOrderBook, type UseOrderBookResult } from './useOrderBook'

const OrderBookContext = createContext<UseOrderBookResult | null>(null)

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
  const book = useOrderBook({ initialSymbol })

  return (
    <OrderBookContext.Provider value={book}>
      {children}
    </OrderBookContext.Provider>
  )
}
