import { createClient } from '@/lib/server'
import { redirect } from 'next/navigation'

export default async function ProtectedPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect('/auth/login')
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">
        Welcome, {(data.claims.user_metadata as Record<string, string>)?.display_name || (data.claims.email as string)}
      </h1>
      <p className="mt-2 text-muted-foreground">
        This is your protected dashboard.
      </p>
    </div>
  )
}
