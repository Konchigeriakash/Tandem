# Task pagination performance

## Bottleneck and measurement

Project-wide task reads sort by position and ObjectId. The existing project/column/position index could not satisfy that ordering when the column was unspecified. A first run on 20,000 synthetic tasks found a blocking sort and 20,000 examined documents for a 51-record cursor query. [Initial baseline](https://github.com/Konchigeriakash/Tandem/actions/runs/50438915145).

The optimization adds the compound MongoDB index `{ projectId: 1, position: 1, _id: 1 }` to the Task schema. Filtering, cursor semantics and returned data stay the same. The extra index costs storage and maintenance on writes.

## Real before/after

The [comparison workflow](https://github.com/Konchigeriakash/Tandem/actions/runs/50439032640) ran the pinned baseline and indexed code on the same Ubuntu runner, each with its own temporary MongoDB server. Each run created 20,000 tasks with fractional positions, warmed the actual `listFilteredTasks` service five times and timed 30 sequential first-page reads with 50 requested cards. MongoDB `explain('executionStats')` examined the equivalent find/sort/limit (51 records to detect a next page).

| Metric | Before | After |
| --- | ---: | ---: |
| Median service time | 31.425 ms | 3.966 ms |
| p95 service time | 32.675 ms | 6.901 ms |
| Documents examined | 20,000 | 51 |
| Index keys examined | 20,000 | 51 |
| Blocking sort | Yes | No |

The median was approximately 7.9 times faster and examined documents fell by 99.7%. The measured baseline is [`5dbb68a`](https://github.com/Konchigeriakash/Tandem/commit/5dbb68a46e50a0c1f5ec92a8d465f33014938539); the indexed candidate is [`cf79c73`](https://github.com/Konchigeriakash/Tandem/commit/cf79c73236586f12b0d4dfa7e1f91c183a557204).

This is a single-client in-process service benchmark with a real temporary MongoDB instance and synthetic data. It excludes browser, authentication and network overhead. Results may vary with hardware, cache and search filters; it is not a production throughput estimate.

## Reproduce

From the repository root:

```bash
npm ci
npm run build --workspace=@tandem/shared
NODE_ENV=test npx tsx apps/api/src/scripts/benchmarkTaskPagination.ts
```

The script creates and stops its own MongoDB memory server. It reports latency percentiles and explain statistics. The [workflow](../.github/workflows/performance.yml) repeats both versions.
