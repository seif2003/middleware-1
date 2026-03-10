import { redirect } from 'next/navigation'

import { SettingsTabs } from '@/components/settings-tabs'
import { createClient } from '@/lib/server'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect('/auth/login')
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Manage your account settings.</p>
      </div>
      <SettingsTabs email={data.claims.email as string} />
    </div>
  )
}
