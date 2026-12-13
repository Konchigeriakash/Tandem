# Tandem

Real-time collaborative project management platform with multi-tenant workspaces, role-based access control, fractional Kanban ordering, optimistic concurrency, and live multi-user sync.

| Area | Verified Snapshot |
|---|---|
| **Stack** | TypeScript Monorepo · React 19 + Vite + TanStack Query + dnd-kit + Zustand · Express + Mongoose + Zod + Socket.io |
| **API Coverage** | **80.86%** statements / lines · **69.77%** branches · **84.09%** functions (`16` integration & realtime tests) |
| **Web & E2E** | **29.25%** web unit coverage (`3` RTL tests) + **2-browser Playwright E2E** (cookies, rooms, presence, live sync) |
| **Localhost Latency** | Board read p95: **12.56 ms** (`50` reqs) · Move + Socket.io sync p95: **13.83 ms** (`30` moves) |

---

## 1. System & Real-Time Architecture

Writes go through one validated REST pipeline; after MongoDB commits, services emit room-scoped Socket.io events while keeping TanStack Query as the single frontend source of truth.

```mermaid
flowchart LR
  subgraph Client["Browser Client (React 19 + Vite)"]
    UI["Kanban Board & Drawer (dnd-kit)"]
    TQ["TanStack Query Cache"]
    ZS["Zustand UI & Memory Auth"]
    AX["Axios Client (Refresh Interceptor)"]
    SC["Socket.io Client (Origin Dedup)"]
    UI --> TQ
    UI --> ZS
    TQ --> AX
    SC -->|Patch Cache| TQ
  end

  subgraph Server["API Server (Express + TypeScript)"]
    MW["Helmet + Rate Limit + Zod + requireRole"]
    SVC["Domain Services (Task, Column, Comment, Stats)"]
    IO["Socket.io Server (JWT Handshake & Rooms)"]
    CRON["node-cron (Due-Soon Notifier)"]
    STOR["Uploads (Local /uploads or Cloudinary)"]
    MW --> SVC
    SVC --> IO
    SVC --> STOR
    CRON --> IO
  end

  DB["MongoDB (Tasks, Columns, Memberships, Activity, Tokens)"]

  AX -->|REST /api/v1| MW
  SC <-->|WebSocket project and user rooms| IO
  SVC --> DB
  CRON --> DB
```

---

## 2. Authentication & Refresh Token Reuse Detection

Access tokens (`15m`) stay in memory only. Refresh tokens (`7d`) live in `httpOnly`, `SameSite` cookies, stored SHA-256 hashed with a `familyId`, and rotated on every refresh. Replaying an already-rotated token revokes the entire token family.

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser (Memory + Cookie)
  participant A as Auth API
  participant DB as MongoDB (refreshTokens)

  C->>A: POST /api/v1/auth/login
  A->>DB: Store hashed token (familyId F1, revokedAt null)
  A-->>C: 200 accessToken + Set-Cookie tandem_refresh_token (T1, HttpOnly)

  Note over C,A: Access token expires -> Axios intercepts 401 (single-flight)
  C->>A: POST /api/v1/auth/refresh (Cookie T1)
  A->>DB: Find T1 (revokedAt == null) -> mark T1 revoked, issue T2 (F1)
  A-->>C: 200 new accessToken + Set-Cookie (T2)

  Note over C,DB: Stolen token T1 replayed later
  C->>A: POST /api/v1/auth/refresh (Cookie T1)
  A->>DB: T1 already revoked -> revoke ALL tokens in familyId F1
  A-->>C: 401 TOKEN_REUSE_DETECTED (session family terminated)
```

---

## 3. Kanban Ordering, Optimistic Drag & 409 Concurrency

Card moves are single-document writes computed server-side with `fractional-indexing` (last-write-wins). Content edits carry a monotonic `version` so concurrent edits never silently overwrite each other.

```mermaid
flowchart TD
  subgraph MoveFlow["Card Drag & Drop (Last-Write-Wins)"]
    D1["User drags card via dnd-kit"] --> D2["onMutate: snapshot cache and apply optimistic move"]
    D2 --> D3["PATCH /tasks/:id/move (toColumnId, beforeTaskId, afterTaskId, clientMutationId)"]
    D3 --> D4["Server reads neighbor positions and runs generateKeyBetween"]
    D4 --> D5{"DB write succeeds?"}
    D5 -->|Yes| D6["Emit task:moved to project room"]
    D6 --> D7["Origin tab skips via clientMutationId; peer tabs patch cache"]
    D5 -->|No| D8["onError: rollback cache snapshot and show toast"]
  end

  subgraph EditFlow["Task Content Edit (Optimistic Locking)"]
    E1["PATCH /tasks/:id with current version"] --> E2["findOneAndUpdate (_id and version) + $inc version"]
    E2 --> E3{"Matched document?"}
    E3 -->|Yes| E4["200 OK + emit task:updated + record activity"]
    E3 -->|No| E5["409 VERSION_CONFLICT with latest doc and lastEditedBy"]
    E5 --> E6["Drawer shows banner: Updated by Teammate -> Load latest"]
  end
