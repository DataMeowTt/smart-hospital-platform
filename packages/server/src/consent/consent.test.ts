// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { Operator } from '@medplum/core';
import type { Consent, Project } from '@medplum/fhirtypes';
import express from 'express';
import type { Response } from 'supertest';
import request from 'supertest';
import { initApp, shutdownApp } from '../app';
import { loadTestConfig } from '../config/loader';
import type { SystemRepository } from '../fhir/repo';
import { getProjectSystemRepo } from '../fhir/repo';
import { addTestUser, createTestProject, withTestContext } from '../test.setup';
import { CONSENT_SYSTEM, CONSENT_TERMS, CONSENT_VERSION } from './constants';

type TestUser = Awaited<ReturnType<typeof addTestUser>>;

describe('Consent', () => {
  const app = express();
  let project: WithId<Project>;
  let systemRepo: SystemRepository;
  let patient: TestUser;
  let otherPatient: TestUser;
  let doctor: TestUser;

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
      patient = await addTestUser(project, { resourceType: 'Patient' });
      otherPatient = await addTestUser(project, { resourceType: 'Patient' });
      doctor = await addTestUser(project);
    })
  );

  function post(user: TestUser, body: object): Promise<Response> {
    return request(app).post('/consent').auth(user.accessToken, { type: 'bearer' }).send(body);
  }

  function get(user: TestUser): Promise<Response> {
    return request(app).get('/consent').auth(user.accessToken, { type: 'bearer' });
  }

  function decisions(res: Response): Record<string, boolean> {
    return Object.fromEntries(
      (res.body.decisions as { purpose: string; granted: boolean }[]).map((d) => [d.purpose, d.granted])
    );
  }

  async function consents(user: TestUser, purpose: string): Promise<WithId<Consent>[]> {
    return systemRepo.searchResources<Consent>({
      resourceType: 'Consent',
      filters: [
        { code: 'patient', operator: Operator.EQUALS, value: `Patient/${user.profile.id}` },
        { code: 'category', operator: Operator.EQUALS, value: `${CONSENT_SYSTEM}|${purpose}` },
      ],
    });
  }

  test('The terms are public and versioned', async () => {
    const res = await request(app).get('/consent/terms');
    expect(res.status).toBe(200);
    expect(res.body.version).toBe(CONSENT_VERSION);
    expect(res.body.terms.map((t: { purpose: string; required: boolean }) => [t.purpose, t.required])).toStrictEqual([
      ['treatment', true],
      ['ai-assistant', false],
    ]);
  });

  test('Nothing is granted until the patient chooses', async () => {
    const res = await get(patient);
    expect(res.status).toBe(200);
    expect(decisions(res)).toStrictEqual({ treatment: false, 'ai-assistant': false });
  });

  test('The patient agrees to treatment and turns down the AI assistant', async () => {
    const res = await post(patient, { version: CONSENT_VERSION, choices: { treatment: true, 'ai-assistant': false } });
    expect(res.status).toBe(200);
    expect(decisions(res)).toStrictEqual({ treatment: true, 'ai-assistant': false });
    expect(decisions(await get(patient))).toStrictEqual({ treatment: true, 'ai-assistant': false });
    expect(decisions(await get(otherPatient))).toStrictEqual({ treatment: false, 'ai-assistant': false });

    const [treatment] = await consents(patient, 'treatment');
    expect(treatment).toMatchObject({
      status: 'active',
      patient: { reference: `Patient/${patient.profile.id}` },
      performer: [{ reference: `Patient/${patient.profile.id}` }],
      provision: { type: 'permit', purpose: [{ code: 'TREAT' }] },
      meta: { project: project.id },
    });
    // The record keeps the exact wording the patient agreed to
    const wording = Buffer.from(treatment.sourceAttachment?.data as string, 'base64').toString('utf8');
    expect(wording).toBe(CONSENT_TERMS[0].text);
    expect(treatment.sourceAttachment?.title).toContain(CONSENT_VERSION);

    const [ai] = await consents(patient, 'ai-assistant');
    expect(ai.provision?.type).toBe('deny');
  });

  test('Changing a choice updates the same record and keeps its history', async () => {
    await post(patient, { version: CONSENT_VERSION, choices: { treatment: true, 'ai-assistant': false } });
    const later = await post(patient, { version: CONSENT_VERSION, choices: { 'ai-assistant': true } });
    expect(later.status).toBe(200);
    expect(decisions(later)).toStrictEqual({ treatment: true, 'ai-assistant': true });

    const ai = await consents(patient, 'ai-assistant');
    expect(ai).toHaveLength(1);
    expect(ai[0].provision?.type).toBe('permit');
    const history = (await systemRepo.readHistory<Consent>('Consent', ai[0].id));
    expect(history.entry?.map((e) => e.resource?.provision?.type)).toStrictEqual(['permit', 'deny']);
  });

  test('Rules', async () => {
    const ok = { version: CONSENT_VERSION, choices: { treatment: true } };
    // Only patients choose for themselves
    expect((await post(doctor, ok)).status).toBe(403);
    expect((await get(doctor)).status).toBe(403);
    expect((await request(app).post('/consent').send(ok)).status).toBe(401);
    // Treatment consent is required
    expect((await post(patient, { version: CONSENT_VERSION, choices: { 'ai-assistant': true } })).status).toBe(400);
    expect((await post(patient, { version: CONSENT_VERSION, choices: { treatment: false } })).status).toBe(400);
    // Agreeing to wording the patient did not see is refused
    const stale = await post(patient, { version: '2000-01-01', choices: { treatment: true } });
    expect(stale.status).toBe(400);
    expect(stale.body.issue[0].details.text).toContain('cập nhật');
    // Unknown purposes and values
    expect((await post(patient, { version: CONSENT_VERSION, choices: { marketing: true } })).status).toBe(400);
    expect((await post(patient, { version: CONSENT_VERSION, choices: { treatment: 'yes' } })).status).toBe(400);
    expect((await post(patient, { version: CONSENT_VERSION, choices: {} })).status).toBe(400);
    expect((await post(patient, { version: CONSENT_VERSION })).status).toBe(400);
    expect(await consents(patient, 'treatment')).toHaveLength(0);

    // Once given, treatment consent is withdrawn through the clinic, not the app
    expect((await post(patient, ok)).status).toBe(200);
    const withdraw = await post(patient, { version: CONSENT_VERSION, choices: { treatment: false } });
    expect(withdraw.status).toBe(400);
    expect(withdraw.body.issue[0].details.text).toContain('liên hệ cơ sở y tế');
  });
});
