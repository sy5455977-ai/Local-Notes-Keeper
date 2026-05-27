# PocketNotebook

AI-powered research notebook app — create notebooks, add sources (text/URL/note/PDF/Excel), chat with AI grounded in those sources, and generate summaries, mind maps, quizzes, and flashcards.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, served at /api)
- `pnpm --filter @workspace/app run dev` — run the frontend (port 23863, served at /)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — session signing secret

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Auth: express-session + bcryptjs
- File parsing: pdf-parse (PDF), xlsx (Excel/CSV)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- DB schema: `lib/db/src/schema/` (notebooks, sources, conversations, messages, users)
- API routes: `artifacts/api-server/src/routes/` (auth, admin, notebooks, sources, upload, openai, studio)
- Frontend pages: `artifacts/app/src/pages/` (login, home, admin, notebook-detail, new-notebook)
- Frontend components: `artifacts/app/src/components/` (sources-tab, chat-tab, studio-tab)
- Auth context: `artifacts/app/src/context/auth.tsx`

## Architecture decisions

- Session-based auth using express-session; SESSION_SECRET from env
- Admin identified by hardcoded email check (`sy5455977@gmail.com`) — no DB flag needed
- PDF/Excel files parsed server-side via multer (memory storage), content stored as text in sources table
- Mind map/quiz/flashcards generated via structured JSON prompt to gpt-4.1-mini
- Online status = lastSeen within 5 minutes; updated on every authenticated request

## Product

- **Login/Signup** — all users must authenticate before using the app
- **Notebooks** — create and manage research notebooks with emoji icons
- **Sources** — add text, URLs, notes, or upload PDF/Excel/CSV files as sources
- **AI Chat** — streaming SSE chat grounded in all notebook sources
- **Studio** — Summary, Mind Map, Quiz, and Flashcard generation from sources
- **Admin Panel** — visible only to admin user; shows all users, online status, ban/unban controls

## User preferences

- Mobile-first design, max 480px width
- Dark theme: deep charcoal + amber (#D4A017) palette
- Fonts: Plus Jakarta Sans (body), Fraunces (headings/serif)
- Admin email: sy5455977@gmail.com / password: Sachin6264341093

## Gotchas

- `pdf-parse` must be dynamically imported inside the route handler (ESM compat)
- Session cookies use `sameSite: lax` — works through Replit's reverse proxy
- `AuthGate` uses `useEffect` for redirects (not render-time) to avoid React setState-during-render warnings
- The `sourceCount` field on notebooks is computed on the backend (count join)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
