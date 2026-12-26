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

export interface MetricValueProps {
  /** The value is null when the book does not have it. The card then shows a dash without a color. */
  value: number | null
  className?: string
}

export const BestBidCard: React.FC<MetricValueProps> = ({ value, className }) => (
  <MetricCard label="Best Bid" value={formatCardPrice(value)} color={value === null ? undefined : 'green'} className={className} />
)

export const BestAskCard: React.FC<MetricValueProps> = ({ value, className }) => (
  <MetricCard label="Best Ask" value={formatCardPrice(value)} color={value === null ? undefined : 'red'} className={className} />
)

export const SpreadCard: React.FC<MetricValueProps> = ({ value, className }) => (
  <MetricCard label="Spread" value={formatCardPrice(value)} className={className} />
)

export const OrderImbalanceCard: React.FC<MetricValueProps> = ({ value, className }) => (
  <MetricCard
    label="Order Imbalance"
    value={value === null ? NO_VALUE : `${(value * 100).toFixed(2)}%`}
    color={value === null ? undefined : value >= 0 ? 'green' : 'red'}
    className={className}
  />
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
      <BestBidCard value={bestBid} />
      <BestAskCard value={bestAsk} />
      <SpreadCard value={spread} />
      <OrderImbalanceCard value={orderImbalance} />
    </Grid>
  )
}

export default MetricsCards
