import React, { useMemo } from 'react'
import './radixStyles'
import { useOrderBook } from './useOrderBook'
import { useOrderBookContext } from './OrderBookProvider'
import { calculateMetrics, ViewMetrics } from './metrics'
import { BestAskCard, BestBidCard, OrderImbalanceCard, SpreadCard } from './components/MetricsCards'

export interface OrderBookMetricProps {
  /** Trading symbol - only needed if NOT inside OrderBookProvider */
  symbol?: string
  className?: string
}

/**
 * Hook to get the order book metrics - from context if available, otherwise creates own connection
 */
const useOrderBookMetrics = (propSymbol?: string): ViewMetrics => {
  const context = useOrderBookContext()
  const ownOrderBook = useOrderBook({
    initialSymbol: propSymbol ?? 'XRPUSDT',
    enabled: !context,
  })
  const { data, error } = context ?? ownOrderBook

  return useMemo(() => calculateMetrics(error ? null : data), [data, error])
}

/**
 * Live Best Bid display
 */
export const BestBid: React.FC<OrderBookMetricProps> = ({ symbol, className }) => (
  <BestBidCard value={useOrderBookMetrics(symbol).bestBid} className={className} />
)

/**
 * Live Best Ask display
 */
export const BestAsk: React.FC<OrderBookMetricProps> = ({ symbol, className }) => (
  <BestAskCard value={useOrderBookMetrics(symbol).bestAsk} className={className} />
)

/**
 * Live Spread display
 */
export const Spread: React.FC<OrderBookMetricProps> = ({ symbol, className }) => (
  <SpreadCard value={useOrderBookMetrics(symbol).spread} className={className} />
)

/**
 * Live Order Imbalance display
 */
export const OrderImbalance: React.FC<OrderBookMetricProps> = ({ symbol, className }) => (
  <OrderImbalanceCard value={useOrderBookMetrics(symbol).orderImbalance} className={className} />
)
