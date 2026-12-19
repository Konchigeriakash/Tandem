import assert from 'node:assert/strict';
import process from 'node:process';

const origin = 'http://127.0.0.1:' + (process.env.TANDEM_WEB_PORT || '3000');

async function api(path, method = 'GET', body, token) {
  const response = await globalThis.fetch(origin + '/api/v1' + path, {
    method, headers: { Origin: origin, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.ok(response.ok, `${method} ${path}: ${response.status}`);
  return { data: await response.json(), response };
}
const homepage = await globalThis.fetch(origin);
assert.ok(homepage.ok);
assert.match(await homepage.text(), /<html/i);
assert.ok((await globalThis.fetch(origin + '/health')).ok);
const login = await api('/auth/login', 'POST', { email: 'alex@tandem.dev', password: 'DemoPass123!' });
assert.match(login.response.headers.get('set-cookie') || '', /HttpOnly/i);
const token = login.data.accessToken;
const workspaces = (await api('/workspaces', 'GET', undefined, token)).data.workspaces;
assert.ok(workspaces.length);
const projects = (await api(`/workspaces/${workspaces[0].id}/projects`, 'GET', undefined, token)).data.projects;
assert.ok(projects.length);
const board = (await api(`/projects/${projects[0].id}/board`, 'GET', undefined, token)).data;
assert.ok(board.columns.length);
const task = (await api(`/projects/${projects[0].id}/tasks`, 'POST', { columnId: board.columns[0].id, title: 'Compose smoke fixture' }, token)).data.task;
assert.ok(task.id);
await api(`/tasks/${task.id}`, 'DELETE', undefined, token);
globalThis.console.log('Compose smoke passed: seeded login, workspace, project, board and task mutation.');
