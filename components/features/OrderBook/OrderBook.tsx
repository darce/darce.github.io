import React, { useState } from 'react'
import { Box } from '@radix-ui/themes'
import './radixStyles'
import { useOrderBook } from './useOrderBook'
import { useOrderBookContext } from './OrderBookProvider'
import OrderBookView from './OrderBookView'
import styles from './OrderBook.module.scss'

export interface OrderBookProps {
    className?: string
}

/**
 * Order Book component - displays real-time cryptocurrency order book data
 * 
 * This component combines the useOrderBook hook (network/state) with
 * OrderBookView (presentation) to create a complete order book display.
 * 
 * When used inside an OrderBookProvider, it shares state with inline metrics.
 * When used standalone, it manages its own state.
 */
const OrderBook: React.FC<OrderBookProps> = ({
    className,
}) => {
    // Check if we're inside a shared provider
    const sharedContext = useOrderBookContext()

    // Use our own hook only if not in a shared context
    const ownHook = useOrderBook({
        // Disable own hook if using shared context
        enabled: !sharedContext
    })

    // Use shared context if available, otherwise use own hook
    const {
        data,
        loading,
        error,
        isConnected,
        symbol,
        setSymbol,
        refresh
    } = sharedContext ?? ownHook

    // After the first book, the view stays mounted, so a change of the pair keeps the menu and its focus.
    const [hasLoaded, setHasLoaded] = useState(false)
    if (data && !hasLoaded) {
        setHasLoaded(true)
    }

    if (!data && !hasLoaded) {
        return (
            <Box className={`${styles.orderBook} ${className || ''}`} role="status" data-book-unavailable={error ? true : undefined}>
                {error ? 'Live prices are not available. Reload the page to try again.' : 'Loading order book data...'}
            </Box>
        )
    }

    return (
        <OrderBookView
            className={className}
            data={data}
            symbol={symbol}
            loading={loading && !error}
            message={error ? 'Live prices are not available. Select Refresh to try again.' : undefined}
            isConnected={isConnected}
            showConnectionStatus={!error}
            onSymbolChange={setSymbol}
            onRefresh={refresh}
        />
    )
}

export default OrderBook
