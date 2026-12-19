# Scaling Tandem

The current topology is a single Express/Socket.IO API, MongoDB and a static React client. Actual capacity depends on workload, active sockets, database size and hardware. The synthetic [pagination benchmark](PERFORMANCE.md) measures one read path, not a whole-system throughput limit.

| Area | At 10× active usage | At 100× active usage |
| --- | --- | --- |
| Board reads | Full board still grows with card count. Measure response size and browser rendering; use existing cursor pagination or column paging when needed. | Virtualize long columns and load task detail separately. Bound board bootstrap payloads. |
| Writes | Concurrent edits conflict deterministically; monitor 409 rates, equal positions and write latency. | Add durable event delivery if missed pushes become a problem; consider transactions or an outbox for multi-document workflows. |
| Realtime | One process holds rooms and presence; monitor reconnects, memory and event delivery delay. | Use multiple API replicas with an adapter and shared presence only when one instance saturates. Enforce membership revocation across replicas. |
| MongoDB | The ordered project index reduces scanned documents on cursor reads. Inspect execution plans for filtered searches and analytics. | Profile hot indexes, use replicas/sharding only when data or throughput requires it, and split oversized workspace workloads. |
| Background reminders | Unique per-assignee due-date keys make overlapping workers safe; retry missed work. | Batch eligible tasks and introduce a durable job scheduler if the periodic scan becomes expensive. |
| Attachments | Local storage fits small demos; monitor retained bytes and missing files. | Use private object storage, signed authorized delivery and a cleanup/reconciliation workflow. |

Prioritize measurements: p50/p95/p99 API latency, MongoDB examined/returned ratio, active Socket.IO connections, conflict rates, event lag, reminder retries, memory and storage. The current process-local rate limiter and presence state are deliberate single-instance limits.
