// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// Prepares the Synthea demo project (see import-synthea.mjs) for a live demo:
//   - an AccessPolicy that limits a patient to their own compartment, read-only for clinical records;
//   - open patient sign-up in the project, using that policy (Project.defaultPatientAccessPolicy);
//   - a doctor account (project admin), and a patient account linked to one imported Synthea patient
//     who has several years of history.
// Running it again updates the policy and keeps the existing accounts.
//
// Usage: node scripts/synthea/setup-demo-accounts.mjs --project <projectId>
// Env: SYNTHEA_URL (default http://localhost:8103/), SYNTHEA_EMAIL / SYNTHEA_PASSWORD (a super admin),
//      DEMO_PASSWORD (password of the two demo accounts, default below: local demo only).
import { MedplumClient } from '@medplum/core';
import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: { project: { type: 'string' } } });
assert(args.project, 'Pass --project <projectId>');

const baseUrl = process.env.SYNTHEA_URL ?? 'http://localhost:8103/';
const credentials = {
  email: process.env.SYNTHEA_EMAIL ?? 'admin@example.com',
  password: process.env.SYNTHEA_PASSWORD ?? 'medplum_admin',
};
const demoPassword = process.env.DEMO_PASSWORD ?? 'SmartHospital@2026';
const DOCTOR_EMAIL = 'bacsi.demo@example.com';
const PATIENT_EMAIL = 'benhnhan.demo@example.com';
const POLICY_NAME = 'Bệnh nhân - chỉ hồ sơ của chính mình';

// Clinical records a patient may read but never change; everything is limited to their compartment
const READ_OWN = [
  'Encounter',
  'Condition',
  'Observation',
  'DiagnosticReport',
  'MedicationRequest',
  'MedicationAdministration',
  'Immunization',
  'Procedure',
  'AllergyIntolerance',
  'CarePlan',
  'CareTeam',
  'Coverage',
  'Appointment',
  'Consent',
];
// Records the patient creates themselves (profile, messages, forms)
const WRITE_OWN = ['Patient', 'Communication', 'QuestionnaireResponse', 'DocumentReference'];
// Directory data needed to book: shared, read-only
const READ_SHARED = ['Practitioner', 'Organization', 'HealthcareService', 'Schedule', 'Questionnaire'];

const superAdmin = new MedplumClient({ baseUrl });
let login = await superAdmin.startLogin(credentials);
if (!login.code) {
  const membership = login.memberships?.find((m) => m.project?.display === 'Super Admin');
  assert(membership?.id, 'SYNTHEA_EMAIL must be a super admin');
  login = await superAdmin.post('auth/profile', { login: login.login, profile: membership.id });
}
await superAdmin.processCode(login.code);
const project = await superAdmin.readResource('Project', args.project);

// The policy belongs to the project: write it as the project's own client application
const clients = await superAdmin.searchResources('ClientApplication', { name: 'Synthea import', _count: '100' });
const client = clients.find((c) => c.meta?.project === project.id);
assert(client, 'Import the Synthea data first (scripts/synthea/import-synthea.mjs creates the "Synthea import" client)');
const medplum = new MedplumClient({ baseUrl });
await medplum.startClientLogin(client.id, client.secret);

const policy = {
  resourceType: 'AccessPolicy',
  name: POLICY_NAME,
  compartment: { reference: '%patient' },
  resource: [
    ...READ_OWN.map((resourceType) => ({
      resourceType,
      criteria: `${resourceType}?_compartment=%patient`,
      readonly: true,
    })),
    ...WRITE_OWN.map((resourceType) => ({
      resourceType,
      criteria: resourceType === 'Patient' ? 'Patient?_id=%patient.id' : `${resourceType}?_compartment=%patient`,
    })),
    ...READ_SHARED.map((resourceType) => ({ resourceType, readonly: true })),
    { resourceType: 'Slot', readonly: true, hiddenFields: ['comment'] },
    { resourceType: 'CodeSystem', readonly: true },
    { resourceType: 'ValueSet', readonly: true },
  ],
};
const existingPolicy = await medplum.searchOne('AccessPolicy', { name: POLICY_NAME });
const savedPolicy = existingPolicy
  ? await medplum.updateResource({ ...policy, id: existingPolicy.id })
  : await medplum.createResource(policy);
console.log(`AccessPolicy/${savedPolicy.id}: ${POLICY_NAME}`);

// Open sign-up: new patients get the policy above
if (project.defaultPatientAccessPolicy?.reference !== `AccessPolicy/${savedPolicy.id}`) {
  await superAdmin.updateResource({
    ...project,
    defaultPatientAccessPolicy: { reference: `AccessPolicy/${savedPolicy.id}` },
  });
}
console.log(`Project ${project.name}: patient sign-up open, using the policy above`);

// Pick the demo patient: an adult with several years of visits, prescriptions and diagnoses, but not so
// many visits the pages get long
const patients = await medplum.searchResources('Patient', { _count: '1000', _sort: '_id' });
let demoPatient;
for (const patient of patients) {
  const age = new Date().getFullYear() - Number(patient.birthDate?.slice(0, 4));
  if (age < 40 || age > 70) {
    continue;
  }
  const count = async (resourceType) =>
    (await medplum.search(resourceType, { patient: `Patient/${patient.id}`, _summary: 'count' })).total;
  const visits = await count('Encounter');
  if (visits >= 30 && visits <= 80 && (await count('MedicationRequest')) >= 5 && (await count('Condition')) >= 5) {
    demoPatient = patient;
    break;
  }
}
assert(demoPatient, 'No imported patient aged 40-70 with 30-80 visits, 5+ prescriptions and 5+ diagnoses');

async function invite(request) {
  try {
    await superAdmin.post(`admin/projects/${project.id}/invite`, { ...request, sendEmail: false });
  } catch (err) {
    // Running again: the account exists already
    if (!String(err?.message ?? err).includes('already')) {
      throw err;
    }
  }
}

await invite({
  resourceType: 'Practitioner',
  firstName: 'An',
  lastName: 'Nguyễn Văn',
  email: DOCTOR_EMAIL,
  password: demoPassword,
  admin: true,
});
// The patient account may exist from an earlier run, linked to another patient: link it to this one
const memberships = await superAdmin.searchResources('ProjectMembership', {
  project: `Project/${project.id}`,
  _count: '1000',
});
const patientMembership = memberships.find((m) => m.user?.display === PATIENT_EMAIL);
if (patientMembership) {
  await superAdmin.updateResource({
    ...patientMembership,
    profile: { reference: `Patient/${demoPatient.id}` },
    accessPolicy: { reference: `AccessPolicy/${savedPolicy.id}` },
  });
} else {
  await invite({
    resourceType: 'Patient',
    firstName: demoPatient.name?.[0]?.given?.join(' ') ?? 'Bệnh nhân',
    lastName: demoPatient.name?.[0]?.family ?? 'Demo',
    email: PATIENT_EMAIL,
    password: demoPassword,
    membership: { profile: { reference: `Patient/${demoPatient.id}` } },
    accessPolicy: { reference: `AccessPolicy/${savedPolicy.id}` },
  });
}

const name = [demoPatient.name?.[0]?.family, ...(demoPatient.name?.[0]?.given ?? [])].join(' ');
console.log('\nDemo accounts (local demo only):');
console.log(`  Doctor   ${DOCTOR_EMAIL} / ${demoPassword}  (project admin)`);
console.log(`  Patient  ${PATIENT_EMAIL} / ${demoPassword}  -> Patient/${demoPatient.id} ${name}, born ${demoPatient.birthDate}`);
