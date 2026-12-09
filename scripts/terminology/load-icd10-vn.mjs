// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// Loads Vietnamese ICD-10 diagnosis names (Bộ Y tế, Quyết định 4469/QĐ-BYT) into a project, so the
// doctor app's diagnosis picker searches and shows the Ministry's Vietnamese names.
//
// It creates or updates:
//   - a CodeSystem for ICD-10 (http://hl7.org/fhir/sid/icd-10) holding the codes in the data file,
//     with the Vietnamese name as display and the English WHO name as a designation;
//   - the ValueSet the diagnosis picker is bound to (all codes of that CodeSystem).
// The data file holds a sample of common diagnoses; loading the complete list later only needs a
// bigger data file, nothing else changes.
//
// Usage: node scripts/terminology/load-icd10-vn.mjs --project <projectId> [--file <json>]
// Env: TERMINOLOGY_URL (default http://localhost:8103/), TERMINOLOGY_EMAIL / TERMINOLOGY_PASSWORD (a super admin).
import { MedplumClient } from '@medplum/core';
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    project: { type: 'string' },
    file: { type: 'string', default: fileURLToPath(new URL('./icd10-vn.json', import.meta.url)) },
  },
});
assert(args.project, 'Pass --project <projectId>');

const baseUrl = process.env.TERMINOLOGY_URL ?? 'http://localhost:8103/';
const credentials = {
  email: process.env.TERMINOLOGY_EMAIL ?? 'admin@example.com',
  password: process.env.TERMINOLOGY_PASSWORD ?? 'medplum_admin',
};
// Must match apps/doctor/src/utils/terminology.ts
export const ICD10_SYSTEM = 'http://hl7.org/fhir/sid/icd-10';
export const ICD10_VN_VALUESET = 'https://foomedical.example.com/fhir/ValueSet/icd10-vn';
const CLIENT_NAME = 'Terminology import';

const data = JSON.parse(await readFile(args.file, 'utf8'));
assert(Array.isArray(data.codes) && data.codes.length > 0, `No codes in ${args.file}`);
for (const c of data.codes) {
  assert(/^[A-Z]\d{2}(\.\d{1,2})?$/.test(c.code), `Invalid ICD-10 code ${c.code}`);
  assert(c.vi?.trim(), `Missing Vietnamese name for ${c.code}`);
}
assert(new Set(data.codes.map((c) => c.code)).size === data.codes.length, 'Duplicate codes');

// Sign in as a client application of the project, so the terminology belongs to the project
const superAdmin = new MedplumClient({ baseUrl });
let login = await superAdmin.startLogin(credentials);
if (!login.code) {
  const membership = login.memberships?.find((m) => m.project?.display === 'Super Admin');
  assert(membership?.id, 'TERMINOLOGY_EMAIL must be a super admin');
  login = await superAdmin.post('auth/profile', { login: login.login, profile: membership.id });
}
await superAdmin.processCode(login.code);
const clients = await superAdmin.searchResources('ClientApplication', { name: CLIENT_NAME, _count: '100' });
let client = clients.find((c) => c.meta?.project === args.project && c.name === CLIENT_NAME);
client ??= await superAdmin.post(`admin/projects/${args.project}/client`, {
  name: CLIENT_NAME,
  description: 'Nạp danh mục ICD-10 tiếng Việt (scripts/terminology/load-icd10-vn.mjs)',
});
const medplum = new MedplumClient({ baseUrl });
await medplum.startClientLogin(client.id, client.secret);

const codeSystem = {
  resourceType: 'CodeSystem',
  url: ICD10_SYSTEM,
  version: data.version,
  name: 'ICD10VN',
  title: data.title,
  status: 'active',
  content: 'fragment',
  language: 'vi',
  publisher: data.publisher,
  description: data.description,
  caseSensitive: true,
  count: data.codes.length,
  concept: data.codes.map((c) => ({
    code: c.code,
    display: c.vi,
    ...(c.en && { designation: [{ language: 'en', value: c.en }] }),
  })),
};
const valueSet = {
  resourceType: 'ValueSet',
  url: ICD10_VN_VALUESET,
  name: 'ICD10VNDiagnoses',
  title: 'Chẩn đoán ICD-10 (tiếng Việt, Bộ Y tế)',
  status: 'active',
  language: 'vi',
  compose: { include: [{ system: ICD10_SYSTEM }] },
};

async function upsert(resource) {
  // The server may also share a base ICD-10 CodeSystem with every project; only the project's own copy is changed
  const existing = (await medplum.searchResources(resource.resourceType, { url: resource.url })).find(
    (r) => r.meta?.project === args.project
  );
  return existing ? medplum.updateResource({ ...resource, id: existing.id }) : medplum.createResource(resource);
}

const savedCodeSystem = await upsert(codeSystem);
const savedValueSet = await upsert(valueSet);
console.log(`CodeSystem/${savedCodeSystem.id}: ${data.codes.length} codes (${data.title})`);
console.log(`ValueSet/${savedValueSet.id}: ${ICD10_VN_VALUESET}`);

// Check the picker's search: by code prefix, by Vietnamese words, and without diacritics
const probe = data.codes[0];
const plain = probe.vi.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
for (const filter of [
  probe.code.slice(0, 3),
  probe.vi.split(' ').slice(0, 2).join(' '),
  plain.split(' ').slice(0, 2).join(' '),
]) {
  const expansion = await medplum.valueSetExpand({ url: ICD10_VN_VALUESET, filter, count: 10 }, { cache: 'no-cache' });
  const found = expansion.expansion?.contains?.some((c) => c.code === probe.code);
  console.log(`  search "${filter}": ${found ? 'found' : 'NOT FOUND'} ${probe.code}`);
  assert(found, `The diagnosis search does not find ${probe.code} for "${filter}"`);
}