```

---

## 4. Real-Time Collaboration & Presence Flow

Every socket handshake verifies the JWT, and `project:join` re-checks workspace membership on the server before joining `project:{id}` or broadcasting presence.

```mermaid
sequenceDiagram
  autonumber
  participant A as Client A (Browser 1)
  participant API as REST + Socket.io Server
  participant B as Client B (Browser 2)

  A->>API: Connect Socket.io (auth callback JWT) -> join user:A
  B->>API: Connect Socket.io (auth callback JWT) -> join user:B
  A->>API: emit project:join (projectId)
  API->>API: Verify Project -> Workspace -> Membership
  API-->>A: ack ok + broadcast presence:update to project room
  B->>API: emit project:join (projectId)
  API-->>A: presence:update (2 viewing)
  API-->>B: presence:update (2 viewing)

  A->>API: POST /tasks/:id/comments (@mention B, clientMutationId)
  API->>API: Validate mentioned user is workspace member + save DB
  API-->>B: emit comment:added (project room)
  API-->>B: emit notification:new (user:B room -> bell badge)
```

---

## 5. Multi-Tenant RBAC & IDOR Guard

Every project, column, task, comment, and activity route resolves back to its `workspaceId` inside `requireRole(minRole, source)` and verifies the caller's `MembershipModel` record.

```mermaid
flowchart LR
  REQ["Authenticated Request"] --> RES["Resolve workspaceId from :id or query.projectId"]
  RES --> EXIST{"Resource exists?"}
  EXIST -->|No| R404["404 Not Found"]
  EXIST -->|Yes| MEM["Lookup Membership (workspaceId, userId)"]
  MEM --> ISMEM{"Is workspace member?"}
  ISMEM -->|No| R403A["403 Forbidden (Cross-Workspace IDOR Blocked)"]
  ISMEM -->|Yes| RANK{"ROLE_RANK >= minRole?"}
  RANK -->|No| R403B["403 Forbidden"]
  RANK -->|Yes| NEXT["Proceed to Controller -> Service"]
```

### Permission Matrix

| Action | Owner | Admin | Member | Viewer |
|---|:---:|:---:|:---:|:---:|
| Delete workspace | ✓ | | | |
| Invite / remove members, change roles | ✓ | ✓ | | |
| Create / delete projects & columns | ✓ | ✓ | | |
| Create / edit / move / delete tasks, upload, comment | ✓ | ✓ | ✓ | |
| View boards, tasks, activity, analytics | ✓ | ✓ | ✓ | ✓ |

---

## Monorepo Layout

```text
tandem/
├─ apps/
│  ├─ api/src/
│  │  ├─ config/         # Zod env validation, Mongo connection, Pino logger
│  │  ├─ middleware/     # authenticate, requireRole, validate, rateLimit, errorHandler
│  │  ├─ modules/        # auth, workspaces, projects, tasks, comments, activity, notifications
│  │  ├─ realtime/       # Socket.io JWT handshake, room checks, emitters, presence
│  │  ├─ scripts/        # seed.ts, startE2EApi.ts, benchmark.ts
│  │  └─ utils/          # AppError, asyncHandler, fractional ordering, crypto, cursor pagination
│  └─ web/src/
│     ├─ app/            # AppShell, router, providers, queryClient, uiStore
│     ├─ features/       # auth, board, task-drawer, workspace, notifications, dashboard, command-palette
│     ├─ lib/            # Axios refresh interceptor, Socket.io cache patcher
│     └─ components/ui/  # Button, Input, Avatar, Dialog, ToastViewport, ErrorBoundary, Skeleton
├─ packages/shared/      # Shared Zod schemas, DTO types, role & socket constants
├─ docs/decisions.md     # Architecture Decision Records
└─ docker-compose.yml    # MongoDB 7 + API + Nginx Web proxy
```

---

## Run Locally

### Option A: Docker Compose

```bash
docker compose up --build
```

- **Web App (Nginx proxy):** `http://localhost:3000`
- **API Health:** `http://localhost:4000/health`

Seed the demo workspace inside Docker:

```bash
docker compose exec api node apps/api/dist/scripts/seed.js
```

### Option B: Local Development (Node 22+ & MongoDB)

```bash
cp .env.example .env
npm install
npm run build --workspace=@tandem/shared
npm run seed
npm run dev
```

- **Web App:** `http://localhost:5173`
- **API Server:** `http://localhost:4000`

### Demo Account

- **Email:** `alex@tandem.dev`
- **Password:** `DemoPass123!`
- Or click **"Use demo account"** on `/login`.

---

## Scripts & Verification

```bash
npm run lint                                    # ESLint across monorepo
npm test                                        # API (16 tests) + Web (3 tests)
npm run build                                   # Build shared, api, and web
npm run test:e2e --workspace=@tandem/web        # Two-browser Playwright live sync test
npx tsx apps/api/src/scripts/benchmark.ts       # Localhost p50/p95 & Socket.io latency
```

See [docs/decisions.md](./docs/decisions.md) for Architecture Decision Records (fractional indexing, REST + Socket.io split, refresh token rotation, MongoDB modeling, and `403` vs `404` IDOR handling).
