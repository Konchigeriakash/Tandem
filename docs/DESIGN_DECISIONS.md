# Design decisions

| Decision | Alternative considered | Reason and trade-off |
| --- | --- | --- |
| TypeScript npm workspaces and shared Zod schemas | Separate incompatible client/server DTO definitions | Shared contracts validate network input and reduce drift; shared package must build first. |
| REST for writes, Socket.IO for notifications | Writable WebSocket messages | One validated authorization and business-logic path; pushes do not replace durable writes. |
| MongoDB task documents with embedded checklist and attachment metadata | Separate collections for each checklist item | Small bounded arrays are returned together and updated atomically; comments and activities remain separate because they grow. |
| Workspace membership RBAC | Roles embedded globally in JWT | Roles depend on workspace and can change, so the middleware checks a current membership for every protected resource. |
| Fractional string positions | Renumber every sibling on drag | Usually one write per move; equal keys use ObjectId as a stable tie-breaker and moves are last-write-wins. |
| Version-based content edits | Blind overwrite or distributed locking | A conditional MongoDB update detects stale edits and returns the latest record; clients can reconcile a conflict. |
| Refresh-family tombstone | Revoke only the presented token | A durable revocation marker covers a successor created concurrently. Access JWTs remain short-lived. |
| Same-origin API proxy; authenticated attachment download | Expose an uploads directory | API authorization controls downloads, and attachment responses use a safe download content type. The storage provider remains a separate trust boundary. |
| Unique reminder key and conditional attachment cap | In-memory mutex | MongoDB enforces the relevant invariants across overlapping operations. Existing reminder retries can safely find the original notification. |
| Project-position-ObjectId index | Blocking sort across every task in a project | Supports ordered reads and cursor pages; adds index storage and write maintenance. See [measurement](PERFORMANCE.md). |
| Docker Compose and a single API process | Redis or separate services | Local collaboration works with three containers and no extra infrastructure. Multi-instance presence/realtime delivery requires additional coordination after measured need. |

Earlier implementation details remain in [decisions.md](decisions.md). The alternatives in this table describe trade-offs and design review, not experiments with unimplemented systems.
