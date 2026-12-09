// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// Imports the synthetic patients made by scripts/synthea/generate.sh into a project of the
// demo environment.
//
// Synthea models patients in the United States. Before import, people and places are given
// Vietnamese names and addresses, US identifiers (SSN, driver's license, passport) and contact
// details are dropped, and the real US facility names Synthea uses are replaced by obviously
// synthetic ones. Clinical content (visits, diagnoses, labs, prescriptions, immunizations) and its
// standard codes (SNOMED CT, LOINC, RxNorm, CVX) are kept as generated.
//
// Every imported resource is labelled as test data (meta.security v3-ActReason|HTEST) and tagged
// with its source, so the synthetic records can always be told apart and removed.
// Each synthetic patient also gets consent records (care and AI assistant), since the AI
// assistant only reads the records of patients who agreed to it.
//
// Usage:
//   node scripts/synthea/import-synthea.mjs --project <projectId>   import into an existing project
//   node scripts/synthea/import-synthea.mjs --create-project          create "Smart Hospital Demo" first
// Options: --dir <folder> (default .synthea/output/fhir), --limit <n>, --concurrency <n> (default 2)
// Env: SYNTHEA_URL (default http://localhost:8103/), SYNTHEA_EMAIL / SYNTHEA_PASSWORD (a super admin).
// Running it again skips patients already imported.
import { getReferenceString, MedplumClient } from '@medplum/core';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    project: { type: 'string' },
    'create-project': { type: 'boolean', default: false },
    dir: { type: 'string', default: '.synthea/output/fhir' },
    limit: { type: 'string' },
    concurrency: { type: 'string', default: '2' },
  },
});
assert(args.project || args['create-project'], 'Pass --project <projectId> or --create-project');

const baseUrl = process.env.SYNTHEA_URL ?? 'http://localhost:8103/';
const credentials = {
  email: process.env.SYNTHEA_EMAIL ?? 'admin@example.com',
  password: process.env.SYNTHEA_PASSWORD ?? 'medplum_admin',
};
const SYNTHEA_SYSTEM = 'https://github.com/synthetichealth/synthea';
const CONSENT_SYSTEM = 'https://foomedical.example.com/consent';
const TEST_DATA = {
  system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason',
  code: 'HTEST',
  display: 'test health data',
};
const SOURCE_TAG = {
  system: 'https://foomedical.example.com/data-source',
  code: 'synthea',
  display: 'Synthea (giả lập)',
};
const DEMO_PROJECT_NAME = 'Smart Hospital Demo';
const IMPORT_CLIENT_NAME = 'Synthea import';

// --- Deterministic Vietnamese names and places -------------------------------------------------
// Each record is localized from a hash of its Synthea id, so every run gives the same result.

const FAMILY = [
  ['Nguyễn', 38],
  ['Trần', 11],
  ['Lê', 9],
  ['Phạm', 7],
  ['Hoàng', 5],
  ['Huỳnh', 5],
  ['Phan', 4],
  ['Vũ', 4],
  ['Võ', 3],
  ['Đặng', 2],
  ['Bùi', 2],
  ['Đỗ', 2],
  ['Hồ', 2],
  ['Ngô', 2],
  ['Dương', 1],
  ['Lý', 1],
];
const MIDDLE = {
  male: ['Văn', 'Hữu', 'Đức', 'Minh', 'Quang', 'Thành', 'Công', 'Anh', 'Gia', 'Trọng'],
  female: ['Thị', 'Ngọc', 'Thu', 'Thanh', 'Minh', 'Hồng', 'Bảo', 'Khánh', 'Phương', 'Kim'],
};
const GIVEN = {
  male: [
    'An',
    'Bình',
    'Cường',
    'Dũng',
    'Đạt',
    'Hải',
    'Hiếu',
    'Hùng',
    'Khoa',
    'Long',
    'Nam',
    'Phong',
    'Quân',
    'Sơn',
    'Tài',
    'Thắng',
    'Toàn',
    'Trung',
    'Tuấn',
    'Việt',
    'Vinh',
    'Khang',
    'Phúc',
    'Lâm',
  ],
  female: [
    'Anh',
    'Châu',
    'Chi',
    'Dung',
    'Giang',
    'Hà',
    'Hạnh',
    'Hằng',
    'Hoa',
    'Hương',
    'Lan',
    'Linh',
    'Mai',
    'My',
    'Nga',
    'Ngân',
    'Nhung',
    'Phương',
    'Quỳnh',
    'Thảo',
    'Trang',
    'Vy',
    'Yến',
    'Uyên',
  ],
};
const PLACES = [
  ['Hà Nội', 22],
  ['Thành phố Hồ Chí Minh', 24],
  ['Đà Nẵng', 6],
  ['Hải Phòng', 6],
  ['Cần Thơ', 5],
  ['Huế', 4],
  ['Nghệ An', 5],
  ['Thanh Hóa', 5],
  ['Đồng Nai', 5],
  ['Khánh Hòa', 3],
  ['Lâm Đồng', 3],
  ['Quảng Ninh', 4],
  ['Bắc Ninh', 4],
  ['An Giang', 4],
];
const STREETS = [
  'Lê Lợi',
  'Trần Hưng Đạo',
  'Nguyễn Trãi',
  'Hai Bà Trưng',
  'Lý Thường Kiệt',
  'Điện Biên Phủ',
  'Nguyễn Huệ',
  'Phan Chu Trinh',
  'Quang Trung',
  'Lê Duẩn',
  'Hùng Vương',
  'Nguyễn Du',
  'Bà Triệu',
  'Võ Thị Sáu',
];

