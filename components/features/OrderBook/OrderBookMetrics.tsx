import React from 'react'
import './radixStyles'
import { useOrderBook } from './useOrderBook'
import { useOrderBookContext } from './OrderBookProvider'
import { MetricCard, formatPrice } from './components/MetricsCards'
import { OrderBookData } from '../../../types'

export interface OrderBookMetricProps {
  /** Trading symbol - only needed if NOT inside OrderBookProvider */
  symbol?: string
  className?: string
}

/**
 * Hook to get order book data - from context if available, otherwise creates own connection
 */
const useOrderBookData = (propSymbol?: string): { data: OrderBookData | null } => {
  const context = useOrderBookContext()
  const ownOrderBook = useOrderBook({
    initialSymbol: propSymbol ?? 'XRPUSDT',
    enabled: !context,
  })

  if (context) {
    return { data: context.data }
  }

  return { data: ownOrderBook.data }
}

/**
 * Live Best Bid display
 */
export const BestBid: React.FC<OrderBookMetricProps> = ({ symbol, className }) => {
  const { data } = useOrderBookData(symbol)
  const bestBid = data?.bids?.[0]?.price ?? 0

  return (
    <MetricCard
      label="Best Bid"
      value={`$${formatPrice(bestBid)}`}
      color="green"
      className={className}
    />
  )
}

/**
 * Live Best Ask display
 */
export const BestAsk: React.FC<OrderBookMetricProps> = ({ symbol, className }) => {
  const { data } = useOrderBookData(symbol)
  const bestAsk = data?.asks?.[0]?.price ?? 0

  return (
    <MetricCard
      label="Best Ask"
      value={`$${formatPrice(bestAsk)}`}
      color="red"
      className={className}
    />
  )
}

/**
 * Live Spread display
 */
export const Spread: React.FC<OrderBookMetricProps> = ({ symbol, className }) => {
  const { data } = useOrderBookData(symbol)
  const bestBid = data?.bids?.[0]?.price ?? 0
  const bestAsk = data?.asks?.[0]?.price ?? 0
  const spread = bestAsk - bestBid

  return (
    <MetricCard
      label="Spread"
      value={`$${formatPrice(spread)}`}
      className={className}
    />
  )
}

/**
 * Live Order Imbalance display
 */
export const OrderImbalance: React.FC<OrderBookMetricProps> = ({ symbol, className }) => {
  const { data } = useOrderBookData(symbol)

  const bids = data?.bids ?? []
  const asks = data?.asks ?? []
  const totalBidVolume = bids.reduce((sum, entry) => sum + entry.size, 0)
  const totalAskVolume = asks.reduce((sum, entry) => sum + entry.size, 0)
  const imbalance = (totalBidVolume - totalAskVolume) / (totalBidVolume + totalAskVolume) || 0

  return (
    <MetricCard
      label="Order Imbalance"
      value={`${(imbalance * 100).toFixed(2)}%`}
      color={imbalance >= 0 ? 'green' : 'red'}
      className={className}
    />
  )
}
