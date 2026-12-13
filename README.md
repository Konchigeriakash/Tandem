# Tandem

Real-time collaborative project management platform (Kanban boards, role-based workspaces, fractional card ordering, optimistic concurrency, and live multi-user sync).

## Architecture

```mermaid
flowchart LR
  Web["React + Vite + TanStack Query + dnd-kit"] -->|REST /api/v1| API["Express + Zod + Mongoose"]
  Web <-->|Socket.io JWT Rooms| API
  API --> Mongo["MongoDB (Tasks, Columns, Activity, Aggregations)"]
  API --> Cron["node-cron Due-Soon Notifier"]
```

## Key Features

- **Multi-Tenant Workspaces & RBAC:** Owner, Admin, Member, and Viewer roles enforced server-side (`requireRole`) with membership-scoped queries preventing cross-workspace IDOR.
- **Auth & Token Security:** In-memory JWT access tokens (`15m`) + rotating `httpOnly` refresh tokens with `familyId` reuse detection.
- **Kanban & Fractional Indexing:** Drag-and-drop via `dnd-kit` (pointer + keyboard accessible), optimistic UI updates with rollback, and single-document server-computed fractional positions.
- **Optimistic Concurrency:** Version-checked task edits returning `409 Conflict` with the latest document and editor name so concurrent edits are never silently overwritten.
- **Real-Time Collaboration:** Room-scoped Socket.io (`project:{id}`, `user:{id}`), origin deduplication (`clientMutationId`), live presence avatars, typing indicators, `@mention` notifications, Markdown comments, file attachments, and activity feed.
- **Analytics Dashboard:** Powered by MongoDB aggregation pipelines (status distribution, overdue count, 14-day completed throughput, active workload per assignee).
- **Polish:** Dark/light theme, `Cmd/Ctrl+K` command palette, loading skeletons, error boundaries, Docker Compose, and GitHub Actions CI.

## Run Locally in One Command

### Option A: Docker Compose

```bash
docker compose up --build
```

- Web app: `http://localhost:3000`
- API health: `http://localhost:4000/health`

To seed the demo workspace inside Docker:

```bash
docker compose exec api node apps/api/dist/scripts/seed.js
```

### Option B: Local Development (Node 22+ & local MongoDB)

```bash
cp .env.example .env
npm install
npm run build --workspace=@tandem/shared
npm run seed
npm run dev
```

- Web app: `http://localhost:5173`
- API server: `http://localhost:4000`

### Demo Account

- **Email:** `alex@tandem.dev`
- **Password:** `DemoPass123!`
- Or click **"Use demo account"** on the `/login` page.

## Scripts

- `npm run lint` — ESLint across monorepo
- `npm test` — API integration + realtime tests (`mongodb-memory-server`) and Web unit tests
- `npm run build` — Builds `@tandem/shared`, `@tandem/api`, and `@tandem/web`
- `npm run test:e2e --workspace=@tandem/web` — Playwright multi-context live-sync test
- `npx tsx apps/api/src/scripts/benchmark.ts` — Localhost API + Socket.io propagation benchmark

## Verified Metrics (Measured Locally)

- **API Test Coverage (`vitest run --coverage`):** 80.86% statements/lines, 69.77% branches, 84.09% functions across 5 integration/realtime suites (16 tests).
- **Web Test Coverage (`vitest run --coverage`):** 29.25% statements/lines, 59.36% branches, 22.15% functions across board/drawer unit tests, plus a 2-browser Playwright E2E test verifying cookie persistence, Socket.io presence, live task sync, and `@mention` notifications.
- **Localhost Latency (`apps/api/src/scripts/benchmark.ts` against `mongodb-memory-server`):**
  - `GET /projects/:id/board` (50 requests): p50 **8.08 ms**, p95 **12.56 ms**
  - `PATCH /tasks/:id/move` through Socket.io `task:moved` receipt (30 moves): p50 **9.79 ms**, p95 **13.83 ms**

## Architecture Decisions

See [docs/decisions.md](./docs/decisions.md) for ADRs on fractional indexing, REST + Socket.io split, refresh token reuse detection, and MongoDB modeling.
