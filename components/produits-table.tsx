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

type Produit = {
  id: number
  created_at: string
  titre: string | null
  description: string | null
  categorie: string | null
  prix: number | null
  quantite: number | null
  statut: string | null
  image_url: string | null
  updated_at: string | null
}

const emptyForm = {
  titre: '',
  description: '',
  categorie: '',
  prix: '',
  quantite: '',
  statut: 'actif',
  image_url: '',
}

export function ProduitsTable() {
  const [produits, setProduits] = useState<Produit[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)

  const supabase = createClient()

  const fetchProduits = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('produit')
      .select('*')
      .order('created_at', { ascending: false })
    setProduits(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchProduits()
  }, [fetchProduits])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setError(null)
    setDialogOpen(true)
  }

  const openEdit = (p: Produit) => {
    setEditingId(p.id)
    setForm({
      titre: p.titre ?? '',
      description: p.description ?? '',
      categorie: p.categorie ?? '',
      prix: p.prix?.toString() ?? '',
      quantite: p.quantite?.toString() ?? '',
      statut: p.statut ?? 'actif',
      image_url: p.image_url ?? '',
    })
    setError(null)
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const payload = {
      titre: form.titre || null,
      description: form.description || null,
      categorie: form.categorie || null,
      prix: form.prix ? Number(form.prix) : null,
      quantite: form.quantite ? Number(form.quantite) : null,
      statut: form.statut,
      image_url: form.image_url || null,
      updated_at: new Date().toISOString(),
    }

    let err
    if (editingId) {
      ;({ error: err } = await supabase.from('produit').update(payload).eq('id', editingId))
    } else {
      ;({ error: err } = await supabase.from('produit').insert(payload))
    }

    if (err) {
      setError(err.message)
      return
    }
    setDialogOpen(false)
    fetchProduits()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Supprimer ce produit ?')) return
    await supabase.from('produit').delete().eq('id', id)
    fetchProduits()
  }

  const statutColor = (s: string | null) => {
    if (s === 'actif') return 'default' as const
    if (s === 'inactif') return 'secondary' as const
    return 'destructive' as const
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Produits</h1>
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="mr-2 size-4" />
                Exporter
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => exportToCSV(produits as unknown as Record<string, unknown>[], 'produits')}>
                Export CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportToExcel(produits as unknown as Record<string, unknown>[], 'produits')}>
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
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{editingId ? 'Modifier le produit' : 'Nouveau produit'}</DialogTitle>
                <DialogDescription>
                  {editingId ? 'Modifiez les informations du produit.' : 'Remplissez les informations du produit.'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="titre">Titre</Label>
                  <Input id="titre" value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea id="description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="categorie">Catégorie</Label>
                    <Input id="categorie" value={form.categorie} onChange={(e) => setForm({ ...form, categorie: e.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="prix">Prix</Label>
                    <Input id="prix" type="number" value={form.prix} onChange={(e) => setForm({ ...form, prix: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="quantite">Quantité</Label>
                    <Input id="quantite" type="number" value={form.quantite} onChange={(e) => setForm({ ...form, quantite: e.target.value })} />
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
                        <SelectItem value="rupture">Rupture</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="image_url">Image URL</Label>
                  <Input id="image_url" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} />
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
              <TableHead>Titre</TableHead>
              <TableHead>Catégorie</TableHead>
              <TableHead className="text-right">Prix</TableHead>
              <TableHead className="text-right">Quantité</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Chargement...
                </TableCell>
              </TableRow>
            ) : produits.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Aucun produit trouvé.
                </TableCell>
              </TableRow>
            ) : (
              produits.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.titre}</TableCell>
                  <TableCell>{p.categorie ?? '—'}</TableCell>
                  <TableCell className="text-right">{p.prix != null ? `${p.prix} DA` : '—'}</TableCell>
                  <TableCell className="text-right">{p.quantite ?? '—'}</TableCell>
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
