import React from 'react'
import { Card, Flex, Grid, Text } from '@radix-ui/themes'
import styles from '../OrderBook.module.scss'

const NO_VALUE = '–'

/**
 * Format price with appropriate decimal places
 */
export const formatPrice = (price: number): string => {
  if (price >= 1000) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
  return price.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
}

const formatCardPrice = (price: number | null): string => price === null ? NO_VALUE : `$${formatPrice(price)}`

export interface MetricCardProps {
  label: string
  value: string
  color?: 'green' | 'red' | 'gray'
  className?: string
}

/**
 * Single metric card - reusable building block
 */
export const MetricCard: React.FC<MetricCardProps> = ({ label, value, color, className = '' }) => (
  <Card size="1" variant="surface" className={`${styles.metricCard} ${className}`}>
    <Flex direction="column" gap="1">
      <Text size="1" color="gray">{label}</Text>
      <Text size="3" weight="bold" color={color}>
        {value}
      </Text>
    </Flex>
  </Card>
)

export interface MetricsCardsProps {
  /** Each value is null when the book does not have it. */
  bestBid: number | null
  bestAsk: number | null
  spread: number | null
  orderImbalance: number | null
}

/**
 * Grid of all 4 metric cards - used in full OrderBook view
 */
const MetricsCards: React.FC<MetricsCardsProps> = ({
  bestBid,
  bestAsk,
  spread,
  orderImbalance
}) => {
  return (
    <Grid columns={{ initial: '2', md: '4' }} gap="3" mb="4">
      <MetricCard
        label="Best Bid"
        value={formatCardPrice(bestBid)}
        color="green"
      />
      <MetricCard
        label="Best Ask"
        value={formatCardPrice(bestAsk)}
        color="red"
      />
      <MetricCard
        label="Spread"
        value={formatCardPrice(spread)}
      />
      <MetricCard
        label="Order Imbalance"
        value={orderImbalance === null ? NO_VALUE : `${(orderImbalance * 100).toFixed(2)}%`}
        color={orderImbalance === null ? undefined : orderImbalance >= 0 ? 'green' : 'red'}
      />
    </Grid>
  )
}

export default MetricsCards
