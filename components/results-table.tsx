'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Download, RefreshCw, Search } from 'lucide-react'

import { createClient } from '@/lib/client'
import { exportToCSV, exportToExcel } from '@/lib/export'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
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

type Result = {
  id: string
  created_at: string
  instrument_id: string
  sample_id: string | null
  test_code: string | null
  test_name: string | null
  value: string | null
  unit: string | null
  reference_range: string | null
  flags: string | null
  status: string
  patient_id: string | null
  patient_name: string | null
  validated_at: string | null
  instruments?: { name: string } | null
}

export function ResultsTable() {
  const [results, setResults] = useState<Result[]>([])
  const [instruments, setInstruments] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [instrumentFilter, setInstrumentFilter] = useState('all')

  const supabase = createClient()

  const fetchInstruments = useCallback(async () => {
    const { data } = await supabase.from('instruments').select('id, name').order('name')
    setInstruments(data ?? [])
  }, [])

  const fetchResults = useCallback(async () => {
    setLoading(true)
    let query = supabase
      .from('results')
      .select('*, instruments(name)')
      .order('created_at', { ascending: false })
      .limit(200)

    if (statusFilter !== 'all') {
      query = query.eq('status', statusFilter)
    }
    if (instrumentFilter !== 'all') {
      query = query.eq('instrument_id', instrumentFilter)
    }
    if (searchQuery.trim()) {
      query = query.or(
        `sample_id.ilike.%${searchQuery}%,test_code.ilike.%${searchQuery}%,patient_name.ilike.%${searchQuery}%,patient_id.ilike.%${searchQuery}%`
      )
    }

    const { data } = await query
    setResults(data ?? [])
    setLoading(false)
  }, [statusFilter, instrumentFilter, searchQuery])

  useEffect(() => {
    fetchInstruments()
  }, [fetchInstruments])

  useEffect(() => {
    fetchResults()
  }, [fetchResults])

  const handleValidate = async (id: string) => {
    await supabase
      .from('results')
      .update({ status: 'validated', validated_at: new Date().toISOString() })
      .eq('id', id)
    fetchResults()
  }

  const handleValidateAll = async () => {
    const pending = results.filter((r) => r.status === 'pending' || r.status === 'final')
    if (pending.length === 0) return
    if (!confirm(`Validate ${pending.length} results?`)) return

    for (const r of pending) {
      await supabase
        .from('results')
        .update({ status: 'validated', validated_at: new Date().toISOString() })
        .eq('id', r.id)
    }
    fetchResults()
  }

  const flagColor = (flags: string | null) => {
    if (!flags) return ''
    if (flags.includes('H') || flags.includes('HH')) return 'text-red-600 font-semibold'
    if (flags.includes('L') || flags.includes('LL')) return 'text-blue-600 font-semibold'
    if (flags === 'N') return 'text-green-600'
    return ''
  }

  const statusBadge = (status: string) => {
    if (status === 'validated') return 'default' as const
    if (status === 'final') return 'secondary' as const
    return 'secondary' as const
  }

  const exportData = results.map((r) => ({
    Date: new Date(r.created_at).toLocaleString(),
    Instrument: (r.instruments as unknown as { name: string })?.name || '',
    'Sample ID': r.sample_id || '',
    'Patient ID': r.patient_id || '',
    'Patient Name': r.patient_name || '',
    'Test Code': r.test_code || '',
    'Test Name': r.test_name || '',
    Value: r.value || '',
    Unit: r.unit || '',
    'Ref Range': r.reference_range || '',
    Flags: r.flags || '',
    Status: r.status,
  }))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Results</h1>
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="mr-2 size-4" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onClick={() => exportToCSV(exportData as unknown as Record<string, unknown>[], 'results')}
              >
                Export CSV
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => exportToExcel(exportData as unknown as Record<string, unknown>[], 'results')}
              >
                Export Excel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={handleValidateAll}>
            <Check className="mr-2 size-4" />
            Validate All
          </Button>
          <Button variant="outline" size="sm" onClick={fetchResults}>
            <RefreshCw className="mr-2 size-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by sample, patient, test..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="final">Final</SelectItem>
            <SelectItem value="validated">Validated</SelectItem>
          </SelectContent>
        </Select>
        <Select value={instrumentFilter} onValueChange={setInstrumentFilter}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Instrument" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Instruments</SelectItem>
            {instruments.map((inst) => (
              <SelectItem key={inst.id} value={inst.id}>
                {inst.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Instrument</TableHead>
              <TableHead>Sample</TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>Test</TableHead>
              <TableHead className="text-right">Value</TableHead>
              <TableHead>Unit</TableHead>
              <TableHead>Ref Range</TableHead>
              <TableHead>Flags</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="py-8 text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : results.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="py-8 text-center text-muted-foreground">
                  No results found.
                </TableCell>
              </TableRow>
            ) : (
              results.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-sm">
                    {(r.instruments as unknown as { name: string })?.name || '—'}
                  </TableCell>
                  <TableCell className="font-medium">{r.sample_id || '—'}</TableCell>
                  <TableCell>
                    <div className="text-sm">{r.patient_name || '—'}</div>
                    {r.patient_id && (
                      <div className="text-xs text-muted-foreground">{r.patient_id}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{r.test_code || '—'}</div>
                  </TableCell>
                  <TableCell className={`text-right font-mono ${flagColor(r.flags)}`}>
                    {r.value || '—'}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.unit || ''}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.reference_range || ''}
                  </TableCell>
                  <TableCell>
                    {r.flags && r.flags !== 'N' ? (
                      <Badge variant="destructive">{r.flags}</Badge>
                    ) : r.flags === 'N' ? (
                      <Badge variant="secondary">N</Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusBadge(r.status)}>{r.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {r.status !== 'validated' && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        title="Validate"
                        onClick={() => handleValidate(r.id)}
                      >
                        <Check className="size-3.5" />
                      </Button>
                    )}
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
