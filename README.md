# Tandem — Real-Time Collaborative Project Management

[![Tandem CI](https://github.com/Konchigeriakash/Tandem/actions/workflows/ci.yml/badge.svg)](https://github.com/Konchigeriakash/Tandem/actions/workflows/ci.yml)

A full-stack TypeScript application for teams to organize work, collaborate on Kanban boards and track project progress. Tandem focuses on keeping multiple active browser sessions synchronized while enforcing workspace permissions and protecting concurrent edits.

**[Architecture](docs/architecture.md) · [Design decisions](docs/DESIGN_DECISIONS.md) · [Performance](docs/PERFORMANCE.md) · [Scaling](docs/SCALING.md) · [Interview prep](docs/INTERVIEW_PREP.md)**

[Deployment guide](docs/DEPLOYMENT.md) · [API tests](apps/api/tests) · [Browser test](apps/web/e2e/live-sync.spec.ts)

## Experience preview

![Tandem animated workflow introduction](docs/images/cinematic.png)

The scroll-driven introduction uses layered workspace illustrations, accessible chapter navigation, and a still-scene mode.

## Live board preview

![Tandem board showing synchronized tasks and two active viewers](docs/images/board.jpg)

Captured from the [passing browser test](https://github.com/Konchigeriakash/Tandem/actions/runs/50439370667) using seeded fictional workspace data.

## Engineering highlights

- Optimistic concurrency with version checks, fractional ordering and authorized Socket.IO rooms.
- Rotating refresh tokens, multi-tenant role enforcement and concurrency-safe attachment capacity.
- **7.9× faster** median task pagination (31.425 → 3.966 ms) on 20,000 synthetic tasks, with 51 documents examined instead of 20,000. [Benchmark methodology](docs/PERFORMANCE.md).
- API and web tests, a two-browser collaboration test and Docker Compose smoke verification.

## Features

- Authorized attachment downloads and idempotent due-soon notifications.
- Drag-and-drop boards, task details, assignments, priorities, checklists and attachments.
- Live board updates, viewer presence, comments, @mentions and notifications over Socket.IO.
- Multi-tenant workspaces with owner, admin, member and viewer permissions.
- Short-lived JWT access tokens and rotating, hashed refresh tokens in HttpOnly cookies.
- Server-generated fractional ordering for card moves and version checks for conflicting content edits.
- Dashboard analytics using MongoDB aggregation pipelines.

## Stack

| Layer | Technology | Why |
| --- | --- | --- |
| Web | React, TypeScript, Vite, TanStack Query, dnd-kit, Zustand, Tailwind | Interactive board, optimistic server-state updates and lightweight local UI state |
| API | Node.js, Express, TypeScript, Zod, Mongoose | Shared validated contracts and a small, layered REST service |
| Database | MongoDB 7 | Bounded task arrays, indexed cursor reads and single-document conditional writes |
| Real-time | Socket.IO | Authorized rooms, presence and committed event delivery |
| Verification | Vitest, Supertest, Playwright, GitHub Actions | API integration, frontend behavior and real multi-browser collaboration |
| Development | npm workspaces, Docker Compose | Shared types and repeatable local environment |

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
docker compose up --build --wait
```

Open [http://localhost:3000](http://localhost:3000). The API readiness endpoint is [http://localhost:3000/health](http://localhost:3000/health). The seeded workspace and demo accounts are created automatically.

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

The [live collaboration scenario](apps/web/e2e/live-sync.spec.ts) verifies cookie session persistence, live presence, task creation and mention notifications with two browser contexts. The [onboarding scenario](apps/web/e2e/onboarding.spec.ts) verifies registration, workspace and project creation, task creation, analytics persistence after reload, and mobile board navigation.

## Verification

```bash
npm ci
npm run build --workspace=@tandem/shared
npm run lint
npm run typecheck
npm test
npm run build
```

GitHub Actions runs lint, type checks, API/web tests, production builds, the Chromium multi-browser test and a separate Docker Compose smoke test. The [recorded run](https://github.com/Konchigeriakash/Tandem/actions/runs/50439370667) passed 21 API tests, 5 web tests, the browser scenario and Compose smoke test. See the latest CI run linked by the badge above.

To run the independent browser test, stop any local dev servers on ports 4000 and 5173, then:

```bash
npx playwright install chromium
npm run test:e2e --workspace=@tandem/web
```

The [performance report](docs/PERFORMANCE.md) records the compound MongoDB index, actual query explain statistics and reproduction command. The [technical architecture](docs/architecture.md) includes historical development snapshots.

## API overview

All endpoints are under `/api/v1`.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /auth/register, /auth/login, /auth/refresh, /auth/logout | Account and browser session |
| GET, POST | /workspaces | List or create workspaces |
| GET, POST | /workspaces/:id/projects | List or create projects |
| GET | /projects/:id/board, /projects/:id/stats | Board and analytics |
| POST | /projects/:id/tasks | Create task |
| GET | /tasks | Cursor-paginated filtered tasks |
| GET, PATCH, DELETE | /tasks/:id | Task detail, versioned edits, deletion |
| PATCH | /tasks/:id/move | Fractional ordering |
| GET | /tasks/:id/attachments/:attachmentId/download | Authorized attachment download |
| GET, POST | /tasks/:id/comments | Comments and mentions |
| GET | /notifications | Inbox |

## Repository layout

```text
apps/api/         Express services, MongoDB models, realtime server, integration tests
apps/web/         React UI, feature modules, state, browser tests
packages/shared/  Shared TypeScript DTOs and Zod schemas
docs/             Architecture documentation and decision records
docker-compose.yml
```

The starter setup targets one API instance. [Deployment instructions](docs/DEPLOYMENT.md) describe an isolated free-tier portfolio environment. A hosted demo URL is pending provisioning.
