'use client'

import { useEffect, useRef, useState } from 'react'
import { Activity, Circle, RefreshCw, Wifi, WifiOff } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const ENGINE_WS = process.env.NEXT_PUBLIC_ENGINE_WS || 'ws://localhost:4000/ws'

interface InstrumentStatus {
  id: string
  name: string
  protocol: string
  transport: string
  status: string
  lastError?: string
}

interface EngineStatus {
  running: boolean
  instruments: InstrumentStatus[]
}

interface LogEntry {
  id: number
  time: string
  instrumentName: string
  type: string
  message: string
}

export function ConnectionMonitor() {
  const [wsConnected, setWsConnected] = useState(false)
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const logIdRef = useRef(0)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const addLog = (instrumentName: string, type: string, message: string) => {
    logIdRef.current++
    setLogs((prev) => [
      {
        id: logIdRef.current,
        time: new Date().toLocaleTimeString(),
        instrumentName,
        type,
        message,
      },
      ...prev.slice(0, 199), // keep last 200
    ])
  }

  const connectWs = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    try {
      const ws = new WebSocket(ENGINE_WS)
      wsRef.current = ws

      ws.onopen = () => {
        setWsConnected(true)
        addLog('Engine', 'info', 'WebSocket connected to middleware engine')
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)

          if (msg.type === 'init') {
            setEngineStatus(msg.data)
            return
          }

          // Live events from engine
          const name = msg.instrumentName || 'Unknown'

          if (msg.type === 'connection') {
            addLog(name, 'connection', `Status: ${msg.data?.status}`)
            // Refresh status
            fetchStatus()
          } else if (msg.type === 'result') {
            addLog(name, 'result', 'Received test results')
          } else if (msg.type === 'error') {
            addLog(name, 'error', msg.data?.message || 'Unknown error')
          } else if (msg.type === 'message') {
            addLog(name, 'message', `Protocol frame received`)
          }
        } catch {
          // ignore parse errors
        }
      }

      ws.onclose = () => {
        setWsConnected(false)
        addLog('Engine', 'info', 'WebSocket disconnected')
        // Auto-reconnect
        reconnectTimer.current = setTimeout(connectWs, 3000)
      }

      ws.onerror = () => {
        ws.close()
      }
    } catch {
      // Engine not running
      reconnectTimer.current = setTimeout(connectWs, 3000)
    }
  }

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/engine?path=/status')
      if (res.ok) {
        const data = await res.json()
        setEngineStatus(data)
      }
    } catch {
      // Engine might not be running
    }
  }

  useEffect(() => {
    fetchStatus()
    connectWs()
    return () => {
      clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [])

  const statusIcon = (status: string) => {
    if (status === 'connected') return <Circle className="size-3 fill-green-500 text-green-500" />
    if (status === 'error') return <Circle className="size-3 fill-red-500 text-red-500" />
    if (status === 'connecting') return <Circle className="size-3 fill-yellow-500 text-yellow-500" />
    return <Circle className="size-3 fill-gray-400 text-gray-400" />
  }

  const logTypeColor = (type: string) => {
    if (type === 'error') return 'text-red-500'
    if (type === 'connection') return 'text-blue-500'
    if (type === 'result') return 'text-green-500'
    return 'text-muted-foreground'
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Connection Monitor</h1>
        <div className="flex items-center gap-2">
          <Badge variant={wsConnected ? 'default' : 'secondary'}>
            {wsConnected ? (
              <Wifi className="mr-1 size-3" />
            ) : (
              <WifiOff className="mr-1 size-3" />
            )}
            {wsConnected ? 'Live' : 'Disconnected'}
          </Badge>
          <Button variant="outline" size="sm" onClick={fetchStatus}>
            <RefreshCw className="mr-2 size-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Engine Status */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Engine
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              {engineStatus?.running ? (
                <>
                  <Circle className="size-3 fill-green-500 text-green-500" />
                  <span className="font-semibold">Running</span>
                </>
              ) : (
                <>
                  <Circle className="size-3 fill-gray-400 text-gray-400" />
                  <span className="font-semibold text-muted-foreground">Stopped</span>
                </>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Connected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold">
              {engineStatus?.instruments.filter((i) => i.status === 'connected').length ?? 0}
            </span>
            <span className="ml-1 text-muted-foreground">
              / {engineStatus?.instruments.length ?? 0}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Errors
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-red-500">
              {engineStatus?.instruments.filter((i) => i.status === 'error').length ?? 0}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Instruments Status */}
      {engineStatus && engineStatus.instruments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Instrument Connections</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Instrument</TableHead>
                  <TableHead>Protocol</TableHead>
                  <TableHead>Transport</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {engineStatus.instruments.map((inst) => (
                  <TableRow key={inst.id}>
                    <TableCell className="font-medium">{inst.name}</TableCell>
                    <TableCell>{inst.protocol}</TableCell>
                    <TableCell>{inst.transport}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {statusIcon(inst.status)}
                        <span>{inst.status}</span>
                        {inst.lastError && (
                          <span className="text-xs text-red-500">({inst.lastError})</span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Live Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="size-4" />
            Live Message Log
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="max-h-96 overflow-y-auto rounded border bg-muted/30 p-2 font-mono text-xs">
            {logs.length === 0 ? (
              <p className="py-4 text-center text-muted-foreground">
                No messages yet. Events will appear here in real-time.
              </p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="flex gap-2 border-b border-border/50 py-1 last:border-0">
                  <span className="shrink-0 text-muted-foreground">{log.time}</span>
                  <span className="shrink-0 font-medium">[{log.instrumentName}]</span>
                  <span className={logTypeColor(log.type)}>{log.message}</span>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
