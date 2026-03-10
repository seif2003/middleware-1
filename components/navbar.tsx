'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Activity, LogOut, Radio, Settings, TestTube2, User } from 'lucide-react'

import { createClient } from '@/lib/client'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function Navbar({ email }: { email: string }) {
  const router = useRouter()

  const initials = email
    .split('@')[0]
    .slice(0, 2)
    .toUpperCase()

  const logout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/protected" className="text-lg font-semibold">
            Dashboard
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/protected/produits" className="text-muted-foreground transition-colors hover:text-foreground">
              Produits
            </Link>
            <Link href="/protected/patients" className="text-muted-foreground transition-colors hover:text-foreground">
              Patients
            </Link>
            <Link href="/protected/instruments" className="text-muted-foreground transition-colors hover:text-foreground">
              Instruments
            </Link>
            <Link href="/protected/monitor" className="text-muted-foreground transition-colors hover:text-foreground">
              Monitor
            </Link>
            <Link href="/protected/results" className="text-muted-foreground transition-colors hover:text-foreground">
              Results
            </Link>
          </nav>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full">
              <Avatar className="size-8">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="px-2 py-1.5 text-sm">
              <p className="font-medium">{email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/protected/settings">
                <Settings className="mr-2 size-4" />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout}>
              <LogOut className="mr-2 size-4" />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
