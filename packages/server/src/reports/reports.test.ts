// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference } from '@medplum/core';
import type { Appointment, Patient, Project } from '@medplum/fhirtypes';
import express from 'express';
import JSZip from 'jszip';
import request from 'supertest';
import { initApp, shutdownApp } from '../app';
import { loadTestConfig } from '../config/loader';
import type { SystemRepository } from '../fhir/repo';
import { getProjectSystemRepo } from '../fhir/repo';
import { addTestUser, createTestProject, withTestContext } from '../test.setup';
import type { ActivityEntry } from './activity';
import { columnName } from './xlsx';

type TestUser = Awaited<ReturnType<typeof addTestUser>>;

const app = express();

describe('Reports', () => {
  let project: WithId<Project>;
  let systemRepo: SystemRepository;
  let admin: TestUser;
  let doctor: TestUser;
  let patient: WithId<Patient>;
  let noshowLater: WithId<Appointment>;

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
      admin = await addTestUser(project);
      await systemRepo.updateResource({ ...admin.membership, admin: true });
      doctor = await addTestUser(project);
      patient = await systemRepo.createResource<Patient>({
        resourceType: 'Patient',
        meta: { project: project.id },
        name: [{ given: ['Lan'], family: 'Nguyễn' }],
      });

      const doctorRef = { reference: `Practitioner/${doctor.profile.id}`, display: 'Hà Trần' };
      const visit = (start: string, status: Appointment['status'], service: string): Promise<WithId<Appointment>> =>
        systemRepo.createResource<Appointment>({
          resourceType: 'Appointment',
          meta: { project: project.id },
          status,
          start,
          end: start,
          serviceType: [{ text: service }],
          participant: [
            { actor: doctorRef, status: 'accepted' },
            { actor: createReference(patient), status: 'accepted' },
          ],
        });
      // 1 Oct 2026 00:30 in Vietnam is still 30 Sep in UTC: it counts in October
      await visit('2026-09-30T17:30:00Z', 'fulfilled', 'Khám tổng quát');
      await visit('2026-10-05T02:00:00Z', 'fulfilled', 'Khám tổng quát');
      await visit('2026-10-06T02:00:00Z', 'noshow', 'Tái khám');
      await visit('2026-11-02T02:00:00Z', 'fulfilled', 'Tái khám');
      await visit('2026-11-03T02:00:00Z', 'cancelled', 'Tái khám');
      noshowLater = await visit('2026-11-04T02:00:00Z', 'booked', 'Tái khám');
      // Not yet started: not counted
      await visit('2099-01-01T02:00:00Z', 'booked', 'Tái khám');
    })
  );

  test('Only admins can read reports', async () => {
    const res = await request(app).get('/reports/visits').auth(doctor.accessToken, { type: 'bearer' });
    expect(res.status).toBe(403);
  });

  test('Counts visits by doctor, service and month', async () => {
    const res = await request(app).get('/reports/visits').auth(admin.accessToken, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.total).toMatchObject({ fulfilled: 3, noshow: 1, cancelled: 1, unmarked: 1, noshowRate: 0.25 });
    expect(res.body.byDoctor).toEqual([expect.objectContaining({ doctor: 'Hà Trần', fulfilled: 3, noshow: 1 })]);
    expect(res.body.byService).toEqual([
      expect.objectContaining({ service: 'Khám tổng quát', fulfilled: 2, noshow: 0, noshowRate: 0 }),
      expect.objectContaining({ service: 'Tái khám', fulfilled: 1, noshow: 1, noshowRate: 0.5 }),
    ]);
    expect(res.body.byMonth.map((m: { month: string; fulfilled: number }) => [m.month, m.fulfilled])).toEqual([
      ['2026-10', 2],
      ['2026-11', 1],
    ]);

    const october = await request(app)
      .get('/reports/visits?from=2026-10-01&to=2026-10-31')
      .auth(admin.accessToken, { type: 'bearer' });
    expect(october.body.total).toMatchObject({ fulfilled: 2, noshow: 1, cancelled: 0 });

    const bad = await request(app).get('/reports/visits?from=1/10/2026').auth(admin.accessToken, { type: 'bearer' });
    expect(bad.status).toBe(400);
  });

  test('Exports the report as an Excel workbook', async () => {
    const res = await request(app)
      .get('/reports/visits.xlsx')
      .auth(admin.accessToken, { type: 'bearer' })
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    const zip = await JSZip.loadAsync(res.body as Buffer);
    const workbook = await zip.file('xl/workbook.xml')?.async('string');
    expect(workbook).toContain('name="Theo bác sĩ"');
    expect(workbook).toContain('name="Theo dịch vụ"');
    expect(workbook).toContain('name="Theo tháng"');
    const byDoctor = await zip.file('xl/worksheets/sheet2.xml')?.async('string');
    expect(byDoctor).toContain('<t xml:space="preserve">Hà Trần</t>');
    // The no-show rate, 1 of 4, as a percentage cell
    expect(byDoctor).toContain('<c r="G2" s="2"><v>0.25</v></c>');
  });

  test('Tells who did what, in Vietnamese', async () => {
    const put = (body: object): Promise<request.Response> =>
      request(app)
        .put(`/fhir/R4/${(body as { resourceType: string }).resourceType}/${(body as { id: string }).id}`)
        .auth(doctor.accessToken, { type: 'bearer' })
        .send(body);
    expect((await put({ ...noshowLater, status: 'noshow' })).status).toBe(200);
    expect((await put({ ...patient, telecom: [{ system: 'phone', value: '0901234567' }] })).status).toBe(200);

    const res = await request(app).get('/reports/activity').auth(admin.accessToken, { type: 'bearer' });
    expect(res.status).toBe(200);
    const entries = res.body.entries as ActivityEntry[];
    // What the system wrote by itself, here the test data, is not anyone's action
    expect(entries.map((e) => [e.actor, e.kind, e.text])).toEqual([
      ['Bob Jones', 'edit', 'đã sửa hồ sơ bệnh nhân Lan Nguyễn (số điện thoại/email)'],
      [
        'Bob Jones',
        'edit',
        'đã ghi nhận bệnh nhân không đến lịch hẹn "Tái khám" của Lan Nguyễn với BS Bob Jones lúc 09:00 04/11/2026',
      ],
    ]);

    const cancels = await request(app).get('/reports/activity?kind=cancel').auth(admin.accessToken, { type: 'bearer' });
    expect(cancels.body.entries).toEqual([]);
  });

  test('Column names', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });
});
