// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
//
// End-to-end check of the booking flow against a running local stack (API server with its
// background workers, Postgres and Redis). It creates a throwaway project, then checks that:
//   1. a request nobody confirms is cancelled by the booking worker, frees its slot and tells the patient;
//   2. a doctor can propose other times and the patient can book one of them;
//   3. a confirmed visit less than 2 hours away gets exactly one reminder.
//
// Usage: node scripts/booking/verify-booking-local.mjs
// Env: BOOKING_E2E_URL (default http://localhost:8103/),
//      BOOKING_E2E_EMAIL / BOOKING_E2E_PASSWORD (a super admin, default the local seed admin)
import { MedplumClient, SchedulingParametersURI, ServiceTypeReferenceURI } from '@medplum/core';
import assert from 'node:assert/strict';
import console from 'node:console';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';

const baseUrl = process.env.BOOKING_E2E_URL ?? 'http://localhost:8103/';
const superAdminCredentials = {
  email: process.env.BOOKING_E2E_EMAIL ?? 'admin@example.com',
  password: process.env.BOOKING_E2E_PASSWORD ?? 'medplum_admin',
};
const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';
// The booking worker runs every minute; allow two runs plus slack.
const WORKER_WAIT_MS = 150_000;
const run = randomUUID().slice(0, 8);
const password = `Booking-e2e-${randomUUID()}`;

async function signIn(credentials, projectId) {
  const client = new MedplumClient({ baseUrl });
  let login = await client.startLogin({ ...credentials, projectId });
  if (!login.code) {
    const membership = login.memberships?.find((m) =>
      projectId ? m.project?.reference === `Project/${projectId}` : m.project?.display === 'Super Admin'
    );
    assert(membership?.id, `No membership for ${credentials.email}`);
    login = await client.post('auth/profile', { login: login.login, profile: membership.id });
  }
  await client.processCode(login.code);
  return client;
}

