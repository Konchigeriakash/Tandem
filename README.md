# Tandem — Real-Time Collaborative Project Management

[![Tandem CI](https://github.com/Konchigeriakash/Tandem/actions/workflows/ci.yml/badge.svg)](https://github.com/Konchigeriakash/Tandem/actions/workflows/ci.yml)

A full-stack TypeScript application for teams to organize work, collaborate on Kanban boards and track project progress. Tandem focuses on keeping multiple active browser sessions synchronized while enforcing workspace permissions and protecting concurrent edits.

**[Architecture](docs/architecture.md) · [Architecture decisions](docs/decisions.md) · [API tests](apps/api/tests) · [Browser test](apps/web/e2e/live-sync.spec.ts)**

## Features

- Drag-and-drop boards, task details, assignments, priorities, checklists and attachments.
- Live board updates, viewer presence, comments, @mentions and notifications over Socket.IO.
- Multi-tenant workspaces with owner, admin, member and viewer permissions.
- Short-lived JWT access tokens and rotating, hashed refresh tokens in HttpOnly cookies.
- Server-generated fractional ordering for card moves and version checks for conflicting content edits.
- Dashboard analytics using MongoDB aggregation pipelines.

## Stack

| Layer | Technology |
| --- | --- |
| Web | React 19, TypeScript, Vite, TanStack Query, dnd-kit, Zustand, Tailwind CSS |
| API | Node.js 22, Express, TypeScript, Zod, Mongoose |
| Database | MongoDB 7 |
| Real-time | Socket.IO |
| Verification | Vitest, Supertest, React Testing Library, Playwright, GitHub Actions |
| Development | npm workspaces, Docker Compose |

## Architecture

```mermaid
flowchart LR
    A[React browser A] -->|REST mutations| API[Express API]
    B[React browser B] -->|REST mutations| API
    API -->|Validate and persist| DB[(MongoDB)]
    API -->|Committed events| WS[Socket.IO project rooms]
    WS -->|Live cache updates| A
    WS -->|Live cache updates| B
```

All writes use the REST service layer. Once a database operation succeeds, Socket.IO sends updates to authorized project or user rooms. The initiating tab applies changes optimistically and peers receive the committed state.

For simultaneous edits, card moves use fractional positions and last-write-wins. Content edits use a version field and return HTTP 409 when the submitted version is stale. The client can show the newer version for review.

Read more about [authentication, concurrency, real-time collaboration and authorization](docs/architecture.md).

## Run locally

Clone the repository:

```bash
git clone https://github.com/Konchigeriakash/Tandem.git
cd Tandem
```

### Option 1 — Docker Compose

```bash
docker compose up --build -d
docker compose exec api node apps/api/dist/scripts/seed.js
```

Open [http://localhost:3000](http://localhost:3000). The API health endpoint is [http://localhost:4000/health](http://localhost:4000/health).

### Option 2 — Node.js 22 and MongoDB

Start MongoDB locally, then from the repository root:

```bash
npm ci
npm run build --workspace=@tandem/shared
npm run seed
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). For custom configuration, use [.env.example](.env.example) as a reference and supply the values to the API and web processes.

Click **Use demo account** on the login screen to open the seeded Acme Engineering workspace. These demo accounts and Docker defaults are for local development.

### Try real-time sync

1. Sign in to the seeded workspace as the demo owner.
2. Open a second private browser session and sign in as `priya@tandem.dev` using the local-only demo password `DemoPass123!`.
3. Keep the same project open in both sessions. Add or move a task in one session and observe the other update without refreshing.
4. Try editing the same task in both sessions to see the stale-version conflict handling.

The [Playwright scenario](apps/web/e2e/live-sync.spec.ts) demonstrates cookie session persistence, live presence, task creation and mention notifications with two browser contexts.

## Verification

```bash
npm run lint
npm test
npm run build
```

GitHub Actions runs these checks on Node.js 22. The [recorded CI run](https://github.com/Konchigeriakash/Tandem/actions/runs/50382819592) passed all 19 tests (16 API and 3 web), lint, and the production build. The repository includes integration tests for authentication, cross-workspace authorization, concurrent task edits, realtime events, uploads and scheduled notifications, plus frontend tests for optimistic board updates.

To run the independent browser test, stop any local dev servers on ports 4000 and 5173, then:

```bash
npx playwright install chromium
npm run test:e2e --workspace=@tandem/web
```

The [technical architecture](docs/architecture.md) includes the earlier recorded local coverage and latency measurements, along with the benchmark command. These are development measurements, not production service guarantees.

## Repository layout

```text
apps/api/         Express services, MongoDB models, realtime server, integration tests
apps/web/         React UI, feature modules, state, browser tests
packages/shared/  Shared TypeScript DTOs and Zod schemas
docs/             Architecture documentation and decision records
docker-compose.yml
```

The local starter setup is designed for a single API instance. A public deployment would require unique secrets, HTTPS, appropriate cookie configuration, a protected database and a scaling strategy for presence.
