import { useCallback, useEffect, useRef, useState } from 'react'

const MAX_RECONNECT_DELAY_MS = 30_000
const BASE_RECONNECT_DELAY_MS = 1_000

function detachHandlers(ws: WebSocket) {
    ws.onopen = null
    ws.onmessage = null
    ws.onerror = null
    ws.onclose = null
}

export interface UseWebSocketOptions<T> {
    url: string
    enabled?: boolean
    parseMessage?: (event: MessageEvent) => T | null
    onOpen?: () => void
    onClose?: () => void
    onError?: (error: Event) => void
}

export interface UseWebSocketResult<T> {
    data: T | null
    isConnected: boolean
    error: string | null
    reconnect: () => void
}

/**
 * Generic hook for managing WebSocket connections with auto-reconnect.
 * Uses exponential backoff when the connection drops unexpectedly.
 */
export function useWebSocket<T>({
    url,
    enabled = true,
    parseMessage,
    onOpen,
    onClose,
    onError
}: UseWebSocketOptions<T>): UseWebSocketResult<T> {
    const [data, setData] = useState<T | null>(null)
    const [dataUrl, setDataUrl] = useState(url)
    const [isConnected, setIsConnected] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const wsRef = useRef<WebSocket | null>(null)
    const reconnectAttemptRef = useRef(0)
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const intentionalCloseRef = useRef(false)

    // Reset before rendering a different stream, but retain data across retries.
    if (dataUrl !== url) {
        setDataUrl(url)
        setData(null)
        setError(null)
    }

    const clearReconnectTimer = useCallback(() => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current)
            reconnectTimerRef.current = null
        }
    }, [])

    // Parse WebSocket message
    const handleMessage = useCallback((event: MessageEvent) => {
        try {
            if (parseMessage) {
                const parsed = parseMessage(event)
                if (parsed === null) return
                setData(parsed)
            } else {
                setData(JSON.parse(event.data))
            }
            setError(null)
        } catch {
            // Silently drop unparseable messages
        }
    }, [parseMessage])

    // Connect to WebSocket
    const connect = useCallback(() => {
        clearReconnectTimer()
        intentionalCloseRef.current = false

        if (wsRef.current) {
            detachHandlers(wsRef.current)
            wsRef.current.close()
        }

        const ws = new WebSocket(url)

        ws.onopen = () => {
            if (wsRef.current !== ws) return
            setIsConnected(true)
            reconnectAttemptRef.current = 0
            onOpen?.()
        }

        ws.onmessage = (event) => {
            if (wsRef.current !== ws) return
            handleMessage(event)
        }

        ws.onerror = (e) => {
            if (wsRef.current !== ws) return
            setError('WebSocket connection error')
            setIsConnected(false)
            onError?.(e)
        }

        ws.onclose = () => {
            if (wsRef.current !== ws) return
            detachHandlers(ws)
            wsRef.current = null
            setIsConnected(false)
            onClose?.()

            // Auto-reconnect with exponential backoff unless intentionally closed
            if (!intentionalCloseRef.current) {
                setError('WebSocket connection closed')
                const attempt = reconnectAttemptRef.current
                const delay = Math.min(
                    BASE_RECONNECT_DELAY_MS * Math.pow(2, attempt),
                    MAX_RECONNECT_DELAY_MS
                )
                reconnectAttemptRef.current = attempt + 1
                // Self-reference: `connect` is still in its temporal dead zone
                // while this factory runs, but onclose cannot fire before the
                // binding is initialised, so the recursion is safe. Rewriting it
                // through a ref changes which generation of `connect` reconnects,
                // which is not a change to make without exercising the socket.
                // eslint-disable-next-line react-hooks/immutability
                reconnectTimerRef.current = setTimeout(connect, delay)
            }
        }

        wsRef.current = ws
    }, [url, handleMessage, onOpen, onClose, onError, clearReconnectTimer])

    // Disconnect from WebSocket
    const disconnect = useCallback(() => {
        intentionalCloseRef.current = true
        clearReconnectTimer()
        if (wsRef.current) {
            detachHandlers(wsRef.current)
            wsRef.current.close()
            wsRef.current = null
            setIsConnected(false)
        }
    }, [clearReconnectTimer])

    useEffect(() => {
        reconnectAttemptRef.current = 0
    }, [url])

    useEffect(() => {
        if (enabled) {
            connect()
        } else {
            disconnect()
        }

        return () => {
            disconnect()
        }
    }, [enabled, connect, disconnect])

    // After a lost connection the old data is out of date, so a new try starts without it.
    const reconnect = useCallback(() => {
        if (error) {
            setData(null)
            setError(null)
        }
        connect()
    }, [error, connect])

    return {
        data,
        isConnected,
        error,
        reconnect
    }
}
