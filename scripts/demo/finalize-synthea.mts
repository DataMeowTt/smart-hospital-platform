// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// Fits the Synthea patients imported by scripts/synthea/import-synthea.mjs into the demo project:
//   - each patient gets the primary doctor the snapshot records for them (or, for a patient the
//     snapshot does not know, the next of the project's doctors in turn);
//   - Synthea's own doctors stay in the records they appear in, but are made inactive, so patients
//     are not offered hundreds of made-up doctors to choose from.
//
// Usage, from packages/server: npx tsx ../../scripts/demo/finalize-synthea.mts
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

const SYNTHEA_TAG = 'https://foomedical.example.com/data-source|synthea';
const SYNTHEA_SYSTEM = 'https://github.com/synthetichealth/synthea';

const snapshot = JSON.parse(readFileSync(resolve(import.meta.dirname, 'snapshot.json'), 'utf8'));
const projectId: string = snapshot.project.id;
const config = await loadConfig(process.env.MEDPLUM_CONFIG ?? 'file:medplum.config.json');
config.database.runMigrations = false;
config.logAuditEvents = false;
loadStructureDefinitions();
initRedis(config);
await initDatabase(config);
const repo = getShardSystemRepo(PLACEHOLDER_SHARD_ID, undefined, { skipBackgroundJobs: true });

const inProject = (type: string, filters: object[] = []): Promise<any[]> =>
  repo.searchResources({
    resourceType: type,
    count: 1000,
    filters: [{ code: '_project', operator: 'eq', value: projectId }, ...filters],
  } as any);

try {
  const synthetic = { code: '_tag', operator: 'eq', value: SYNTHEA_TAG };
  let hidden = 0;
  for (const doctor of await inProject('Practitioner', [synthetic])) {
    if (doctor.active !== false) {
      await repo.updateResource({ ...doctor, active: false });
      hidden++;
    }
  }

  // The project's own doctors, for patients the snapshot does not know
  const doctors = (await inProject('Practitioner')).filter((d) => d.active !== false && !d.meta?.tag?.some((t: any) => t.code === 'synthea'));
  const name = (ref: string): string | undefined => {
    const d = doctors.find((x) => `Practitioner/${x.id}` === ref);
    return d?.name?.[0]?.text ?? (d?.name?.[0] ? [d.name[0].family, ...(d.name[0].given ?? [])].join(' ') : undefined);
  };
  let next = 0;
  let assigned = 0;
  for (const patient of await inProject('Patient', [synthetic])) {
    const id = patient.identifier?.find((i: any) => i.system === SYNTHEA_SYSTEM)?.value;
    const reference: string = snapshot.syntheaPrimaryDoctors[id] ?? `Practitioner/${doctors[next++ % doctors.length].id}`;
    if (patient.generalPractitioner?.[0]?.reference !== reference) {
      await repo.updateResource({ ...patient, generalPractitioner: [{ reference, display: name(reference) }] });
      assigned++;
    }
  }
  console.log(`Synthea doctors made inactive: ${hidden}; Synthea patients given a primary doctor: ${assigned}`);
} finally {
  await closeRedis();
  await closeDatabase();
  process.exit(0);
}
