import { performance } from 'node:perf_hooks';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { generateNKeysBetween } from 'fractional-indexing';
import { TaskModel } from '../modules/tasks/task.model';
import { listFilteredTasks } from '../modules/tasks/task.service';

const TASK_COUNT = 20_000;
const SAMPLES = 30;
const LIMIT = 50;

async function main() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  try {
    await TaskModel.init();
    const projectId = new mongoose.Types.ObjectId();
    const workspaceId = new mongoose.Types.ObjectId();
    const columnId = new mongoose.Types.ObjectId();
    const reporterId = new mongoose.Types.ObjectId();
    const now = new Date();
    const positions = generateNKeysBetween(null, null, TASK_COUNT);
    await TaskModel.collection.insertMany(positions.map((position, index) => ({
      projectId, workspaceId, columnId, reporterId, position,
      number: index + 1, key: `BENCH-${index + 1}`, title: `Fixture ${index + 1}`,
      description: 'Synthetic pagination benchmark', assigneeIds: [], priority: 'medium',
      labels: [], checklist: [], attachments: [], dueDate: null, completedAt: null,
      version: 1, createdAt: now, updatedAt: now,
    })));

    const readPage = async () => {
      const page = await listFilteredTasks({ projectId: projectId.toString(), limit: LIMIT });
      if (page.items.length !== LIMIT || !page.nextCursor || page.items[0].number !== 1) {
        throw new Error('Unexpected benchmark page');
      }
    };

    for (let i = 0; i < 5; i++) await readPage();
    const durations: number[] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const start = performance.now();
      await readPage();
      durations.push(performance.now() - start);
    }
    durations.sort((a, b) => a - b);

    const explanation = await TaskModel.collection.find({ projectId })
      .sort({ position: 1, _id: 1 }).limit(LIMIT + 1).explain('executionStats');
    const stats = explanation.executionStats;
    const percentile = (p: number) => durations[Math.ceil(durations.length * p) - 1].toFixed(3);
    console.log('TANDEM_BENCHMARK ' + JSON.stringify({
      tasks: TASK_COUNT, samples: SAMPLES, pageSize: LIMIT,
      p50Ms: Number(percentile(0.5)), p95Ms: Number(percentile(0.95)),
      docsExamined: stats.totalDocsExamined, keysExamined: stats.totalKeysExamined,
      returned: stats.nReturned, blockingSort: JSON.stringify(explanation.queryPlanner.winningPlan).includes('"stage":"SORT"'),
    }));
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