function random(seed) {
  let h = createHash('sha256').update(String(seed)).digest().readUInt32LE(0);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function pickWeighted(rand, list) {
  const total = list.reduce((sum, [, weight]) => sum + weight, 0);
  let n = rand() * total;
  for (const [value, weight] of list) {
    n -= weight;
    if (n < 0) {
      return value;
    }
  }
  return list[0][0];
}

function vietnameseName(seed, gender) {
  const rand = random(`name:${seed}`);
  const sex = gender === 'female' ? 'female' : 'male';
  const family = pickWeighted(rand, FAMILY);
  const given = [pick(rand, MIDDLE[sex]), pick(rand, GIVEN[sex])];
  return { use: 'official', family, given, text: `${family} ${given.join(' ')}` };
}

function vietnameseAddress(seed) {
  const rand = random(`address:${seed}`);
  const city = pickWeighted(rand, PLACES);
  const line = `${1 + Math.floor(rand() * 299)} ${pick(rand, STREETS)}`;
  return { use: 'home', line: [line], city, country: 'VN', text: `${line}, ${city}` };
}

function label(resource) {
  resource.meta = {
    ...resource.meta,
    security: [...(resource.meta?.security ?? []), TEST_DATA],
    tag: [...(resource.meta?.tag ?? []), SOURCE_TAG],
  };
  // Narratives are generated from the original US names
  if (resource.text && typeof resource.text === 'object') {
    delete resource.text;
  }
  return resource;
}

function syntheaId(resource) {
  return resource.identifier?.find((i) => i.system === SYNTHEA_SYSTEM)?.value ?? resource.id;
}

// --- Organizations and practitioners -----------------------------------------------------------

/** New display names of organizations and practitioners, by their conditional reference. */
const displays = new Map();
/** Server ids of organizations and practitioners, by their conditional reference. */
const resolved = new Map();
let facilityNumber = 0;

function localizeOrganization(org) {
  facilityNumber += 1;
  const address = vietnameseAddress(syntheaId(org));
  org.name = `Cơ sở y tế giả lập số ${facilityNumber} (${address.city})`;
  org.address = [{ ...address, use: 'work' }];
  delete org.telecom;
  return org;
}

function localizePractitioner(practitioner) {
  const name = vietnameseName(syntheaId(practitioner), practitioner.gender);
  practitioner.name = [{ ...name, prefix: ['BS.'], text: `BS. ${name.text}` }];
  practitioner.address = [{ ...vietnameseAddress(syntheaId(practitioner)), use: 'work' }];
  delete practitioner.telecom;
  return practitioner;
}

function localizeLocation(location) {
  location.address = { ...vietnameseAddress(syntheaId(location)), use: 'work' };
  delete location.telecom;
  return location;
}

// --- Patients ----------------------------------------------------------------------------------

function localizePatient(patient) {
  const seed = syntheaId(patient);
  patient.name = [vietnameseName(seed, patient.gender)];
  patient.address = [vietnameseAddress(seed)];
  // Keep only the Synthea id and medical record number; drop US national identifiers
  patient.identifier = (patient.identifier ?? []).filter(
    (i) => i.system === SYNTHEA_SYSTEM || i.type?.coding?.some((c) => c.code === 'MR')
  );
  // Fake US phone numbers could belong to real people elsewhere
  delete patient.telecom;
  delete patient.extension;
  patient.communication = [
    { language: { coding: [{ system: 'urn:ietf:bcp:47', code: 'vi', display: 'Tiếng Việt' }], text: 'Tiếng Việt' } },
  ];
  return patient;
}

/**
 * Consent records for a synthetic patient: care and AI assistant both agreed.
 * Same shape as the records the patient app creates (packages/server/src/consent/service.ts).
 * @param patientUrl - The patient's fullUrl in the bundle.
 * @param terms - The consent wording served by the API.
 * @param when - When the consent is dated.
 * @returns Bundle entries.
 */
function consentEntries(patientUrl, terms, when) {
  return terms.terms.map((t) => ({
    request: { method: 'POST', url: 'Consent' },
    resource: label({
      resourceType: 'Consent',
      status: 'active',
      scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }] },
      category: [
        { coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Patient Consent' }] },
        { coding: [{ system: CONSENT_SYSTEM, code: t.purpose }], text: t.title },
      ],
      patient: { reference: patientUrl },
      performer: [{ reference: patientUrl }],
      dateTime: when,
      policyRule: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'OPTIN' }] },
      sourceAttachment: {
        contentType: 'text/plain; charset=utf-8',
        language: 'vi',
        title: `${t.title} (phiên bản ${terms.version}) - hồ sơ giả lập`,
        data: Buffer.from(t.text, 'utf8').toString('base64'),
      },
      provision: {
        type: 'permit',
        purpose: [
          t.purpose === 'treatment'
            ? { system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason', code: 'TREAT', display: 'treatment' }
            : { system: CONSENT_SYSTEM, code: t.purpose },
        ],
      },
    }),
  }));
}

