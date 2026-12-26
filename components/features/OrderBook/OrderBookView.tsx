import React, { useMemo } from 'react'
import { Box } from '@radix-ui/themes'
import { OrderBookData } from '../../../types'
import {
  SymbolSelector,
  MetricsCards,
  DepthChart,
  OrderTables,
  ConnectionStatus
} from './components'
import { calculateMetrics } from './metrics'
import styles from './OrderBook.module.scss'

// Re-export SYMBOLS for backward compatibility
export { SYMBOLS } from './components'

export interface OrderBookViewProps {
  className?: string
  data: OrderBookData
  symbol: string
  loading: boolean
  isConnected: boolean
  showConnectionStatus?: boolean
  onSymbolChange: (symbol: string) => void
  onRefresh: () => void
}

/**
 * Orchestrator component for the order book display
 * Composes smaller display components
 */
const OrderBookView: React.FC<OrderBookViewProps> = ({
  className,
  data,
  symbol,
  loading,
  isConnected,
  showConnectionStatus = false,
  onSymbolChange,
  onRefresh
}) => {
  const metrics = useMemo(() => calculateMetrics(data), [data])

  return (
    <Box className={`${styles.orderBook} ${className || ''}`}>
      <SymbolSelector
        symbol={symbol}
        loading={loading}
        onSymbolChange={onSymbolChange}
        onRefresh={onRefresh}
      />

      <MetricsCards
        bestBid={metrics.bestBid}
        bestAsk={metrics.bestAsk}
        spread={metrics.spread}
        orderImbalance={metrics.orderImbalance}
      />

      <DepthChart bids={data.bids} asks={data.asks} />

      <OrderTables bids={data.bids} asks={data.asks} />

      <ConnectionStatus
        symbol={data.symbol}
        lastUpdateId={data.lastUpdateId}
        isConnected={isConnected}
        showConnectionStatus={showConnectionStatus}
      />
    </Box>
  )
}

export default OrderBookView
