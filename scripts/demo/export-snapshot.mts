// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// Saves the demo project "My Smart Hospital" to scripts/demo/snapshot.json, so anyone who clones
// the repo can rebuild the same project with restore-snapshot.mts.
//
// Saved: every resource of the project except the Synthea records (import-synthea.mjs makes those
// again) and bookkeeping (logins, security requests, audit events, API clients). Accounts are saved
// without passwords; an email that is not @example.com is replaced by a made-up one, so no real
// address ends up in git. Which doctor is the primary doctor of each Synthea patient is saved too.
//
// Usage, from packages/server: npx tsx ../../scripts/demo/export-snapshot.mts
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The server's modules must be loaded through app.ts first, or their imports run in the wrong order
await import('../../packages/server/src/app');
const { initDatabase, closeDatabase, DatabaseMode, getDatabasePool } = await import('../../packages/server/src/database');
const { loadConfig } = await import('../../packages/server/src/config/loader');

export const PROJECT_ID = '5a11967b-0147-4f46-b0f0-73fdbd96f1ba';
const SYNTHEA_TAG = '"system":"https://foomedical.example.com/data-source","code":"synthea"';
const SYNTHEA_SYSTEM = 'https://github.com/synthetichealth/synthea';
const SKIPPED = new Set(['Login', 'UserSecurityRequest', 'AuditEvent', 'ClientApplication', 'AsyncJob', 'Project']);
const USER_SECRETS = ['passwordHash', 'mfaSecret', 'mfaEnrolled'];
const OUTPUT = resolve(import.meta.dirname, 'snapshot.json');

const config = await loadConfig(process.env.MEDPLUM_CONFIG ?? 'file:medplum.config.json');
config.database.runMigrations = false;
await initDatabase(config);
const db = getDatabasePool(DatabaseMode.READER);

try {
  const tables = (
    await db.query(
      `SELECT c.table_name AS t FROM information_schema.columns c
       WHERE c.column_name = 'projectId' AND c.table_schema = 'public' AND c.table_name NOT LIKE '%\\_History'
       AND EXISTS (SELECT 1 FROM information_schema.columns d WHERE d.table_name = c.table_name AND d.column_name = 'content')
       ORDER BY 1`
    )
  ).rows.map((r) => r.t as string);

  const resources: any[] = [];
  const syntheaDoctors: Record<string, string> = {};
  for (const table of tables) {
    if (SKIPPED.has(table)) {
      continue;
    }
    const rows = (
      await db.query(`SELECT content FROM "${table}" WHERE "projectId" = $1 AND deleted = false`, [PROJECT_ID])
    ).rows;
    for (const { content } of rows) {
      const resource = JSON.parse(content);
      if (content.includes(SYNTHEA_TAG)) {
        // Synthea records are imported again; only who their primary doctor is must be kept
        const id = resource.identifier?.find((i: any) => i.system === SYNTHEA_SYSTEM)?.value;
        if (table === 'Patient' && id && resource.generalPractitioner?.[0]?.reference) {
          syntheaDoctors[id] = resource.generalPractitioner[0].reference;
        }
        continue;
      }
      if (table === 'ProjectMembership' && resource.profile?.reference?.startsWith('ClientApplication/')) {
        continue;
      }
      resources.push(resource);
    }
  }

  // Doctors' accounts are not part of any project: read them through their memberships
  const userIds = resources
    .filter((r) => r.resourceType === 'ProjectMembership')
    .map((m) => m.user?.reference?.split('/')[1])
    .filter((id) => id && !resources.some((r) => r.resourceType === 'User' && r.id === id));
  for (const { content } of (await db.query(`SELECT content FROM "User" WHERE id = ANY($1::uuid[]) AND deleted = false`, [userIds])).rows) {
    resources.push(JSON.parse(content));
  }

  const project = JSON.parse(
    (await db.query(`SELECT content FROM "Project" WHERE id = $1`, [PROJECT_ID])).rows[0].content
  );

  // Real email addresses are replaced, everywhere they appear
  // The made-up address says what the account is for: quantri (project admin), bacsi, benhnhan
  const replacements = new Map<string, string>();
  const used = new Set<string>();
  for (const user of resources.filter((r) => r.resourceType === 'User')) {
    for (const key of USER_SECRETS) {
      delete user[key];
    }
    if (user.email && !user.email.endsWith('@example.com')) {
      const membership = resources.find(
        (r) => r.resourceType === 'ProjectMembership' && r.user?.reference === `User/${user.id}`
      );
      let base = 'benhnhan';
      if (membership?.admin) {
        base = 'quantri';
      } else if (membership?.profile?.reference?.startsWith('Practitioner/')) {
        base = 'bacsi';
      }
      let email = `${base}@example.com`;
      for (let i = 2; used.has(email); i++) {
        email = `${base}${i}@example.com`;
      }
      used.add(email);
      replacements.set(user.email, email);
    }
  }
  const clean = (resource: any): any => {
    const { versionId: _v, lastUpdated: _l, author: _a, compartment: _c, ...meta } = resource.meta ?? {};
    let text = JSON.stringify({ ...resource, meta });
    for (const [email, fake] of replacements) {
      text = text.split(email).join(fake);
    }
    return JSON.parse(text);
  };

  const snapshot = {
    exportedAt: new Date().toISOString(),
    project: clean(project),
    resources: resources.map(clean).sort((a, b) => a.resourceType.localeCompare(b.resourceType)),
    syntheaPrimaryDoctors: syntheaDoctors,
  };
  writeFileSync(OUTPUT, JSON.stringify(snapshot, null, 1) + '\n');
  const counts: Record<string, number> = {};
  snapshot.resources.forEach((r: any) => (counts[r.resourceType] = (counts[r.resourceType] ?? 0) + 1));
  console.log(`Saved ${snapshot.resources.length} resources to ${OUTPUT}`, counts);
  console.log(`Synthea primary doctors: ${Object.keys(syntheaDoctors).length}; emails replaced: ${replacements.size}`);
} finally {
  await closeDatabase();
}