/**
 * Points conditional references at the imported organizations and practitioners, with their new names.
 * @param value - Any part of a bundle; changed in place.
 */
function rewriteReferences(value) {
  if (Array.isArray(value)) {
    value.forEach(rewriteReferences);
  } else if (value && typeof value === 'object') {
    if (typeof value.reference === 'string' && value.reference.includes('?identifier=')) {
      const conditional = value.reference;
      const id = resolved.get(conditional);
      assert(id, `Unknown reference ${conditional}: import the hospital and practitioner bundles first`);
      value.reference = `${conditional.split('?')[0]}/${id}`;
      const display = displays.get(conditional);
      if (display) {
        value.display = display;
      }
    }
    Object.values(value).forEach(rewriteReferences);
  }
}

// --- Import ------------------------------------------------------------------------------------

async function signIn() {
  const superAdmin = new MedplumClient({ baseUrl });
  let login = await superAdmin.startLogin(credentials);
  if (!login.code) {
    const membership = login.memberships?.find((m) => m.project?.display === 'Super Admin');
    assert(membership?.id, 'SYNTHEA_EMAIL must be a super admin');
    login = await superAdmin.post('auth/profile', { login: login.login, profile: membership.id });
  }
  await superAdmin.processCode(login.code);
  assert((await superAdmin.get('auth/me')).project.superAdmin, 'SYNTHEA_EMAIL must be a super admin');

  let projectId = args.project;
  if (!projectId) {
    const existing = (await superAdmin.searchResources('Project', { name: DEMO_PROJECT_NAME })).find(
      (p) => p.name === DEMO_PROJECT_NAME
    );
    projectId = (existing ?? (await superAdmin.createResource({ resourceType: 'Project', name: DEMO_PROJECT_NAME })))
      .id;
  }
  const project = await superAdmin.readResource('Project', projectId);
  assert(!project.superAdmin, 'Choose a project other than Super Admin');

  // A client application of the project does the import, so every record belongs to the project
  const clients = await superAdmin.searchResources('ClientApplication', { name: IMPORT_CLIENT_NAME, _count: '100' });
  let client = clients.find((c) => c.meta?.project === projectId && c.name === IMPORT_CLIENT_NAME);
  client ??= await superAdmin.post(`admin/projects/${projectId}/client`, {
    name: IMPORT_CLIENT_NAME,
    description: 'Nạp dữ liệu giả lập Synthea (scripts/synthea/import-synthea.mjs)',
  });
  const importer = new MedplumClient({ baseUrl });
  await importer.startClientLogin(client.id, client.secret);
  return { importer, project };
}