async function waitFor(label, check) {
  const deadline = Date.now() + WORKER_WAIT_MS;
  for (;;) {
    const result = await check();
    if (result) {
      return result;
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for: ${label}`);
    }
    await sleep(5000);
  }
}

function step(message) {
  console.log(`\n▶ ${message}`);
}

function ok(message) {
  console.log(`  ✓ ${message}`);
}

// --- Set up a throwaway project ---------------------------------------------------------------
step('Create project, doctor, patient, schedule');
const superAdmin = await signIn(superAdminCredentials);
assert((await superAdmin.get('auth/me')).project.superAdmin, 'BOOKING_E2E_EMAIL must be a super admin');
const project = await superAdmin.createResource({
  resourceType: 'Project',
  name: `Booking E2E ${run}`,
  strictMode: true,
  setting: [
    { name: 'bookingConfirmTimeoutMinutes', valueInteger: 1 },
    { name: 'bookingMinLeadMinutes', valueInteger: 0 },
  ],
});
const doctorEmail = `doctor-${run}@booking-e2e.example.com`;
const patientEmail = `patient-${run}@booking-e2e.example.com`;
await superAdmin.post(`admin/projects/${project.id}/invite`, {
  resourceType: 'Practitioner',
  firstName: 'Lan',
  lastName: 'Nguyen',
  email: doctorEmail,
  password,
  sendEmail: false,
  admin: true,
});
const doctor = await signIn({ email: doctorEmail, password }, project.id);
const doctorProfile = doctor.getProfile();

const policy = await doctor.createResource({
  resourceType: 'AccessPolicy',
  name: 'Patient booking',
  compartment: { reference: '%patient' },
  resource: [
    { resourceType: 'Patient', criteria: 'Patient?_compartment=%patient' },
    { resourceType: 'Practitioner', readonly: true },
    { resourceType: 'Appointment', criteria: 'Appointment?_compartment=%patient', readonly: true },
    { resourceType: 'HealthcareService', readonly: true },
    { resourceType: 'Schedule', readonly: true },
    { resourceType: 'Slot', readonly: true, hiddenFields: ['comment'] },
  ],
});
await superAdmin.post(`admin/projects/${project.id}/invite`, {
  resourceType: 'Patient',
  firstName: 'Minh',
  lastName: 'Tran',
  email: patientEmail,
  password,
  sendEmail: false,
  accessPolicy: { reference: `AccessPolicy/${policy.id}` },
});
const patient = await signIn({ email: patientEmail, password }, project.id);

const service = await doctor.createResource({
  resourceType: 'HealthcareService',
  name: 'Khám tổng quát',
  availableTime: [
    {
      daysOfWeek: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      availableStartTime: '00:00:00',
      availableEndTime: '23:59:00',
    },
  ],
  extension: [
    {
      url: SchedulingParametersURI,
      extension: [
        { url: 'duration', valueDuration: { value: 15, unit: 'min' } },
        { url: 'alignmentInterval', valueDuration: { value: 15, unit: 'min' } },
        { url: 'timezone', valueCode: 'Asia/Ho_Chi_Minh' },
      ],
    },
  ],
});
const schedule = await doctor.createResource({
  resourceType: 'Schedule',
  active: true,
  actor: [{ reference: `Practitioner/${doctorProfile.id}` }],
  serviceType: [
    { extension: [{ url: ServiceTypeReferenceURI, valueReference: { reference: `HealthcareService/${service.id}` } }] },
  ],
});
ok(`project ${project.id}`);

const settings = await patient.get('booking/settings');
assert.deepEqual(settings, { confirmTimeoutMinutes: 1, minLeadMinutes: 0 });
ok('project booking settings are applied');

async function findTimes(client, hoursAhead) {
  const now = Date.now();
  const url = client.fhirUrl('Appointment', '$find');
  url.searchParams.set('start', new Date(now + 20 * 60_000).toISOString());
  url.searchParams.set('end', new Date(now + hoursAhead * 3_600_000).toISOString());
  url.searchParams.set('schedule', `Schedule/${schedule.id}`);
  url.searchParams.set('service-type-reference', `HealthcareService/${service.id}`);
  url.searchParams.set('_count', '200');
  const bundle = await client.get(url, { cache: 'no-cache' });
  return (bundle.entry ?? []).map((e) => new Date(e.resource.start).toISOString());
}

function book(start, reason) {
  return patient.post('booking', { scheduleId: schedule.id, serviceId: service.id, start, reason });
}

async function noticesFor(appointmentId, code) {
  const notices = await patient.get('booking/notifications', { cache: 'no-cache' });
  return notices.filter(
    (n) =>
      n.about?.some((a) => a.reference === `Appointment/${appointmentId}`) &&
      n.category?.[0]?.coding?.some((c) => c.system === BOOKING_SYSTEM && c.code === code)
  );
}

// --- 1. Auto-cancel ------------------------------------------------------------------------------
step('1. Unconfirmed request is cancelled automatically');
const times = await findTimes(patient, 48);
assert(times.length >= 6, 'Expected free times in the next 48 hours');
const expiring = await book(times.at(-1), 'Đau đầu');
assert.equal(expiring.status, 'pending');
ok(`booked ${times.at(-1)} → pending`);
assert(!(await findTimes(patient, 48)).includes(times.at(-1)), 'A pending request holds its slot');
ok('the slot is held while waiting');

const expired = await waitFor('the worker to cancel the request', async () => {
  const appointment = await patient.readResource('Appointment', expiring.id, { cache: 'no-cache' });
  return appointment.status === 'cancelled' ? appointment : undefined;
});
assert(expired.cancelationReason?.coding?.some((c) => c.system === BOOKING_SYSTEM && c.code === 'expired'));
ok('cancelled with reason "expired"');
assert((await findTimes(patient, 48)).includes(times.at(-1)), 'The slot is free again');
ok('the slot is free again');
assert.equal((await noticesFor(expiring.id, 'expired')).length, 1);
ok('the patient got one "expired" notice');
const [confirmTask] = await doctor.searchResources(
  'Task',
  { focus: `Appointment/${expiring.id}`, code: `${BOOKING_SYSTEM}|confirm-appointment` },
  { cache: 'no-cache' }
);
assert.equal(confirmTask?.status, 'cancelled');
ok("the doctor's confirm task is closed");
await assert.rejects(
  doctor.post(doctor.fhirUrl('Appointment', expiring.id, '$confirm')),
  /quá hạn xác nhận/,
  'A late confirm explains why it fails'
);
ok('a late confirm is refused with an explanation');

// --- 2. Doctor proposes other times -------------------------------------------------------------
step('2. Doctor proposes other times, patient picks one');
const requested = await book(times.at(-2), 'Tái khám');
const proposed = (await findTimes(doctor, 48)).filter((t) => t !== times.at(-2)).slice(-4, -2);
const task = await doctor.post(`booking/${requested.id}/propose`, {
  starts: proposed,
  reason: 'Bác sĩ có ca mổ vào giờ này',
});
assert.equal(task.status, 'requested');
const afterPropose = await doctor.readResource('Appointment', requested.id, { cache: 'no-cache' });
assert.equal(afterPropose.status, 'cancelled');
assert(afterPropose.cancelationReason?.coding?.some((c) => c.code === 'rescheduled'));
ok('the request is cancelled with reason "rescheduled"');
const proposals = await patient.get('booking/proposals', { cache: 'no-cache' });
assert(
  proposals.some((p) => p.id === task.id),
  'The patient sees the proposal'
);
assert.equal((await noticesFor(requested.id, 'proposal')).length, 1);
ok(`the patient sees ${proposed.length} proposed times and a notice`);
const chosen = await patient.post(`booking/proposals/${task.id}/accept`, { start: proposed[1] });
assert.equal(chosen.status, 'booked');
assert.equal(new Date(chosen.start).toISOString(), proposed[1]);
ok(`accepted ${proposed[1]} → booked without another confirmation`);
assert.equal((await patient.get('booking/proposals', { cache: 'no-cache' })).length, 0);
ok('the proposal is closed');

// --- 3. Reminder -------------------------------------------------------------------------------
step('3. Confirmed visit within 2 hours gets one reminder');
const [soon] = await findTimes(patient, 1.75);
assert(soon, 'Expected a free time within 2 hours');
const visit = await book(soon, 'Khám sớm');
await doctor.post(doctor.fhirUrl('Appointment', visit.id, '$confirm'));
ok(`booked and confirmed ${soon}`);
await waitFor('the worker to send a reminder', async () => (await noticesFor(visit.id, 'reminder')).length > 0);
const reminderTags = (await patient.readResource('Appointment', visit.id, { cache: 'no-cache' })).meta?.tag ?? [];
assert(reminderTags.some((t) => t.code === 'reminder-2h'));
ok('reminder sent (2h window)');
// Let the worker run again: it must not send a second reminder
await sleep(75_000);
assert.equal((await noticesFor(visit.id, 'reminder')).length, 1);
ok('exactly one reminder after another worker run');

console.log(`\nAll booking checks passed (project ${project.id}).`);
