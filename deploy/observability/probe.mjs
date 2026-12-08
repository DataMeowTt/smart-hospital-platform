// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

import { createServer } from 'node:http';
import process from 'node:process';

const probeTimeoutMs = 3500;
const maxHealthBodyBytes = 64 * 1024;

function readProbeUrl(value, name) {
  const url = new URL(value);
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) {
    throw new Error(`Set ${name} to an HTTP(S) URL without credentials`);
  }
  return url;
}

export function getReadiness(health) {
  if (!health || typeof health !== 'object' || Array.isArray(health)) {
    return { postgres: false, valkey: false };
  }

  const instances = health.redisInstances;
  const allRedisInstancesReady =
    instances === undefined ||
    (instances !== null &&
      typeof instances === 'object' &&
      !Array.isArray(instances) &&
      Object.values(instances).every((ready) => ready === true));

  return {
    postgres: health.postgres === true && (health.postgresReader === undefined || health.postgresReader === true),
    valkey: health.redis === true && allRedisInstancesReady,
  };
}

async function readHealth(response) {
  const reader = response.body?.getReader();
  if (!reader) {
    return undefined;
  }

  const decoder = new TextDecoder();
  let body = '';
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return JSON.parse(body + decoder.decode());
      }
      bytes += value.byteLength;
      if (bytes > maxHealthBodyBytes) {
        await reader.cancel();
        return undefined;
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    // Missing, oversized, or invalid JSON must never be interpreted as ready.
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

export async function checkEndpoint(url, includeReadiness) {
  const start = performance.now();
  let up = false;
  let health;
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(probeTimeoutMs) });
    up = response.ok;
    if (up && includeReadiness) {
      health = await readHealth(response);
    } else {
      await response.body?.cancel();
    }
  } catch {
    // Connection errors become a failed probe without copying request data into telemetry.
  }
  return { up, durationSeconds: (performance.now() - start) / 1000, readiness: getReadiness(health) };
}

async function collectMetrics(targets) {
  const results = await Promise.all(targets.map(({ name, url }) => checkEndpoint(url, name === 'api')));
  const { readiness } = results[targets.findIndex(({ name }) => name === 'api')];
  const lines = [
    '# HELP smart_hospital_probe_up Whether the endpoint returned a successful HTTP status.',
    '# TYPE smart_hospital_probe_up gauge',
    ...results.map(({ up }, i) => `smart_hospital_probe_up{service="${targets[i].name}"} ${Number(up)}`),
    '# HELP smart_hospital_probe_duration_seconds Time spent checking the endpoint.',
    '# TYPE smart_hospital_probe_duration_seconds gauge',
    ...results.map(
      ({ durationSeconds }, i) =>
        `smart_hospital_probe_duration_seconds{service="${targets[i].name}"} ${durationSeconds}`
    ),
    '# HELP smart_hospital_dependency_ready Whether the dependency is ready according to the Medplum health response.',
    '# TYPE smart_hospital_dependency_ready gauge',
    `smart_hospital_dependency_ready{dependency="postgres"} ${Number(readiness.postgres)}`,
    `smart_hospital_dependency_ready{dependency="valkey"} ${Number(readiness.valkey)}`,
  ];
  return lines.join('\n') + '\n';
}

if (import.meta.main) {
  const targets = [
    { name: 'admin', url: readProbeUrl(process.env.OBS_ADMIN_URL ?? 'http://admin/signin', 'OBS_ADMIN_URL') },
    { name: 'patient', url: readProbeUrl(process.env.OBS_PATIENT_URL ?? 'http://patient/signin', 'OBS_PATIENT_URL') },
    { name: 'doctor', url: readProbeUrl(process.env.OBS_DOCTOR_URL ?? 'http://doctor/signin', 'OBS_DOCTOR_URL') },
    { name: 'api', url: readProbeUrl(process.env.OBS_API_URL ?? 'http://api:8103/healthcheck', 'OBS_API_URL') },
  ];
  createServer(async (request, response) => {
    if (request.method !== 'GET' || request.url !== '/metrics') {
      response.writeHead(404).end();
      return;
    }

    try {
      const metrics = await collectMetrics(targets);
      response.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' }).end(metrics);
    } catch {
      response.writeHead(500).end();
    }
  }).listen(9115, '0.0.0.0');
}