async function importInfoBundle(medplum, file) {
  const bundle = JSON.parse(await readFile(file, 'utf8'));
  for (const entry of bundle.entry) {
    const resource = entry.resource;
    const conditional = `${resource.resourceType}?${entry.request.ifNoneExist}`;
    if (resource.resourceType === 'Organization') {
      localizeOrganization(resource);
      displays.set(conditional, resource.name);
    } else if (resource.resourceType === 'Practitioner') {
      localizePractitioner(resource);
      displays.set(conditional, resource.name[0].text);
    } else if (resource.resourceType === 'Location') {
      localizeLocation(resource);
    }
    label(resource);
  }
  const response = await medplum.executeBatch(bundle);
  bundle.entry.forEach((entry, i) => {
    const location = response.entry?.[i]?.response?.location ?? '';
    const status = response.entry?.[i]?.response?.status ?? '';
    assert(status.startsWith('2'), `${file}: ${entry.request.url} failed with ${status}`);
    const conditional = `${entry.resource.resourceType}?${entry.request.ifNoneExist}`;
    resolved.set(conditional, location.split('/')[1]);
  });
  return bundle.entry.length;
}

async function importPatientBundle(medplum, file, terms) {
  const bundle = JSON.parse(await readFile(file, 'utf8'));
  const patientEntry = bundle.entry.find((e) => e.resource.resourceType === 'Patient');
  const id = syntheaId(patientEntry.resource);
  const existing = await medplum.searchOne('Patient', { identifier: `${SYNTHEA_SYSTEM}|${id}` });
  if (existing) {
    // Consent records are written last: without them, an earlier run stopped part way through this patient
    const consent = await medplum.searchOne('Consent', { patient: getReferenceString(existing) });
    if (consent) {
      return { skipped: true, resources: 0 };
    }
    await removePartialPatient(medplum, existing);
  }
  localizePatient(patientEntry.resource);
  for (const entry of bundle.entry) {
    label(entry.resource);
  }
  rewriteReferences(bundle.entry);
  // Dated at import: the wording agreed to is the current version, which did not exist at earlier visits
  bundle.entry.push(...consentEntries(patientEntry.fullUrl, terms, new Date().toISOString()));

  const created = [];
  try {
    for (const chunk of chunkByDependencies(bundle.entry)) {
      const response = await medplum.executeBatch({ resourceType: 'Bundle', type: 'transaction', entry: chunk });
      const failed = response.entry?.filter((e) => !e.response?.status?.startsWith('2')) ?? [];
      assert(failed.length === 0, `${failed.length} entries failed, first: ${JSON.stringify(failed[0])}`);
      chunk.forEach((entry, i) => {
        const [type, serverId] = (response.entry?.[i]?.response?.location ?? '').split('/');
        created.push({ type, id: serverId });
        // Later chunks refer to this record by its server id
        savedUrls.set(entry.fullUrl, `${type}/${serverId}`);
      });
    }
  } catch (err) {
    // Remove the part already written, so the patient is imported again in full on the next run
    for (const { type, id: serverId } of created.reverse()) {
      await medplum.deleteResource(type, serverId).catch(() => undefined);
    }
    throw new Error(`${file}: ${err.message}`, { cause: err });
  }
  return { skipped: false, resources: bundle.entry.length };
}

/**
 * Deletes what an interrupted run wrote for a patient, so the patient can be imported again in full.
 * Only records of this import are removed; shared organizations and practitioners stay.
 * @param medplum - The Medplum client.
 * @param patient - The partly imported patient.
 */
async function removePartialPatient(medplum, patient) {
  let removed = 0;
  // $everything returns at most one page of records, so repeat until nothing of this import is left
  for (;;) {
    const everything = await medplum.get(medplum.fhirUrl('Patient', patient.id, '$everything'), { cache: 'no-cache' });
    const records = (everything.entry ?? [])
      .map((e) => e.resource)
      .filter(
        (r) =>
          r?.id &&
          r.resourceType !== 'Patient' &&
          !['Organization', 'Practitioner', 'Location'].includes(r.resourceType) &&
          r.meta?.tag?.some((t) => t.system === SOURCE_TAG.system && t.code === SOURCE_TAG.code)
      );
    if (records.length === 0) {
      break;
    }
    // Records that refer to others first
    for (const r of records.reverse()) {
      await medplum.deleteResource(r.resourceType, r.id);
    }
    removed += records.length;
  }
  await medplum.deleteResource('Patient', patient.id);
  console.log(`  removed a partly imported patient (${removed + 1} records), importing it again`);
}

