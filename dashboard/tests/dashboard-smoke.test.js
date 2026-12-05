import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { normalizeGuildPrefix, selectEmojiBatch, startDashboard } from '../server.js';

async function unusedPort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return port;
}

test('dashboard starts with protected admin and guild API routes', async () => {
  const port = await unusedPort();
  const databasePath = path.join(os.tmpdir(), `herox-dashboard-smoke-${randomUUID()}.sqlite`);
  const env = {
    DASHBOARD_URL: process.env.DASHBOARD_URL,
    DISCORD_CLIENT_SECRET: process.env.DISCORD_CLIENT_SECRET,
    SESSION_SECRET: process.env.SESSION_SECRET,
    DASHBOARD_DB_PATH: process.env.DASHBOARD_DB_PATH,
    DASHBOARD_PORT: process.env.DASHBOARD_PORT,
    DASHBOARD_HOST: process.env.DASHBOARD_HOST,
  };
  Object.assign(process.env, {
    DASHBOARD_URL: `http://localhost:${port}`,
    DISCORD_CLIENT_SECRET: 'test-client-secret',
    SESSION_SECRET: randomUUID() + randomUUID(),
    DASHBOARD_DB_PATH: databasePath,
    DASHBOARD_PORT: String(port),
    DASHBOARD_HOST: '127.0.0.1',
  });

  test('guild prefixes and 30-emoji batches are normalized and bounded', () => {
    assert.equal(normalizeGuildPrefix('  &  '), '&');
    assert.equal(normalizeGuildPrefix('abcde'), 'abcde');
    assert.equal(normalizeGuildPrefix('abcdef'), null);
    assert.equal(normalizeGuildPrefix('a b'), null);
    assert.equal(normalizeGuildPrefix('a`'), null);
    assert.equal(normalizeGuildPrefix('   '), null);

    const emojis = Array.from({ length: 65 }, (_, index) => `emoji-${index + 1}`);
    const middle = selectEmojiBatch(emojis, 2);
    assert.equal(middle.batchCount, 3);
    assert.equal(middle.firstIndex, 31);
    assert.equal(middle.lastIndex, 60);
    assert.equal(middle.items.length, 30);

    const final = selectEmojiBatch(emojis, 3);
    assert.equal(final.firstIndex, 61);
    assert.equal(final.lastIndex, 65);
    assert.equal(final.items.length, 5);
    assert.equal(selectEmojiBatch(emojis, 0), null);
    assert.equal(selectEmojiBatch(emojis, 4), null);
  });

  const client = Object.assign(new EventEmitter(), {
    user: { id: '123456789012345678' },
    guilds: { cache: new Map() },
    commands: new Map(),
    slashCommands: new Map(),
    ws: { ping: 10 },
    isReady: () => true,
  });
  let server;
  try {
    server = await startDashboard(client);
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).status, 'operational');

    for (const [method, route] of [
      ['GET', '/api/admin/users'],
      ['GET', '/api/admin/diagnostics'],
      ['GET', '/api/admin/emojis'],
      ['POST', '/api/admin/emojis/clone'],
      ['GET', '/api/guilds/123456789012345678/commands'],
      ['PATCH', '/api/guilds/123456789012345678/prefix'],
    ]) {
      const response = await fetch(`http://127.0.0.1:${port}${route}`, { method });
      assert.equal(response.status, 401, `${method} ${route} should be registered and require authentication`);
      await response.arrayBuffer();
    }
  } finally {
    if (server) {
      const closed = once(server, 'close');
      server.close();
      await closed;
    }
    for (const suffix of ['', '-shm', '-wal']) fs.rmSync(`${databasePath}${suffix}`, { force: true });
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
