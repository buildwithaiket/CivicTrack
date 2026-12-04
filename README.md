# CivicTrack

**Smart Public Grievance Management System**  
BCA Major Project · React + TypeScript · Cloudflare Workers · Cloudflare D1

CivicTrack is an academic web application that lets citizens report civic issues, lets department officers manage assigned complaints, and gives administrators a central view of complaint activity.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Citizen | citizen@civictrack.demo | citizen123 |
| Department officer | officer@civictrack.demo | officer123 |
| Administrator | admin@civictrack.demo | admin123 |

These are fictional project-demo accounts seeded by the database migration. This is an academic prototype, not an official government service.

## Stack

- React 18 + TypeScript + Vite
- Cloudflare Workers for the API and static asset delivery
- Cloudflare D1 (SQLite) for relational data
- GitHub for source control

## Local development

1. Install Node.js 20 or newer.
2. Install dependencies: `npm install`
3. Start the Worker API: `npm run dev:worker`
4. In a second terminal, start Vite: `npm run dev`
5. Open `http://localhost:5173`.

The Vite development server proxies `/api` requests to the local Worker at port 8787.

## Cloudflare setup

The D1 database is named `civictrack-db`. Its database ID is configured in `wrangler.jsonc`.

Apply the initial schema and demo records:

```bash
npm run db:migrate:remote
```

Build and deploy:

```bash
npm run deploy
```

Cloudflare Wrangler must be authenticated to the account that owns the D1 database. The Worker uses the `DB` D1 binding and `ASSETS` static asset binding.

## Main workflows

- Citizen registration, login and complaint submission
- Complaint reference generation and status tracking
- Administrator review and department assignment
- Officer complaint progress updates and resolution
- Citizen feedback for resolved complaints
- Department directory and complaint statistics

## Project structure

```
civictrack/
├── migrations/
│   └── 0001_initial_schema.sql
├── src/
│   ├── worker/
│   │   └── index.ts
│   ├── App.tsx
│   ├── main.tsx
│   ├── styles.css
│   └── types.ts
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc
```