/** Server references of records saved by earlier chunks, by their bundle fullUrl (urn:uuid:...). */
const savedUrls = new Map();
/** The API accepts JSON bodies up to 1 MB; leave room for the bundle wrapper. */
const MAX_CHUNK_BYTES = 900_000;

function bundleReferences(value, found = new Set()) {
  if (Array.isArray(value)) {
    value.forEach((v) => bundleReferences(v, found));
  } else if (value && typeof value === 'object') {
    if (typeof value.reference === 'string' && value.reference.startsWith('urn:uuid:')) {
      found.add(value.reference);
    }
    Object.values(value).forEach((v) => bundleReferences(v, found));
  }
  return found;
}

function pointAtSaved(value) {
  if (Array.isArray(value)) {
    value.forEach(pointAtSaved);
  } else if (value && typeof value === 'object') {
    if (typeof value.reference === 'string' && savedUrls.has(value.reference)) {
      value.reference = savedUrls.get(value.reference);
    }
    Object.values(value).forEach(pointAtSaved);
  }
}

/**
 * Splits a patient's records into transactions small enough for the API. Records come after the
 * records they refer to, so a reference always points either into the same transaction or to a
 * record already saved.
 * @param entries - The bundle entries of one patient.
 * @yields Lists of entries, one per transaction, in the order to send them.
 */
function* chunkByDependencies(entries) {
  const byUrl = new Map(entries.map((e) => [e.fullUrl, e]));
  const ordered = [];
  const state = new Map();
  const visit = (entry) => {
    if (state.get(entry) === 'done') {
      return;
    }
    assert(state.get(entry) !== 'visiting', `Reference cycle at ${entry.fullUrl}`);
    state.set(entry, 'visiting');
    for (const ref of bundleReferences(entry.resource)) {
      const target = byUrl.get(ref);
      if (target && target !== entry) {
        visit(target);
      }
    }
    state.set(entry, 'done');
    ordered.push(entry);
  };
  entries.forEach(visit);

  let chunk = [];
  let bytes = 0;
  for (const entry of ordered) {
    const size = Buffer.byteLength(JSON.stringify(entry));
    if (chunk.length > 0 && bytes + size > MAX_CHUNK_BYTES) {
      yield chunk;
      chunk = [];
      bytes = 0;
    }
    // Rewritten only now: the records it refers to were saved by earlier chunks
    pointAtSaved(entry.resource);
    chunk.push(entry);
    bytes += size;
  }
  if (chunk.length > 0) {
    yield chunk;
  }
}

async function main() {
  const dir = resolve(args.dir);
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  const infoFiles = files.filter((f) => f.startsWith('hospitalInformation') || f.startsWith('practitionerInformation'));
  let patientFiles = files.filter((f) => !infoFiles.includes(f));
  if (args.limit) {
    patientFiles = patientFiles.slice(0, Number(args.limit));
  }
  assert(
    infoFiles.length > 0 && patientFiles.length > 0,
    `No Synthea output in ${dir}; run scripts/synthea/generate.sh`
  );

  const { importer, project } = await signIn();
  console.log(`Project: ${project.name} (${project.id})`);
  const terms = await importer.get('consent/terms');

  for (const file of infoFiles) {
    console.log(`  ${file}: ${await importInfoBundle(importer, join(dir, file))} resources`);
  }

  const started = Date.now();
  let done = 0;
  let skipped = 0;
  let resources = 0;
  const queue = [...patientFiles];
  const concurrency = Math.max(1, Number(args.concurrency));
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        const result = await importPatientBundle(importer, join(dir, file), terms);
        done += 1;
        skipped += result.skipped ? 1 : 0;
        resources += result.resources;
        if (done % 10 === 0 || done === patientFiles.length) {
          const minutes = ((Date.now() - started) / 60_000).toFixed(1);
          console.log(
            `  ${done}/${patientFiles.length} patients (${skipped} already there), ${resources} resources, ${minutes} min`
          );
        }
      }
    })
  );

  console.log('\nSynthetic records in the project:');
  for (const type of [
    'Patient',
    'Encounter',
    'Condition',
    'Observation',
    'DiagnosticReport',
    'MedicationRequest',
    'Immunization',
    'Procedure',
    'AllergyIntolerance',
    'CarePlan',
    'Consent',
    'Practitioner',
    'Organization',
  ]) {
    const bundle = await importer.search(type, { _security: `${TEST_DATA.system}|HTEST`, _summary: 'count' });
    console.log(`  ${type.padEnd(18)} ${bundle.total}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
