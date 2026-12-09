// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import type { Project, Schedule, Slot } from '@medplum/fhirtypes';
import express from 'express';
import request from 'supertest';
import { initApp, shutdownApp } from '../app';
import { loadTestConfig } from '../config/loader';
import type { SystemRepository } from '../fhir/repo';
import { getProjectSystemRepo } from '../fhir/repo';
import { createTestProject, withTestContext } from '../test.setup';
import { PAST_PERSONAL_TIME_MESSAGE } from './personalTime';

const app = express();
const HOUR = 3600_000;

describe('Personal time', () => {
  let project: WithId<Project>;
  let accessToken: string;
  let systemRepo: SystemRepository;
  let schedule: WithId<Schedule>;

  beforeAll(async () => {
    const config = await loadTestConfig();
    await withTestContext(() => initApp(app, config));
  });

  afterAll(async () => {
    await shutdownApp();
  });

  beforeEach(() =>
    withTestContext(async () => {
      ({ project, accessToken } = await createTestProject({ withAccessToken: true, membership: { admin: true } }));
      systemRepo = await getProjectSystemRepo(project);
      schedule = await systemRepo.createResource<Schedule>({
        resourceType: 'Schedule',
        meta: { project: project.id },
        actor: [{ reference: 'Practitioner/doctor' }],
      });
    })
  );

  function slot(startMs: number, endMs: number, comment = 'Họp khoa'): Slot {
    return {
      resourceType: 'Slot',
      schedule: { reference: `Schedule/${schedule.id}` },
      status: 'busy-unavailable',
      start: new Date(startMs).toISOString(),
      end: new Date(endMs).toISOString(),
      comment,
    };
  }

  function write(body: Slot): request.Test {
    const req = body.id ? request(app).put(`/fhir/R4/Slot/${body.id}`) : request(app).post('/fhir/R4/Slot');
    return req
      .set('Authorization', 'Bearer ' + accessToken)
      .set('Content-Type', 'application/fhir+json')
      .send(body);
  }

  test('refuses time that has passed', async () => {
    const now = Date.now();
    const res = await write(slot(now - 30 * HOUR, now - 29 * HOUR));
    expect(res.status).toBe(400);
    expect(res.body.issue[0].details.text).toBe(PAST_PERSONAL_TIME_MESSAGE);

    const yesterday = await write(slot(now - 30 * HOUR, now + HOUR));
    expect(yesterday.status).toBe(400);
  });

  test('allows future time and keeps time under way editable', async () => {
    const now = Date.now();
    const future = await write(slot(now + HOUR, now + 2 * HOUR));
    expect(future.status).toBe(201);

    // Created by the system, as if it had been added earlier and is now under way
    const underway = await withTestContext(() =>
      systemRepo.createResource<Slot>({ ...slot(now - 10 * 60_000, now + HOUR), meta: { project: project.id } })
    );
    const extended = await write({ ...underway, end: new Date(now + 2 * HOUR).toISOString() });
    expect(extended.status).toBe(200);

    const renamed = await write({ ...underway, comment: 'Hội chẩn' });
    expect(renamed.status).toBe(200);

    const moved = await write({ ...underway, start: new Date(now - 48 * HOUR).toISOString() });
    expect(moved.status).toBe(400);

    const ended = await withTestContext(() =>
      systemRepo.createResource<Slot>({
        ...slot(now - 3 * 24 * HOUR, now - 2 * 24 * HOUR),
        meta: { project: project.id },
      })
    );
    const deleted = await request(app)
      .delete(`/fhir/R4/Slot/${ended.id}`)
      .set('Authorization', 'Bearer ' + accessToken);
    expect(deleted.status).toBe(200);
  });
});
