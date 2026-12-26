import React from 'react'
import { Card, Heading, Text } from '@radix-ui/themes'
import { OrderBookEntry } from '../../../../types'
import styles from '../OrderBook.module.scss'

export interface DepthChartProps {
  bids: OrderBookEntry[]
  asks: OrderBookEntry[]
  maxLevels?: number
}

/**
 * Format price with appropriate decimal places
 */
const formatPrice = (price: number): string => {
  if (price >= 1000) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
  return price.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
}

/** The full amount. It keeps every decimal, so a tiny amount does not read as 0. */
const formatFullSize = (size: number): string => {
  return size.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 20 })
}

/** Below this amount, a decimal number has too many zeros for the chart. */
const SMALLEST_DECIMAL_SIZE = 1e-6

/**
 * Format size/volume in a short form with up to four significant digits
 */
const formatShortSize = (size: number): string => {
  return size.toLocaleString('en-US', {
    notation: size > 0 && size < SMALLEST_DECIMAL_SIZE ? 'scientific' : 'compact',
    maximumSignificantDigits: 4
  })
}

interface DepthSideProps {
  entry?: OrderBookEntry
  maxSize: number
  barClassName: string
  className: string
}

/**
 * One side of a row. The bar lies behind the number, so its width cannot move the number.
 */
const DepthSide: React.FC<DepthSideProps> = ({ entry, maxSize, barClassName, className }) => (
  <div className={`${styles.depthSide} ${className}`}>
    {entry && entry.size > 0 && (
      <div
        className={`${styles.bar} ${barClassName}`}
        style={{ width: `${(entry.size / maxSize) * 100}%`, minWidth: '1px' }}
      />
    )}
    {entry && (
      <Text size="1" className={styles.sizeText} title={formatFullSize(entry.size)}>
        {formatShortSize(entry.size)}
      </Text>
    )}
  </div>
)

const DepthChart: React.FC<DepthChartProps> = ({
  bids,
  asks,
  maxLevels = 15
}) => {
  const displayBids = bids.slice(0, maxLevels)
  const displayAsks = asks.slice(0, maxLevels)

  // Find max size for scaling bars
  const maxSize = Math.max(0, ...displayBids.map(b => b.size), ...displayAsks.map(a => a.size))
  const rowCount = Math.max(displayBids.length, displayAsks.length)

  return (
    <Card size="2" variant="surface" mb="4">
      <Heading as="h3" size="3" mb="3">Order Book Depth</Heading>
      <div className={styles.depthChart}>
        {Array.from({ length: rowCount }, (_, index) => {
          const bid = displayBids[index]
          const ask = displayAsks[index]

          return (
            <div key={index} className={styles.depthRow}>
              <DepthSide entry={bid} maxSize={maxSize} className={styles.bidSide} barClassName={styles.bidBar} />
              <div className={styles.priceColumn}>
                {bid && <Text size="1" color="green" className={styles.bidPrice}>${formatPrice(bid.price)}</Text>}
                {bid && ask && <Text size="1" color="gray" className={styles.priceDivider}>|</Text>}
                {ask && <Text size="1" color="red" className={styles.askPrice}>${formatPrice(ask.price)}</Text>}
              </div>
              <DepthSide entry={ask} maxSize={maxSize} className={styles.askSide} barClassName={styles.askBar} />
            </div>
          )
        })}
      </div>
    </Card>
  )
}

export default DepthChart
