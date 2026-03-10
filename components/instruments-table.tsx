'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Pencil,
  Plug,
  PlugZap,
  Plus,
  Power,
  PowerOff,
  Trash2,
} from 'lucide-react'

import { createClient } from '@/lib/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type Instrument = {
  id: string
  created_at: string
  name: string
  model: string | null
  serial_number: string | null
  protocol: 'ASTM' | 'HL7'
  transport: 'TCP' | 'RS232'
  host: string | null
  port: number | null
  mode: 'client' | 'server' | null
  com_port: string | null
  baud_rate: number
  data_bits: number
  stop_bits: number
  parity: string
  enabled: boolean
  status: string
  last_seen: string | null
}

const defaultForm = {
  name: '',
  model: '',
  serial_number: '',
  protocol: 'ASTM' as 'ASTM' | 'HL7',
  transport: 'TCP' as 'TCP' | 'RS232',
  host: '',
  port: '',
  mode: 'server' as 'client' | 'server',
  com_port: '',
  baud_rate: '9600',
  data_bits: '8',
  stop_bits: '1',
  parity: 'none',
  enabled: true,
}

export function InstrumentsTable() {
  const [instruments, setInstruments] = useState<Instrument[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(defaultForm)
  const [error, setError] = useState<string | null>(null)

  const supabase = createClient()

  const fetchInstruments = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)
    const { data } = await supabase
      .from('instruments')
      .select('*')
      .order('created_at', { ascending: false })
    setInstruments(data ?? [])
    if (showLoading) setLoading(false)
  }, [])

  useEffect(() => {
    fetchInstruments()

    const channel = supabase
      .channel('instruments-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'instruments' },
        () => {
          fetchInstruments(false)
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchInstruments])

  const openCreate = () => {
    setEditingId(null)
    setForm(defaultForm)
    setError(null)
    setDialogOpen(true)
  }

  const openEdit = (inst: Instrument) => {
    setEditingId(inst.id)
    setForm({
      name: inst.name,
      model: inst.model ?? '',
      serial_number: inst.serial_number ?? '',
      protocol: inst.protocol,
      transport: inst.transport,
      host: inst.host ?? '',
      port: inst.port?.toString() ?? '',
      mode: inst.mode ?? 'server',
      com_port: inst.com_port ?? '',
      baud_rate: inst.baud_rate.toString(),
      data_bits: inst.data_bits.toString(),
      stop_bits: inst.stop_bits.toString(),
      parity: inst.parity,
      enabled: inst.enabled,
    })
    setError(null)
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const payload = {
      name: form.name,
      model: form.model || null,
      serial_number: form.serial_number || null,
      protocol: form.protocol,
      transport: form.transport,
      host: form.transport === 'TCP' ? form.host || null : null,
      port: form.transport === 'TCP' && form.port ? Number(form.port) : null,
      mode: form.transport === 'TCP' ? form.mode : null,
      com_port: form.transport === 'RS232' ? form.com_port || null : null,
      baud_rate: Number(form.baud_rate),
      data_bits: Number(form.data_bits),
      stop_bits: Number(form.stop_bits),
      parity: form.parity,
      enabled: form.enabled,
      updated_at: new Date().toISOString(),
    }

    let err
    if (editingId) {
      ;({ error: err } = await supabase.from('instruments').update(payload).eq('id', editingId))
    } else {
      ;({ error: err } = await supabase.from('instruments').insert(payload))
    }

    if (err) {
      setError(err.message)
      return
    }
    setDialogOpen(false)
    fetchInstruments()
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this instrument?')) return
    await supabase.from('instruments').delete().eq('id', id)
    fetchInstruments()
  }

  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const handleToggleEngine = async (inst: Instrument, action: 'connect' | 'disconnect') => {
    setActionLoading(inst.id)
    setError(null)
    try {
      const res = await fetch(`/api/engine?path=/instruments/${inst.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || `Failed to ${action}`)
      }
      // Refresh after a short delay to allow status update
      setTimeout(fetchInstruments, 1000)
    } catch {
      setError('Engine server is not reachable. Make sure it is running (npm run engine).')
    } finally {
      setActionLoading(null)
    }
  }

  const statusColor = (s: string) => {
    if (s === 'connected') return 'default' as const
    if (s === 'connecting') return 'secondary' as const
    if (s === 'error') return 'destructive' as const
    return 'secondary' as const
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Instruments</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-2 size-4" />
              Add Instrument
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Instrument' : 'New Instrument'}</DialogTitle>
              <DialogDescription>
                Configure the instrument connection parameters.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Cobas C311"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="model">Model</Label>
                  <Input
                    id="model"
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="serial_number">Serial Number</Label>
                  <Input
                    id="serial_number"
                    value={form.serial_number}
                    onChange={(e) => setForm({ ...form, serial_number: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Protocol</Label>
                  <Select
                    value={form.protocol}
                    onValueChange={(v) => setForm({ ...form, protocol: v as 'ASTM' | 'HL7' })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ASTM">ASTM E1394</SelectItem>
                      <SelectItem value="HL7">HL7 v2.x</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Transport</Label>
                  <Select
                    value={form.transport}
                    onValueChange={(v) => setForm({ ...form, transport: v as 'TCP' | 'RS232' })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TCP">TCP/IP</SelectItem>
                      <SelectItem value="RS232">RS232 Serial</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* TCP settings */}
              {form.transport === 'TCP' && (
                <>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label>Mode</Label>
                      <Select
                        value={form.mode}
                        onValueChange={(v) =>
                          setForm({ ...form, mode: v as 'client' | 'server' })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="server">Server (Listen)</SelectItem>
                          <SelectItem value="client">Client (Connect)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="host">Host / IP</Label>
                      <Input
                        id="host"
                        value={form.host}
                        onChange={(e) => setForm({ ...form, host: e.target.value })}
                        placeholder={form.mode === 'server' ? '0.0.0.0' : '192.168.1.100'}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="port">Port</Label>
                      <Input
                        id="port"
                        type="number"
                        value={form.port}
                        onChange={(e) => setForm({ ...form, port: e.target.value })}
                        placeholder="9000"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Serial settings */}
              {form.transport === 'RS232' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="com_port">COM Port</Label>
                      <Input
                        id="com_port"
                        value={form.com_port}
                        onChange={(e) => setForm({ ...form, com_port: e.target.value })}
                        placeholder="COM3"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="baud_rate">Baud Rate</Label>
                      <Select
                        value={form.baud_rate}
                        onValueChange={(v) => setForm({ ...form, baud_rate: v })}
                      >
                        <SelectTrigger id="baud_rate">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1200">1200</SelectItem>
                          <SelectItem value="2400">2400</SelectItem>
                          <SelectItem value="4800">4800</SelectItem>
                          <SelectItem value="9600">9600</SelectItem>
                          <SelectItem value="19200">19200</SelectItem>
                          <SelectItem value="38400">38400</SelectItem>
                          <SelectItem value="57600">57600</SelectItem>
                          <SelectItem value="115200">115200</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label>Data Bits</Label>
                      <Select
                        value={form.data_bits}
                        onValueChange={(v) => setForm({ ...form, data_bits: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="7">7</SelectItem>
                          <SelectItem value="8">8</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label>Stop Bits</Label>
                      <Select
                        value={form.stop_bits}
                        onValueChange={(v) => setForm({ ...form, stop_bits: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">1</SelectItem>
                          <SelectItem value="2">2</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label>Parity</Label>
                      <Select
                        value={form.parity}
                        onValueChange={(v) => setForm({ ...form, parity: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">None</SelectItem>
                          <SelectItem value="even">Even</SelectItem>
                          <SelectItem value="odd">Odd</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="enabled"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="size-4 rounded border"
                />
                <Label htmlFor="enabled">Enabled (auto-connect on engine start)</Label>
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit">{editingId ? 'Save' : 'Create'}</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && !dialogOpen && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Protocol</TableHead>
              <TableHead>Transport</TableHead>
              <TableHead>Connection</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : instruments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  No instruments configured. Add one to get started.
                </TableCell>
              </TableRow>
            ) : (
              instruments.map((inst) => (
                <TableRow key={inst.id}>
                  <TableCell>
                    <div className="font-medium">{inst.name}</div>
                    {inst.model && (
                      <div className="text-xs text-muted-foreground">{inst.model}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{inst.protocol}</Badge>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm">
                      {inst.transport === 'TCP'
                        ? `${inst.mode === 'server' ? 'Listen' : 'Connect'} ${inst.host || '*'}:${inst.port}`
                        : `${inst.com_port} @ ${inst.baud_rate}`}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`size-2 rounded-full ${
                          inst.status === 'connected'
                            ? 'bg-green-500'
                            : inst.status === 'error'
                              ? 'bg-red-500'
                              : 'bg-gray-400'
                        }`}
                      />
                      <Badge variant={statusColor(inst.status)}>{inst.status}</Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    {inst.enabled ? (
                      <Badge variant="default">Enabled</Badge>
                    ) : (
                      <Badge variant="secondary">Disabled</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {inst.status === 'connected' ? (
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="Disconnect"
                          disabled={actionLoading === inst.id}
                          onClick={() => handleToggleEngine(inst, 'disconnect')}
                        >
                          <PowerOff className="size-3.5" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="Connect"
                          disabled={actionLoading === inst.id}
                          onClick={() => handleToggleEngine(inst, 'connect')}
                        >
                          <PlugZap className="size-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => openEdit(inst)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleDelete(inst.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
