import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient } from 'socket.io-client';
import { SOCKET_EVENTS } from '@tandem/shared';
import { createApp } from '../app';
import { initSocketServer } from '../realtime/socket';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function runBenchmark() {
  process.env.NODE_ENV = 'test';
  const cachedDir = path.resolve(__dirname, '../../../../node_modules/.cache/mongodb-memory-server');
  const mongo = await MongoMemoryServer.create({
    binary: { downloadDir: cachedDir },
  });
  await mongoose.connect(mongo.getUri());

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const port = (httpServer.address() as AddressInfo).port;
  const baseUrl = `http://localhost:${port}`;

  try {
    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bench User', email: 'bench@acme.com', password: 'Password123!' }),
    }).then((r) => r.json() as Promise<{ accessToken: string }>);

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${reg.accessToken}`,
    };

    const ws = await fetch(`${baseUrl}/api/v1/workspaces`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Bench WS' }),
    }).then((r) => r.json() as Promise<{ workspace: { id: string } }>);

    const proj = await fetch(`${baseUrl}/api/v1/workspaces/${ws.workspace.id}/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Bench Proj', key: 'BNCH' }),
    }).then((r) => r.json() as Promise<{ project: { id: string } }>);

    const board = await fetch(`${baseUrl}/api/v1/projects/${proj.project.id}/board`, {
      headers,
    }).then((r) => r.json() as Promise<{ columns: Array<{ id: string }> }>);

    const colTodo = board.columns[0].id;
    const colDone = board.columns[2].id;

    const task = await fetch(`${baseUrl}/api/v1/projects/${proj.project.id}/tasks`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ columnId: colTodo, title: 'Benchmark card' }),
    }).then((r) => r.json() as Promise<{ task: { id: string } }>);

    const client = ioClient(baseUrl, {
      auth: { token: reg.accessToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve) => client.on('connect', () => resolve()));
    await new Promise<void>((resolve) =>
      client.emit(SOCKET_EVENTS.PROJECT_JOIN, { projectId: proj.project.id }, () => resolve()),
    );

    // Warmup
    for (let i = 0; i < 5; i++) {
      await fetch(`${baseUrl}/api/v1/projects/${proj.project.id}/board`, { headers });
    }

    const boardReadLatencies: number[] = [];
    for (let i = 0; i < 50; i++) {
      const t0 = performance.now();
      await fetch(`${baseUrl}/api/v1/projects/${proj.project.id}/board`, { headers });
      boardReadLatencies.push(performance.now() - t0);
    }

    const moveEndToEndLatencies: number[] = [];
    for (let i = 0; i < 30; i++) {
      const targetCol = i % 2 === 0 ? colDone : colTodo;
      const t0 = performance.now();
      const socketRecv = new Promise<number>((resolve) => {
        client.once(SOCKET_EVENTS.TASK_MOVED, () => resolve(performance.now()));
      });
      await fetch(`${baseUrl}/api/v1/tasks/${task.task.id}/move`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ toColumnId: targetCol }),
      });
      const tRecv = await socketRecv;
      moveEndToEndLatencies.push(tRecv - t0);
    }

    boardReadLatencies.sort((a, b) => a - b);
    moveEndToEndLatencies.sort((a, b) => a - b);

    console.log(
      JSON.stringify(
        {
          boardReadMs: {
            samples: boardReadLatencies.length,
            p50: percentile(boardReadLatencies, 50),
            p95: percentile(boardReadLatencies, 95),
          },
          moveWithSocketPropagationMs: {
            samples: moveEndToEndLatencies.length,
            p50: percentile(moveEndToEndLatencies, 50),
            p95: percentile(moveEndToEndLatencies, 95),
          },
        },
        null,
        2,
      ),
    );

    client.disconnect();
  } finally {
    io.close();
    httpServer.close();
    await mongoose.disconnect();
    await mongo.stop();
  }
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
