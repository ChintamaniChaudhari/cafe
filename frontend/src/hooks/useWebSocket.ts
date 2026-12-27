/**
 * useWebSocket hook — manages a WebSocket connection with bounded exponential
 * backoff, visibility-aware pausing, and clean unmount teardown.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

interface UseWebSocketOptions {
  onMessage: (data: unknown) => void
  reconnectDelay?: number
  maxRetries?: number
  enabled?: boolean
}

export function useWebSocket(url: string, options: UseWebSocketOptions) {
  const { onMessage, reconnectDelay = 1000, maxRetries = 10, enabled = true } = options
  const wsRef = useRef<WebSocket | null>(null)
  const [connected, setConnected] = useState(false)
  const [hasLongDisconnect, setHasLongDisconnect] = useState(false)
  const [reconnectExhausted, setReconnectExhausted] = useState(false)

  const reconnectAttempts = useRef(0)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const disconnectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unmountedRef = useRef(false)
  const onMessageRef = useRef(onMessage)

  useEffect(() => {
    onMessageRef.current = onMessage
  }, [onMessage])

  const clearTimers = useCallback(() => {
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current)
      reconnectTimer.current = undefined
    }
    if (disconnectTimer.current) {
      clearTimeout(disconnectTimer.current)
      disconnectTimer.current = undefined
    }
  }, [])

  const scheduleReconnect = useCallback(
    (connectFn: () => void) => {
      if (unmountedRef.current) return

      // Pause background retries while tab is hidden to avoid waking sleeping hosts
      if (typeof document !== 'undefined' && document.hidden) {
        return
      }

      if (reconnectAttempts.current >= maxRetries) {
        setReconnectExhausted(true)
        setHasLongDisconnect(true)
        console.warn('[WS] Max reconnect attempts reached; pausing automatic retries.')
        return
      }

      const delay = Math.min(reconnectDelay * Math.pow(2, reconnectAttempts.current), 30000)
      reconnectAttempts.current += 1
      console.log('[WS] Disconnected, reconnecting in', delay, 'ms')
      reconnectTimer.current = setTimeout(connectFn, delay)
    },
    [maxRetries, reconnectDelay],
  )

  const connect = useCallback(() => {
    if (!enabled || unmountedRef.current) return
    if (typeof document !== 'undefined' && document.hidden) return

    try {
      const ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close()
          return
        }
        setConnected(true)
        setHasLongDisconnect(false)
        setReconnectExhausted(false)
        reconnectAttempts.current = 0
        if (disconnectTimer.current) {
          clearTimeout(disconnectTimer.current)
          disconnectTimer.current = undefined
        }
        console.log('[WS] Connected to', url)
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          onMessageRef.current(data)
        } catch {
          console.error('[WS] Failed to parse message')
        }
      }

      ws.onclose = () => {
        setConnected(false)
        if (unmountedRef.current) return

        if (reconnectAttempts.current === 0 && !disconnectTimer.current) {
          disconnectTimer.current = setTimeout(() => {
            if (!unmountedRef.current) setHasLongDisconnect(true)
          }, 10000)
        }

        scheduleReconnect(connect)
      }

      ws.onerror = () => {
        ws.close()
      }
    } catch (e) {
      console.error('[WS] Connection error:', e)
      scheduleReconnect(connect)
    }
  }, [url, scheduleReconnect])

  const retry = useCallback(() => {
    clearTimers()
    reconnectAttempts.current = 0
    setReconnectExhausted(false)
    setHasLongDisconnect(false)
    connect()
  }, [clearTimers, connect])

  useEffect(() => {
    if (!enabled) {
      clearTimers()
      wsRef.current?.close()
      setConnected(false)
      return
    }
    unmountedRef.current = false
    connect()

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (reconnectTimer.current) {
          clearTimeout(reconnectTimer.current)
          reconnectTimer.current = undefined
        }
        return
      }
      // Resume connection when tab becomes visible again
      const state = wsRef.current?.readyState
      if (state !== WebSocket.OPEN && state !== WebSocket.CONNECTING) {
        retry()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      unmountedRef.current = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearTimers()
      wsRef.current?.close()
    }
  }, [enabled, connect, clearTimers, retry])

  const send = useCallback((data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data))
    }
  }, [])

  return { connected, hasLongDisconnect, reconnectExhausted, retry, send }
}
