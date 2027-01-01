import React, { useMemo, useRef, useState } from 'react'
import { Box } from '@radix-ui/themes'
import { OrderBookData, OrderBookEntry } from '../../../types'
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

const NO_LEVELS: OrderBookEntry[] = []

export interface OrderBookViewProps {
  className?: string
  /** The book of the selected symbol, or null until it arrives */
  data: OrderBookData | null
  symbol: string
  message?: string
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
  message,
  loading,
  isConnected,
  showConnectionStatus = false,
  onSymbolChange,
  onRefresh
}) => {
  const metrics = useMemo(() => calculateMetrics(message ? null : data), [data, message])
  const bids = data?.bids ?? NO_LEVELS
  const asks = data?.asks ?? NO_LEVELS

  // While the new book loads, the empty chart and tables keep the height of the old ones.
  const levelsRef = useRef<HTMLDivElement>(null)
  const [reservedHeight, setReservedHeight] = useState(0)
  const keepHeight = () => setReservedHeight(levelsRef.current?.offsetHeight ?? 0)
  const changeSymbol = (next: string) => {
    keepHeight()
    onSymbolChange(next)
  }

  return (
    <Box className={`${styles.orderBook} ${className || ''}`}>
      <SymbolSelector
        symbol={symbol}
        loading={loading}
        onSymbolChange={changeSymbol}
        onRefresh={() => {
          keepHeight()
          onRefresh()
        }}
      />

      <MetricsCards
        bestBid={metrics.bestBid}
        bestAsk={metrics.bestAsk}
        spread={metrics.spread}
        orderImbalance={metrics.orderImbalance}
      />

      {/* flow-root counts the outer margins in the measured height. */}
      <div className={styles.levels}>
        <div role="status">{message}</div>
        <div
          ref={levelsRef}
          className={message ? styles.hiddenLevels : undefined}
          style={{
            display: 'flow-root',
            minHeight: data ? undefined : reservedHeight,
            visibility: message ? 'hidden' : undefined
          }}
        >
          <DepthChart bids={bids} asks={asks} />

          <OrderTables bids={bids} asks={asks} />
        </div>
      </div>

      <ConnectionStatus
        symbol={symbol}
        isConnected={isConnected && data !== null}
        showConnectionStatus={showConnectionStatus}
      />
    </Box>
  )
}

export default OrderBookView
