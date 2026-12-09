// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// Rebuilds the demo project "My Smart Hospital" from scripts/demo/snapshot.json (see
// export-snapshot.mts): its doctors, patients, appointments, chats, questionnaires, prescriptions,
// access policies and accounts, with the same ids, so the apps' MEDPLUM_PROJECT_ID keeps working.
//
// Every time in the snapshot is moved forward by the time since it was taken, so upcoming
// appointments are still upcoming. Every account gets the password DEMO_PASSWORD.
// Does nothing if the project already exists.
//
// Usage, from packages/server, with the database running: npx tsx ../../scripts/demo/restore-snapshot.mts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The server's modules must be loaded through app.ts first, or their imports run in the wrong order
await import('../../packages/server/src/app');
const { loadConfig } = await import('../../packages/server/src/config/loader');
const { loadStructureDefinitions } = await import('../../packages/server/src/fhir/structure');
const { initRedis, closeRedis } = await import('../../packages/server/src/redis');
const { initDatabase, closeDatabase } = await import('../../packages/server/src/database');
const { getShardSystemRepo } = await import('../../packages/server/src/fhir/repo');
const { PLACEHOLDER_SHARD_ID } = await import('../../packages/server/src/fhir/sharding');
const { bcryptHashPassword } = await import('../../packages/server/src/auth/utils');

// Local demo only
const PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo-CS4-2026';
const DATE_TIME = /"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))"/g;

const snapshot = JSON.parse(readFileSync(resolve(import.meta.dirname, 'snapshot.json'), 'utf8'));
const config = await loadConfig(process.env.MEDPLUM_CONFIG ?? 'file:medplum.config.json');
config.database.runMigrations = false;
config.logAuditEvents = false;
loadStructureDefinitions();
initRedis(config);
await initDatabase(config);
const repo = getShardSystemRepo(PLACEHOLDER_SHARD_ID, undefined, { skipBackgroundJobs: true });

try {
  const existing = await repo.readResource('Project', snapshot.project.id).catch(() => undefined);
  if (existing) {
    console.log(`Project "${existing.name}" (${existing.id}) already exists: nothing to do`);
  } else {
    // Times (not plain dates such as birth dates) move by the time since the snapshot was taken
    const shift = Date.now() - new Date(snapshot.exportedAt).getTime();
    const moved = (resource: object): any =>
      JSON.parse(
        JSON.stringify(resource).replace(DATE_TIME, (_, time) => JSON.stringify(new Date(new Date(time).getTime() + shift).toISOString()))
      );
    const passwordHash = await bcryptHashPassword(PASSWORD);

    await repo.createResource(snapshot.project, { assignedId: true });
    let done = 0;
    for (const resource of snapshot.resources) {
      const r = moved(resource);
      if (r.resourceType === 'User') {
        r.passwordHash = passwordHash;
      }
      await repo.createResource(r, { assignedId: true });
      if (++done % 200 === 0) {
        console.log(`  ${done}/${snapshot.resources.length}`);
      }
    }
    console.log(`Project "${snapshot.project.name}" (${snapshot.project.id}): ${done} resources restored`);
    console.log(`Every account's password: ${PASSWORD}`);
  }
} finally {
  await closeRedis();
  await closeDatabase();
  process.exit(0);
}
