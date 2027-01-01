import { OrderBookData, OrderBookEntry, OrderBookMetrics } from '../../../types'

/** An empty side has no best price, so the values that need it are null. */
type CardMetric = 'bestBid' | 'bestAsk' | 'spread' | 'orderImbalance'
export type ViewMetrics = Omit<OrderBookMetrics, CardMetric> & Record<CardMetric, number | null>

/** The levels start with the best price. A level without an amount is not an offer. */
const bestPrice = (entries: OrderBookEntry[]): number | null => entries.find(entry => entry.size > 0)?.price ?? null

/**
 * Calculate order book metrics from raw data. Without data, the book counts as empty.
 */
export const calculateMetrics = (data: OrderBookData | null): ViewMetrics => {
  const bids = data?.bids || []
  const asks = data?.asks || []

  const totalBidVolume = bids.reduce((sum, entry) => sum + entry.size, 0)
  const totalAskVolume = asks.reduce((sum, entry) => sum + entry.size, 0)

  const bestBid = bestPrice(bids)
  const bestAsk = bestPrice(asks)

  const spread = bestBid === null || bestAsk === null ? null : bestAsk - bestBid
  const totalVolume = totalBidVolume + totalAskVolume
  const orderImbalance = totalVolume > 0 ? (totalBidVolume - totalAskVolume) / totalVolume : null

  return {
    spread,
    orderImbalance,
    bestBid,
    bestAsk,
    totalBidVolume,
    totalAskVolume,
  }
}
