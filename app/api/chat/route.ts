import { NextRequest, NextResponse } from 'next/server'

const WEBHOOK_URL = 'http://localhost:5678/webhook/0b010859-4772-4eef-90ae-9cac30f9cff3/chat'

export async function POST(request: NextRequest) {
  const body = await request.json()

  const res = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    return NextResponse.json(
      { error: 'Failed to reach chatbot' },
      { status: res.status }
    )
  }

  const data = await res.json()
  return NextResponse.json(data)
}
