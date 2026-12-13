# Architecture Decisions (Tandem)

## 1. Fractional Indexing for Card & Column Ordering
- **Decision:** Store a lexicographic string `position` generated server-side via `fractional-indexing` (`generateKeyBetween(prev, next)`), sorted by `(position, _id)`.
- **Why:** Moving a card writes a single MongoDB document with zero sibling renumbering. Concurrent moves of different cards never conflict. Computing `position` on the server from `{ beforeTaskId, afterTaskId }` prevents buggy clients from corrupting board order.
- **Move Concurrency:** Card moves use last-write-wins, whereas content edits (`title`, `description`, `checklist`, `priority`, etc.) use version-based optimistic locking (`findOneAndUpdate({ _id, version }, { $inc: { version: 1 } })`) and return `409 Conflict` with the latest document so the UI can warn the editor.

## 2. REST for Writes, Socket.io for Pushes
- **Decision:** All mutations go through validated Express REST endpoints (`route -> controller -> service -> model`). Services emit Socket.io events to `project:{id}` and `user:{id}` rooms only after the database write succeeds.
- **Why:** One validated, rate-limited, RBAC-checked write path eliminates duplicated validation logic and keeps integration tests straightforward.
- **Origin Deduplication & Reconnect Safety:** Every mutation carries an optional `clientMutationId` echoed in the `RealtimeEnvelope` alongside `actorId` so the originating tab skips double-applying its own update. On socket reconnect, the client re-joins `project:{id}` (where the server re-checks workspace membership) and invalidates the TanStack Query board cache.
- **Scaling:** Presence is stored in-memory for single-instance deployment; horizontal scaling uses `@socket.io/redis-adapter`, sticky sessions, and Redis-backed presence.

## 3. Rotating Refresh Tokens with Reuse Detection
- **Decision:** Short-lived JWT access tokens (`15m`) are kept in memory only; refresh tokens (`7d`) are stored in an `httpOnly`, `SameSite` cookie and persisted hashed (SHA-256) in MongoDB with a `familyId`.
- **Why:** Rotating on every refresh limits the blast radius of a stolen token. If a previously rotated token is replayed, the server assumes compromise and atomically revokes the entire `familyId`.

## 4. MongoDB Document & Reference Modeling
- **Decision:** Embed small, bounded owned subdocuments (`checklist[]`, `attachments[]` metadata) directly on `Task`, while referencing unbounded collections (`comments`, `activities`, `memberships`) in separate indexed collections.
- **Tradeoff:** Core workspace/project/task relationships are relational, so queries avoid heavy `$lookup`s in hot paths and enforce strict membership-scoped authorization (`requireRole`) to prevent IDOR access across workspaces. Dashboard metrics use indexed MongoDB aggregation pipelines (`$match` -> `$lookup`/`$unwind`/`$group`).

## 5. IDOR Authorization Response (`403` vs `404`)
- **Decision:** `requireRole` returns `404` when a resource ID does not exist, and `403` when the resource exists in a workspace the authenticated user is not a member of.
- **Tradeoff:** Returning `403` gives clearer diagnostics for invited teammates or expired memberships, at the cost of confirming that an opaque 24-hex ObjectId exists; returning `404` instead avoids ID enumeration if strict resource-existence hiding is required.

