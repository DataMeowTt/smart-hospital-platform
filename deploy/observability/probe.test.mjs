// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

import { deepStrictEqual, equal } from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { checkEndpoint } from './probe.mjs';

test('keeps HTTP availability separate from database and Valkey readiness', async (t) => {
  const server = createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json');
    if (request.url === '/healthy') {
      response.end(JSON.stringify({ ok: true, postgres: true, redis: true }));
    } else if (request.url === '/dependency-failed') {
      response.end(
        JSON.stringify({
          ok: true,
          postgres: true,
          postgresReader: false,
          redis: true,
          redisInstances: { default: true, pubsub: false },
        })
      );
    } else if (request.url === '/malformed') {
      response.end('incorrect JSON');
    } else {
      response.writeHead(503).end();
    }
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const healthy = await checkEndpoint(`${baseUrl}/healthy`, true);
  equal(healthy.up, true);
  deepStrictEqual(healthy.readiness, { postgres: true, valkey: true });

  const failed = await checkEndpoint(`${baseUrl}/dependency-failed`, true);
  equal(failed.up, true);
  deepStrictEqual(failed.readiness, { postgres: false, valkey: false });

  const malformed = await checkEndpoint(`${baseUrl}/malformed`, true);
  equal(malformed.up, true);
  deepStrictEqual(malformed.readiness, { postgres: false, valkey: false });

  const unavailable = await checkEndpoint(`${baseUrl}/unavailable`, true);
  equal(unavailable.up, false);
  deepStrictEqual(unavailable.readiness, { postgres: false, valkey: false });
});
