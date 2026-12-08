// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, satisfiedAccessPolicy } from '@medplum/core';
import type { AccessPolicy, Communication, Patient, Project, Resource, Task } from '@medplum/fhirtypes';
import express from 'express';
import type { Response } from 'supertest';
import request from 'supertest';
import { initApp, shutdownApp } from '../app';
import { loadTestConfig } from '../config/loader';
import { buildAccessPolicy } from '../fhir/accesspolicy';
import type { SystemRepository } from '../fhir/repo';
import { getProjectSystemRepo } from '../fhir/repo';
import { addTestUser, createTestProject, withTestContext } from '../test.setup';
import { PRIMARY_DOCTOR_SYSTEM } from './rules';
import { setupPrimaryDoctorRules } from './setup';

type TestUser = Awaited<ReturnType<typeof addTestUser>>;

const app = express();

describe('Primary doctor', () => {
  let project: WithId<Project>;
  let systemRepo: SystemRepository;
  let patient: TestUser;
  let doctorA: TestUser;
  let doctorB: TestUser;
  let admin: TestUser;
  let legacyPatient: WithId<Patient>;
  let legacyThread: WithId<Communication>;

  beforeAll(async () => {
    const config = await loadTestConfig();
    await withTestContext(() => initApp(app, config));
  });

  afterAll(async () => {
    await shutdownApp();
  });

  beforeEach(() =>
    withTestContext(async () => {
      ({ project } = await createTestProject());
      systemRepo = await getProjectSystemRepo(project);
      const meta = { project: project.id };
      const doctorPolicy = await systemRepo.createResource<AccessPolicy>({
        resourceType: 'AccessPolicy',
        meta,
        resource: [{ resourceType: '*' }],
      });
      project = await systemRepo.updateResource<Project>({
        ...project,
        defaultAccessPolicies: [{ profileType: 'Practitioner', accessPolicy: createReference(doctorPolicy) }],
      });

      patient = await addTestUser(project, {
        resourceType: 'Patient',
        accessPolicy: {
          resourceType: 'AccessPolicy',
          compartment: { reference: '%patient' },
          resource: [
            { resourceType: 'Patient', criteria: 'Patient?_id=%patient.id' },
            { resourceType: 'Communication', criteria: 'Communication?sender=%patient' },
            { resourceType: 'Communication', criteria: 'Communication?recipient=%patient' },
            { resourceType: 'Task', criteria: 'Task?_compartment=%patient' },
          ],
        },
      });
      doctorA = await addTestUser(project);
      doctorB = await addTestUser(project);
      admin = await addTestUser(project);
      await systemRepo.updateResource({ ...admin.membership, admin: true, accessPolicy: undefined });

      legacyPatient = await systemRepo.createResource<Patient>({
        resourceType: 'Patient',
        meta,
        generalPractitioner: [{ reference: `Practitioner/${doctorA.profile.id}` }],
      });
      legacyThread = await systemRepo.createResource<Communication>({
        resourceType: 'Communication',
        meta,
        status: 'in-progress',
        subject: createReference(legacyPatient),
        recipient: [createReference(legacyPatient), { reference: `Practitioner/${doctorB.profile.id}` }],
      });
      await setupPrimaryDoctorRules(systemRepo, project.id);
    })
  );

  function post(user: TestUser, path: string, body: object): Promise<Response> {
    return request(app).post(path).auth(user.accessToken, { type: 'bearer' }).send(body);
  }

  function put(user: TestUser, resource: Resource): Promise<Response> {
    return request(app)
      .put(`/fhir/R4/${resource.resourceType}/${resource.id}`)
      .auth(user.accessToken, { type: 'bearer' })
      .send(resource);
  }

  async function get(user: TestUser, path: string): Promise<Response> {
    return request(app).get(path).auth(user.accessToken, { type: 'bearer' });
  }

  async function search<T extends Resource>(user: TestUser, query: string): Promise<T[]> {
    const res = await get(user, `/fhir/R4/${query}`);
    expect(res.status).toBe(200);
    return (res.body.entry ?? []).map((e: { resource: T }) => e.resource);
  }

  async function choose(doctor: TestUser): Promise<Communication> {
    expect((await post(patient, '/primary-doctor/choose', { doctorId: doctor.profile.id })).status).toBe(200);
    return getActiveThread(doctor);
  }

  async function getActiveThread(doctor: TestUser): Promise<Communication> {
    const threads = await search<Communication>(
      patient,
      `Communication?_tag=${PRIMARY_DOCTOR_SYSTEM}|${doctor.profile.id}&part-of:missing=true`
    );
    expect(threads).toHaveLength(1);
    return threads[0];
  }

  function message(thread: Communication, from: TestUser, to: TestUser): Communication {
    return {
      resourceType: 'Communication',
      status: 'in-progress',
      partOf: [{ reference: `Communication/${thread.id}` }],
      subject: createReference(patient.profile as WithId<Patient>),
      sender: { reference: `${from.profile.resourceType}/${from.profile.id}` },
      recipient: [{ reference: `${to.profile.resourceType}/${to.profile.id}` }],
      payload: [{ contentString: 'Hello' }],
    };
  }

  test('Setup archives old chats and starts one with the primary doctor', async () => {
    const chatsA = await search<Communication>(doctorA, `Communication?subject=Patient/${legacyPatient.id}`);
    expect(chatsA).toHaveLength(1);
    expect(chatsA[0].id).not.toBe(legacyThread.id);
    // Admins keep full access
    expect(await search(admin, `Communication?subject=Patient/${legacyPatient.id}`)).toHaveLength(2);
    expect(await search(doctorB, `Communication?subject=Patient/${legacyPatient.id}`)).toHaveLength(0);
  });

  test('New patient has no doctor, chooses one, and cannot change it directly', async () => {
    const status = await get(patient, '/primary-doctor');
    expect(status.status).toBe(200);
    expect(status.body).toEqual({});

    const doctorRef = { reference: `Practitioner/${doctorA.profile.id}` };
    const current = (await get(patient, `/fhir/R4/Patient/${patient.profile.id}`)).body as Patient;
    expect((await put(patient, { ...current, generalPractitioner: [doctorRef] })).status).toBe(400);
    expect(
      (await post(admin, '/fhir/R4/Patient', { resourceType: 'Patient', generalPractitioner: [doctorRef] })).status
    ).toBe(400);

    await choose(doctorA);
    expect((await post(patient, '/primary-doctor/choose', { doctorId: doctorB.profile.id })).status).toBe(400);

    const updated = (await get(patient, `/fhir/R4/Patient/${patient.profile.id}`)).body as Patient;
    expect(updated.generalPractitioner?.[0]?.reference).toBe(doctorRef.reference);
    expect((await put(patient, { ...updated, generalPractitioner: undefined })).status).toBe(400);
    expect((await put(admin, { ...updated, generalPractitioner: undefined })).status).toBe(400);
    expect((await put(patient, { ...updated, gender: 'male' })).status).toBe(200);
  });

  test('Only the patient and the primary doctor can chat', async () => {
    const thread = await choose(doctorA);

    const sent = await post(patient, '/fhir/R4/Communication', message(thread, patient, doctorA));
    expect(sent.status).toBe(201);
    expect((await post(doctorA, '/fhir/R4/Communication', message(thread, doctorA, patient))).status).toBe(201);
    expect((await post(patient, '/fhir/R4/Communication', message(thread, patient, doctorB))).status).toBe(400);
    expect((await post(doctorB, '/fhir/R4/Communication', message(thread, doctorB, patient))).status).toBe(400);
    expect((await post(admin, '/fhir/R4/Communication', message(thread, doctorA, patient))).status).toBe(400);
    // Not even outside the thread
    const newThread = { ...message(thread, patient, doctorB), partOf: undefined };
    expect((await post(patient, '/fhir/R4/Communication', newThread)).status).toBe(400);

    // Marking as received works, changing or deleting does not
    const received = { ...sent.body, status: 'completed', received: new Date().toISOString() };
    const receivedResult = await put(doctorA, received);
    expect(receivedResult.status).toBe(200);
    expect((await put(doctorA, { ...received, payload: [{ contentString: 'x' }] })).status).toBe(400);
    expect((await put(patient, { ...received, recipient: undefined })).status).toBe(400);
    const deleted = await request(app)
      .delete(`/fhir/R4/Communication/${sent.body.id}`)
      .auth(patient.accessToken, { type: 'bearer' });
    expect(deleted.status).toBe(400);

    // Clients cannot set the tags
    const tagged = { ...received, meta: { tag: [{ system: PRIMARY_DOCTOR_SYSTEM, code: doctorB.profile.id }] } };
    await put(doctorA, tagged);
    expect((await get(doctorB, `/fhir/R4/Communication/${sent.body.id}`)).status).toBe(404);
    expect((await get(doctorB, `/fhir/R4/Communication/${sent.body.id}/_history`)).status).not.toBe(200);
    expect(await search(doctorB, 'Communication')).toHaveLength(0);
    expect((await search(doctorA, `Communication?part-of=Communication/${thread.id}`)).length).toBe(2);

    // In-memory evaluation, used by WebSocket subscriptions
    const stored = await systemRepo.readResource<Communication>('Communication', sent.body.id);
    const policyFor = (u: TestUser): Promise<AccessPolicy> => withTestContext(() => buildAccessPolicy(u.membership));
    expect(satisfiedAccessPolicy(stored, 'read', await policyFor(doctorA))).toBeDefined();
    expect(satisfiedAccessPolicy(stored, 'read', await policyFor(doctorB))).toBeUndefined();
  });

  test('Communications that are not patient chats still work', async () => {
    const note = await post(doctorA, '/fhir/R4/Communication', {
      resourceType: 'Communication',
      status: 'completed',
      subject: { reference: `Patient/${patient.profile.id}` },
      sender: { reference: `Practitioner/${doctorA.profile.id}` },
      payload: [{ contentString: 'Note' }],
    });
    expect(note.status).toBe(201);
    expect((await get(doctorB, `/fhir/R4/Communication/${note.body.id}`)).status).toBe(200);
    const toPatient = { ...note.body, recipient: [{ reference: `Patient/${patient.profile.id}` }] };
    expect((await put(doctorA, toPatient)).status).toBe(400);
  });

  test('Change request', async () => {
    const oldThread = await choose(doctorA);
    const oldMessage = await post(doctorA, '/fhir/R4/Communication', message(oldThread, doctorA, patient));
    const body = { doctorId: doctorB.profile.id, reason: 'Closer to home' };

    expect((await post(patient, '/primary-doctor/requests', { ...body, reason: ' ' })).status).toBe(400);
    expect((await post(patient, '/primary-doctor/requests', { ...body, doctorId: doctorA.profile.id })).status).toBe(
      400
    );
    const first = await post(patient, '/primary-doctor/requests', body);
    expect(first.status).toBe(200);
    expect((await post(patient, '/primary-doctor/requests', body)).status).toBe(400);

    // Only admins decide, and only through the endpoint
    const decide = `/primary-doctor/requests/${first.body.id}/decide`;
    expect((await post(patient, decide, { accept: true })).status).toBe(403);
    expect((await post(doctorB, decide, { accept: true })).status).toBe(403);
    expect((await put(patient, { ...first.body, status: 'completed' })).status).toBe(400);
    expect(await search<Task>(doctorA, 'Task')).toHaveLength(0);
    expect(await search<Task>(admin, 'Task?status=requested')).toHaveLength(1);

    // Deny
    expect((await post(admin, decide, { accept: false })).status).toBe(200);
    expect((await post(admin, decide, { accept: true })).status).toBe(400);
    const denied = (await get(patient, '/primary-doctor')).body;
    expect(denied.request.status).toBe('rejected');
    expect(denied.doctor.reference).toBe(`Practitioner/${doctorA.profile.id}`);

    // Accept
    const second = await post(patient, '/primary-doctor/requests', body);
    expect(second.status).toBe(200);
    expect((await post(admin, `/primary-doctor/requests/${second.body.id}/decide`, { accept: true })).status).toBe(200);
    expect((await get(patient, '/primary-doctor')).body.doctor.reference).toBe(`Practitioner/${doctorB.profile.id}`);

    // The old chat is kept for the patient, but locked
    expect((await get(patient, `/fhir/R4/Communication/${oldMessage.body.id}`)).status).toBe(200);
    expect((await post(patient, '/fhir/R4/Communication', message(oldThread, patient, doctorA))).status).toBe(400);
    expect((await post(patient, '/fhir/R4/Communication', message(oldThread, patient, doctorB))).status).toBe(400);
    expect((await post(doctorA, '/fhir/R4/Communication', message(oldThread, doctorA, patient))).status).toBe(400);
    expect((await get(doctorA, `/fhir/R4/Communication/${oldMessage.body.id}`)).status).toBe(404);
    expect((await put(patient, { ...oldMessage.body, status: 'completed' })).status).toBe(200);

    // The new doctor only gets the new chat
    const newThread = await getActiveThread(doctorB);
    expect(newThread.id).not.toBe(oldThread.id);
    expect((await post(patient, '/fhir/R4/Communication', message(newThread, patient, doctorB))).status).toBe(201);
    expect(await search(doctorB, `Communication?subject=Patient/${patient.profile.id}`)).toHaveLength(2);
  });

  test('Admins cannot decide for another project', async () => {
    await choose(doctorA);
    const body = { doctorId: doctorB.profile.id, reason: 'Test' };
    const changeRequest = await post(patient, '/primary-doctor/requests', body);
    const { accessToken } = await withTestContext(() =>
      createTestProject({ withAccessToken: true, membership: { admin: true } })
    );
    const res = await request(app)
      .post(`/primary-doctor/requests/${changeRequest.body.id}/decide`)
      .auth(accessToken, { type: 'bearer' })
      .send({ accept: true });
    expect(res.status).toBe(400);
  });
});
