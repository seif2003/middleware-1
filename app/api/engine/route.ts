import { NextRequest, NextResponse } from 'next/server'

const ENGINE_URL = process.env.ENGINE_URL || 'http://localhost:4000'

export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get('path') || '/status'

  try {
    const res = await fetch(`${ENGINE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
    })

    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json(
      { error: 'Engine server is not reachable. Make sure it is running (npm run engine).' },
      { status: 502 },
    )
  }
}

export async function POST(request: NextRequest) {
  const path = request.nextUrl.searchParams.get('path')
  if (!path) {
    return NextResponse.json({ error: 'Missing path parameter' }, { status: 400 })
  }

  const body = await request.json().catch(() => ({}))

  try {
    const res = await fetch(`${ENGINE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json(
      { error: 'Engine server is not reachable. Make sure it is running (npm run engine).' },
      { status: 502 },
    )
  }
}
