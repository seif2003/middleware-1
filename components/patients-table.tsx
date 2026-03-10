'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, Pencil, Plus, Trash2 } from 'lucide-react'

import { createClient } from '@/lib/client'
import { exportToCSV, exportToExcel } from '@/lib/export'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { Textarea } from '@/components/ui/textarea'

type Patient = {
  id: number
  created_at: string
  updated_at: string | null
  nom: string
  prenom: string
  email: string | null
  telephone: string | null
  date_naissance: string | null
  adresse: string | null
  ville: string | null
  code_postal: string | null
  notes: string | null
  statut: string | null
}

const emptyForm = {
  nom: '',
  prenom: '',
  email: '',
  telephone: '',
  date_naissance: '',
  adresse: '',
  ville: '',
  code_postal: '',
  notes: '',
  statut: 'actif',
}

export function PatientsTable() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)

  const supabase = createClient()

  const fetchPatients = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('patient')
      .select('*')
      .order('created_at', { ascending: false })
    setPatients(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchPatients()
  }, [fetchPatients])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setError(null)
    setDialogOpen(true)
  }

  const openEdit = (p: Patient) => {
    setEditingId(p.id)
    setForm({
      nom: p.nom,
      prenom: p.prenom,
      email: p.email ?? '',
      telephone: p.telephone ?? '',
      date_naissance: p.date_naissance ?? '',
      adresse: p.adresse ?? '',
      ville: p.ville ?? '',
      code_postal: p.code_postal ?? '',
      notes: p.notes ?? '',
      statut: p.statut ?? 'actif',
    })
    setError(null)
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const payload = {
      nom: form.nom,
      prenom: form.prenom,
      email: form.email || null,
      telephone: form.telephone || null,
      date_naissance: form.date_naissance || null,
      adresse: form.adresse || null,
      ville: form.ville || null,
      code_postal: form.code_postal || null,
      notes: form.notes || null,
      statut: form.statut,
      updated_at: new Date().toISOString(),
    }

    let err
    if (editingId) {
      ;({ error: err } = await supabase.from('patient').update(payload).eq('id', editingId))
    } else {
      ;({ error: err } = await supabase.from('patient').insert(payload))
    }

    if (err) {
      setError(err.message)
      return
    }
    setDialogOpen(false)
    fetchPatients()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Supprimer ce patient ?')) return
    await supabase.from('patient').delete().eq('id', id)
    fetchPatients()
  }

  const statutColor = (s: string | null) => {
    if (s === 'actif') return 'default' as const
    if (s === 'inactif') return 'secondary' as const
    return 'destructive' as const
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Patients</h1>
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="mr-2 size-4" />
                Exporter
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => exportToCSV(patients as unknown as Record<string, unknown>[], 'patients')}>
                Export CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportToExcel(patients as unknown as Record<string, unknown>[], 'patients')}>
                Export Excel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-2 size-4" />
                Ajouter
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingId ? 'Modifier le patient' : 'Nouveau patient'}</DialogTitle>
                <DialogDescription>
                  {editingId ? 'Modifiez les informations du patient.' : 'Remplissez les informations du patient.'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="nom">Nom</Label>
                    <Input id="nom" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="prenom">Prénom</Label>
                    <Input id="prenom" value={form.prenom} onChange={(e) => setForm({ ...form, prenom: e.target.value })} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="telephone">Téléphone</Label>
                    <Input id="telephone" value={form.telephone} onChange={(e) => setForm({ ...form, telephone: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="date_naissance">Date de naissance</Label>
                    <Input id="date_naissance" type="date" value={form.date_naissance} onChange={(e) => setForm({ ...form, date_naissance: e.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="statut">Statut</Label>
                    <Select value={form.statut} onValueChange={(v) => setForm({ ...form, statut: v })}>
                      <SelectTrigger id="statut">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="actif">Actif</SelectItem>
                        <SelectItem value="inactif">Inactif</SelectItem>
                        <SelectItem value="archive">Archivé</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="adresse">Adresse</Label>
                  <Input id="adresse" value={form.adresse} onChange={(e) => setForm({ ...form, adresse: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="ville">Ville</Label>
                    <Input id="ville" value={form.ville} onChange={(e) => setForm({ ...form, ville: e.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="code_postal">Code postal</Label>
                    <Input id="code_postal" value={form.code_postal} onChange={(e) => setForm({ ...form, code_postal: e.target.value })} />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea id="notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit">{editingId ? 'Enregistrer' : 'Créer'}</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>Prénom</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Téléphone</TableHead>
              <TableHead>Ville</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  Chargement...
                </TableCell>
              </TableRow>
            ) : patients.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  Aucun patient trouvé.
                </TableCell>
              </TableRow>
              ) : (
              patients.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.nom}</TableCell>
                  <TableCell>{p.prenom}</TableCell>
                  <TableCell>{p.email ?? '—'}</TableCell>
                  <TableCell>{p.telephone ?? '—'}</TableCell>
                  <TableCell>{p.ville ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={statutColor(p.statut)}>{p.statut}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-xs" onClick={() => openEdit(p)}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon-xs" onClick={() => handleDelete(p.id)}>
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
