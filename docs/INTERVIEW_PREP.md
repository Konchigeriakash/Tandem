# Interview preparation

## 25 likely questions

1. **What problem does Tandem solve?** It provides workspace-scoped Kanban collaboration with realtime board updates, task details, assignments and notifications.
2. **Why use a monorepo?** npm workspaces let the React web app and Express API share Zod schemas and TypeScript DTOs.
3. **Why MongoDB?** The task document contains small owned checklist and attachment arrays; separate collections hold members, comments and activities.
4. **Explain the request path.** Express middleware checks input/authentication, route-level RBAC resolves the workspace, the controller calls a service, and the service uses Mongoose models.
5. **How do you stop a cross-workspace IDOR?** Resolve the workspace from the stored project/task/column rather than trust a caller-provided workspace ID, then check membership and required role.
6. **What is the role hierarchy?** Owner, admin, member and viewer, with permissions checked using the shared role rank.
7. **How do passwords work?** BCrypt hashes passwords; shared validation caps input at 72 UTF-8 bytes to avoid truncation.
8. **Why use two token types?** The short JWT authorizes requests; a random, hashed refresh token in an HttpOnly cookie renews it.
9. **How does rotation work?** Atomically consume an active refresh token, mint its successor and keep a family revocation record.
10. **Why a family tombstone?** An overlapping replay can revoke the family even if another request inserts a successor after the initial token revoke.
11. **How does the browser handle token expiry?** Axios refreshes once for concurrent requests in a tab; a session generation guard prevents stale responses from overwriting a newer login.
12. **Why use Web Locks?** Supporting browsers can serialize refresh-cookie rotation between tabs to reduce accidental reuse races.
13. **Why not use WebSocket writes?** REST is the single validated mutation path; Socket.IO distributes committed state.
14. **How do sockets authorize access?** JWT handshake, origin restrictions and membership check before joining a project room.
15. **What happens when a member is removed?** The API deletes their membership, then disconnects active sockets so any reconnection must reauthorize.
16. **How do you prevent double-applying optimistic updates?** Each tab tracks its own client mutation IDs and ignores only matching echoed events.
17. **How do card moves avoid renumbering?** Fractional indexing computes a position between neighbors. Sorting by position and ObjectId stabilizes ties.
18. **What happens when two users edit the same task?** The update matches both task ID and expected version; only one stale competing edit can succeed.
19. **How do you handle 409 conflicts?** The API returns the newest task and editor information, allowing the drawer to reload instead of overwriting.
20. **How do attachments stay private?** The download endpoint checks viewer membership and streams an attachment response rather than exposing a public local directory.
21. **How does the attachment cap survive concurrent uploads?** The database update requires the last permitted array slot to be absent before pushing and incrementing version.
22. **How do reminders avoid duplicates?** A unique per-user task/due-date key lets overlapping scans share the same persisted notification.
23. **How is pagination performed?** Cursor includes position and ObjectId; the filter advances lexicographically using the matching compound index.
24. **What did performance measurement show?** See [PERFORMANCE.md](PERFORMANCE.md) for the measured blocking sort, index and examined-document improvement.
25. **How do you verify the project?** Vitest/Supertest exercise the real API on disposable MongoDB; React tests cover client behavior, Playwright checks two browsers, and Compose smoke tests the deployed topology.

## Five hardest questions about weaknesses

1. **Can every multi-document write be atomic?** No. Task persistence followed by activity/notification writes can fail partway through. A replica-set transaction or durable outbox with retry and idempotency would be appropriate if observed failures justify it.
2. **Does realtime guarantee delivery?** Socket.IO events are transient. Reconnect invalidates and refetches the board; a durable event log and replay cursor would be needed for guaranteed recovery.
3. **What happens on access token theft?** A valid JWT remains usable until expiry. Refresh family revocation prevents renewal; immediate per-token revocation would require checking server-side session state on every authenticated action.
4. **Can two users move the same card simultaneously?** Yes. Moves use last-write-wins and fractional positions can collide. The stable ObjectId tie-breaker prevents inconsistent order, but richer conflict semantics would require a versioned ordering protocol.
5. **What breaks with multiple API instances?** Room emission, presence, rate limiting and immediate socket member removal are process-local. Deploying multi-instance coordination requires a shared adapter, presence state and consistent revocation semantics. See [SCALING.md](SCALING.md).
