// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, SchedulingParametersURI, toServiceTypeCodeableConcepts } from '@medplum/core';
import type { Appointment, Bundle, HealthcareService, Practitioner, Schedule, Slot, Task } from '@medplum/fhirtypes';
import express from 'express';
import type { Response } from 'supertest';
import request from 'supertest';
import { initApp, shutdownApp } from '../app';
import { loadTestConfig } from '../config/loader';
import { getProjectSystemRepo } from '../fhir/repo';
import { addTestUser, createTestProject, withTestContext } from '../test.setup';
import { PATIENT_BOOKING_POLICY } from './policy';

type TestUser = Awaited<ReturnType<typeof addTestUser>>;

const DAY = 24 * 3600 * 1000;
const app = express();

describe('Booking', () => {
  let patient: TestUser;
  let otherPatient: TestUser;
  let doctor: TestUser;
  let service: WithId<HealthcareService>;
  let otherService: WithId<HealthcareService>;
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
      const { project } = await createTestProject();
      const systemRepo = await getProjectSystemRepo(project);
      const meta = { project: project.id };
      const addPatient = (): Promise<TestUser> =>
        addTestUser(project, {
          resourceType: 'Patient',
          accessPolicy: {
            resourceType: 'AccessPolicy',
            compartment: { reference: '%patient' },
            resource: [{ resourceType: 'Practitioner', readonly: true }, ...PATIENT_BOOKING_POLICY],
          },
        });
      patient = await addPatient();
      otherPatient = await addPatient();
      doctor = await addTestUser(project);
      const createService = (name: string): Promise<WithId<HealthcareService>> =>
        systemRepo.createResource<HealthcareService>({
          resourceType: 'HealthcareService',
          meta,
          name,
          availableTime: [
            {
              daysOfWeek: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
              availableStartTime: '08:00:00',
              availableEndTime: '17:00:00',
            },
          ],
          extension: [
            {
              url: SchedulingParametersURI,
              extension: [
                { url: 'duration', valueDuration: { value: 30, unit: 'min' } },
                { url: 'alignmentInterval', valueDuration: { value: 30, unit: 'min' } },
                { url: 'timezone', valueCode: 'Asia/Ho_Chi_Minh' },
              ],
            },
          ],
        });
      service = await createService('Checkup');
      otherService = await createService('Other');
      schedule = await systemRepo.createResource<Schedule>({
        resourceType: 'Schedule',
        meta,
        active: true,
        actor: [createReference(doctor.profile as WithId<Practitioner>)],
        serviceType: toServiceTypeCodeableConcepts(service),
      });
    })
  );

  async function post(user: TestUser, path: string, body: object = {}): Promise<Response> {
    return request(app).post(path).auth(user.accessToken, { type: 'bearer' }).send(body);
  }

  async function get(user: TestUser, path: string): Promise<Response> {
    return request(app).get(path).auth(user.accessToken, { type: 'bearer' });
  }

  async function findTimes(user: TestUser): Promise<string[]> {
    const query = new URLSearchParams({
      start: new Date(Date.now() + DAY).toISOString(),
      end: new Date(Date.now() + 3 * DAY).toISOString(),
      schedule: `Schedule/${schedule.id}`,
      'service-type-reference': `HealthcareService/${service.id}`,
      _count: '100',
    });
    const res = await get(user, `/fhir/R4/Appointment/$find?${query}`);
    expect(res.status).toBe(200);
    return (res.body as Bundle<Appointment>).entry?.map((e) => e.resource?.start as string) ?? [];
  }

  function book(user: TestUser, start: string, changes?: object): Promise<Response> {
    const body = { scheduleId: schedule.id, serviceId: service.id, start, reason: 'Headache', ...changes };
    return post(user, '/booking', body);
  }

  test('Book, confirm and cancel', async () => {
    const [time, nextTime] = await findTimes(patient);
    const booked = await book(patient, time);
    expect(booked.status).toBe(201);
    expect(booked.body).toMatchObject({ status: 'pending', start: time, reasonCode: [{ text: 'Headache' }] });

    // The time is taken for everyone, and other patients cannot see whose it is
    expect(await findTimes(otherPatient)).not.toContain(time);
    const taken = await book(otherPatient, time);
    expect(taken.status).toBe(400);
    expect(taken.body.issue[0].details.text).toContain('không còn trống');
    expect((await book(otherPatient, nextTime)).status).toBe(201);
    expect((await get(otherPatient, `/fhir/R4/Appointment/${booked.body.id}`)).status).toBe(404);

    expect((await post(doctor, `/fhir/R4/Appointment/${booked.body.id}/$confirm`)).status).toBe(200);
    expect((await get(patient, `/fhir/R4/Appointment/${booked.body.id}`)).body.status).toBe('booked');

    const cancel = `/booking/${booked.body.id}/cancel`;
    expect((await post(otherPatient, cancel)).status).toBe(403);
    expect((await post(doctor, cancel)).status).toBe(403);
    const cancelled = await post(patient, cancel);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect((await post(patient, cancel)).status).toBe(400);
    expect(await findTimes(otherPatient)).toContain(time);
  });

  test('Doctor gets a task that closes with the appointment', async () => {
    const getTask = async (appointmentId: string): Promise<Task | undefined> => {
      const owner = `Practitioner/${doctor.profile.id}`;
      const res = await get(doctor, `/fhir/R4/Task?owner=${owner}&focus=Appointment/${appointmentId}`);
      expect(res.body.entry).toHaveLength(1);
      return (res.body as Bundle<Task>).entry?.[0].resource;
    };
    const [time, nextTime] = await findTimes(patient);

    const { body: first } = await book(patient, time);
    expect(await getTask(first.id)).toMatchObject({
      status: 'requested',
      for: { reference: `Patient/${patient.profile.id}` },
      restriction: { period: { end: time } },
    });
    expect((await post(doctor, `/fhir/R4/Appointment/${first.id}/$confirm`)).status).toBe(200);
    expect((await getTask(first.id))?.status).toBe('completed');
    expect((await post(patient, `/booking/${first.id}/cancel`)).status).toBe(200);
    expect((await getTask(first.id))?.status).toBe('completed');

    const { body: second } = await book(patient, nextTime);
    expect((await post(patient, `/booking/${second.id}/cancel`)).status).toBe(200);
    expect((await getTask(second.id))?.status).toBe('cancelled');
  });

  test('Two patients cannot get the same time', async () => {
    const [time] = await findTimes(patient);
    const results = await Promise.all([book(patient, time), book(otherPatient, time)]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  });

  test('Rejects invalid bookings', async () => {
    const [time] = await findTimes(patient);
    const outsideHours = new Date(Date.now() + 3 * DAY);
    outsideHours.setUTCHours(20, 0, 0, 0);
    expect((await book(patient, '2020-01-01T03:00:00Z')).status).toBe(400);
    expect((await book(patient, 'x')).status).toBe(400);
    expect((await book(patient, outsideHours.toISOString())).status).toBe(400);
    expect((await book(patient, time, { reason: ' ' })).status).toBe(400);
    expect((await book(patient, time, { serviceId: otherService.id })).status).toBe(400);
    expect((await book(doctor, time)).status).toBe(403);
  });

  test('Limits pending appointments', async () => {
    const times = await findTimes(patient);
    for (const time of times.slice(0, 3)) {
      expect((await book(patient, time)).status).toBe(201);
    }
    expect((await book(patient, times[3])).status).toBe(400);
  });

  test('Patients cannot write directly', async () => {
    const [time] = await findTimes(patient);
    const { body: appointment } = await book(patient, time);
    const slot: Slot = {
      resourceType: 'Slot',
      schedule: createReference(schedule),
      status: 'busy',
      start: time,
      end: time,
    };
    expect((await post(patient, '/fhir/R4/Slot', slot)).status).toBe(403);
    expect((await post(patient, `/fhir/R4/Appointment/${appointment.id}/$confirm`)).status).toBe(403);
    const slotPath = `/fhir/R4/${appointment.slot[0].reference}`;
    expect((await request(app).delete(slotPath).auth(patient.accessToken, { type: 'bearer' })).status).toBe(403);
    expect((await get(patient, `/fhir/R4/Appointment/${appointment.id}`)).body.status).toBe('pending');
  });
});
