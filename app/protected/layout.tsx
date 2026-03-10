import { redirect } from 'next/navigation'

import { ChatWidget } from '@/components/chat-widget'
import { Navbar } from '@/components/navbar'
import { createClient } from '@/lib/server'

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect('/auth/login')
  }

  return (
    <div className="min-h-svh">
      <Navbar email={data.claims.email as string} />
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      <ChatWidget />
    </div>
  )
}
