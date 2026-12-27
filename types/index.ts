import { MDXRemoteSerializeResult } from 'next-mdx-remote'

export interface MetaLink {
    url: string
    label: string
}

export interface MetaImage {
    src: string
    alt: string
    caption?: string
    credit?: string
    position?: string
    scale?: number
}

export interface MetaData {
    index?: number
    year?: number
    title?: string
    subtitle?: string
    description?: string
    details?: string
    thumbnail?: MetaImage
    masthead?: MetaImage
    links?: MetaLink[]
    images?: MetaImage[]
    tags?: string[]
    type?: 'experiment' | 'method' | 'note'
    status?: 'registered' | 'running' | 'measured' | 'rerun' | 'closed'
    articleLayout?: 'flow' | 'steps' | 'study'
}

export interface ContentIndexData {
    slug: string
    metaData: MetaData
}

export interface MarkdownData extends ContentIndexData {
    mdxSource: MDXRemoteSerializeResult
}

// OrderBook types for Binance API data
export interface OrderBookEntry {
    price: number
    size: number
}

export interface OrderBookData {
    symbol: string
    lastUpdateId: number
    asks: OrderBookEntry[]
    bids: OrderBookEntry[]
}

export interface OrderBookMetrics {
    spread: number
    orderImbalance: number
    significantBids: OrderBookEntry[]
    significantAsks: OrderBookEntry[]
    bestBid: number
    bestAsk: number
    totalBidVolume: number
    totalAskVolume: number
}
