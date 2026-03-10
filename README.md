# Laboratory Middleware Engine

A **Next.js + Supabase** laboratory information system with a standalone **middleware engine** that connects to lab instruments via ASTM E1394 and HL7 v2.x protocols over TCP/IP or RS232.

## Architecture

```
┌─────────────────────┐       HTTP / WS        ┌──────────────────────┐
│  Next.js Web App    │◄──────────────────────►│  Middleware Engine    │
│  (port 3000)        │   /api/engine proxy     │  (port 4000)         │
│                     │                         │                      │
│  • Auth (Supabase)  │                         │  • ASTM E1381/E1394  │
│  • Instruments CRUD │                         │  • HL7 v2.x / MLLP  │
│  • Live Monitor     │                         │  • TCP client/server │
│  • Results Viewer   │                         │  • RS232 serial      │
└─────────────────────┘                         └──────┬───────────────┘
                                                       │  TCP / RS232
                                                       ▼
                                                ┌──────────────┐
                                                │ Lab Instruments│
                                                └──────────────┘
```

## Prerequisites

- **Node.js** 18+
- A **Supabase** project (hosted or self-hosted)

## Setup

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd test

# Install web app dependencies
npm install

# Install middleware engine dependencies
cd server
npm install
cd ..
```

### 2. Configure environment variables

```bash
cp .env.local.example .env.local
```

Edit `.env.local` and fill in your Supabase credentials:

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only) |

### 3. Set up the database

Open the **SQL Editor** in your Supabase project dashboard and run the contents of [`supabase/schema.sql`](supabase/schema.sql). This creates all 7 tables (`produit`, `patient`, `instruments`, `channels`, `orders`, `results`, `message_log`), enables Row Level Security with the required policies, and configures Realtime on the `instruments` table.

### 4. Start the middleware engine

In a terminal:

```bash
npm run engine
```

This starts the engine server on port 4000 (configurable via `ENGINE_PORT`).

### 5. Start the web app

In another terminal:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

1. **Sign up / Log in** at `/auth/login`
2. **Add instruments** at `/protected/instruments` — configure protocol (ASTM/HL7), transport (TCP/RS232), and connection parameters
3. **Connect** an instrument using the plug button — requires the engine to be running
4. **Monitor** live connections at `/protected/monitor`
5. **View results** at `/protected/results` — search, filter, validate, and export to CSV

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the Next.js app for production |
| `npm start` | Start the Next.js production server |
| `npm run engine` | Start the middleware engine (development, with watch) |
| `npm run engine:start` | Start the middleware engine (production) |
| `npm run lint` | Run ESLint |

## Tech Stack

- **Frontend**: Next.js 16, React 19, Tailwind CSS 4, shadcn/ui v4
- **Backend**: Supabase (Auth, PostgreSQL, Realtime)
- **Middleware Engine**: Node.js, TypeScript, raw TCP/Serial
- **Protocols**: ASTM E1381 LLP + E1394, HL7 v2.x + MLLP
