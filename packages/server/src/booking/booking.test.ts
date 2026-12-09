// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, Operator, SchedulingParametersURI, toServiceTypeCodeableConcepts } from '@medplum/core';
import type {
  Appointment,
  AuditEvent,
  Bundle,
  Communication,
  HealthcareService,
  Practitioner,
  Project,
  Schedule,
  Slot,
  Task,
} from '@medplum/fhirtypes';
import express from 'express';
import type { Response } from 'supertest';
import request from 'supertest';
import { vi } from 'vitest';
import { initApp, shutdownApp } from '../app';
import { loadTestConfig } from '../config/loader';
import { sendEmail } from '../email/email';
import type { SystemRepository } from '../fhir/repo';
import { getProjectSystemRepo } from '../fhir/repo';
import { addTestUser, createTestProject, withTestContext } from '../test.setup';
import { BOOKING_SCHEDULER_ID, execBookingJob, getBookingQueue } from '../workers/booking';
import { BOOKING_SYSTEM, EXPIRES_AT_URL, getBookingSettings, getExpiresAt } from './constants';
import type { BookingMaintenanceResult } from './maintenance';
import { getDueReminder, runBookingMaintenance } from './maintenance';
import { PATIENT_BOOKING_POLICY } from './policy';

vi.mock('../email/email', () => ({ sendEmail: vi.fn(async () => undefined) }));

type TestUser = Awaited<ReturnType<typeof addTestUser>>;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const app = express();
const CANCEL_BODY = { reasonCode: 'schedule-conflict' };

describe('Booking', () => {
  let project: WithId<Project>;
  let systemRepo: SystemRepository;
  let patient: TestUser;
  let otherPatient: TestUser;
  let doctor: TestUser;
  let otherDoctor: TestUser;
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
      vi.mocked(sendEmail).mockClear();
      ({ project } = await createTestProject());
      systemRepo = await getProjectSystemRepo(project);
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
      otherDoctor = await addTestUser(project);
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

  function confirm(id: string): Promise<Response> {
    return post(doctor, `/fhir/R4/Appointment/${id}/$confirm`);
  }

  function maintain(now: Date): Promise<BookingMaintenanceResult> {
    return withTestContext(() => runBookingMaintenance(systemRepo, now));
  }

  function later(ms: number): Date {
    return new Date(Date.now() + ms);
  }

  function readAppointment(id: string): Promise<WithId<Appointment>> {
    return systemRepo.readResource<Appointment>('Appointment', id);
  }

  async function getConfirmTask(appointmentId: string): Promise<WithId<Task>> {
    const tasks = await systemRepo.searchResources<Task>({
      resourceType: 'Task',
      filters: [
        { code: 'focus', operator: Operator.EQUALS, value: `Appointment/${appointmentId}` },
        { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|confirm-appointment` },
      ],
    });
    expect(tasks).toHaveLength(1);
    return tasks[0];
  }

  async function notices(user: TestUser, code: string, appointmentId?: string): Promise<Communication[]> {
    const res = await get(user, '/booking/notifications');
    expect(res.status).toBe(200);
    return (res.body as Communication[]).filter(
      (c) =>
        c.category?.[0]?.coding?.[0]?.code === code &&
        (!appointmentId || c.about?.[0]?.reference === `Appointment/${appointmentId}`)
    );
  }

  async function setSettings(settings: Record<string, number>): Promise<void> {
    project = await systemRepo.updateResource<Project>({
      ...(await systemRepo.readResource<Project>('Project', project.id)),
      setting: Object.entries(settings).map(([name, valueInteger]) => ({ name, valueInteger })),
    });
  }

  describe('Requests', () => {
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

      expect((await confirm(booked.body.id)).status).toBe(200);
      expect((await get(patient, `/fhir/R4/Appointment/${booked.body.id}`)).body.status).toBe('booked');

      const cancel = `/booking/${booked.body.id}/cancel`;
      expect((await post(otherPatient, cancel, CANCEL_BODY)).status).toBe(403);
      expect((await post(doctor, cancel, CANCEL_BODY)).status).toBe(403);
      const cancelled = await post(patient, cancel, CANCEL_BODY);
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.status).toBe('cancelled');
      expect(cancelled.body.cancelationReason.coding[0]).toMatchObject({
        system: BOOKING_SYSTEM,
        code: 'patient-cancelled',
      });
      expect((await post(patient, cancel, CANCEL_BODY)).status).toBe(400);
      expect(await findTimes(otherPatient)).toContain(time);
    });

    test('Doctor gets a task, due when the booking expires, that closes with the appointment', async () => {
      const getTask = async (appointmentId: string): Promise<Task | undefined> => {
        const owner = `Practitioner/${doctor.profile.id}`;
        const res = await get(doctor, `/fhir/R4/Task?owner=${owner}&focus=Appointment/${appointmentId}`);
        expect(res.body.entry).toHaveLength(1);
        return (res.body as Bundle<Task>).entry?.[0].resource;
      };
      const [time, nextTime] = await findTimes(patient);

      const { body: first } = await book(patient, time);
      const expiresAt = first.extension.find((e: { url: string }) => e.url === EXPIRES_AT_URL).valueDateTime;
      expect(await getTask(first.id)).toMatchObject({
        status: 'requested',
        for: { reference: `Patient/${patient.profile.id}` },
        restriction: { period: { end: expiresAt } },
      });
      expect((await confirm(first.id)).status).toBe(200);
      expect((await getTask(first.id))?.status).toBe('completed');
      expect((await post(patient, `/booking/${first.id}/cancel`, CANCEL_BODY)).status).toBe(200);
      expect((await getTask(first.id))?.status).toBe('completed');

      const { body: second } = await book(patient, nextTime);
      expect((await post(patient, `/booking/${second.id}/cancel`, CANCEL_BODY)).status).toBe(200);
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

    test('Settings, minimum lead time and confirmation time', async () => {
      const [time] = await findTimes(patient);
      expect((await get(patient, '/booking/settings')).body).toStrictEqual({
        confirmTimeoutMinutes: 60,
        minLeadMinutes: 60,
        changeMinHours: 24,
      });

      await setSettings({ bookingConfirmTimeoutMinutes: 30, bookingMinLeadMinutes: 3 * 1440 });
      expect((await get(patient, '/booking/settings')).body).toStrictEqual({
        confirmTimeoutMinutes: 30,
        minLeadMinutes: 3 * 1440,
        changeMinHours: 24,
      });
      const tooClose = await book(patient, time);
      expect(tooClose.status).toBe(400);
      expect(tooClose.body.issue[0].details.text).toContain(`ít nhất ${3 * 1440} phút`);

      await setSettings({ bookingConfirmTimeoutMinutes: 30, bookingMinLeadMinutes: 0 });
      const booked = await book(patient, time);
      expect(booked.status).toBe(201);
      const expiresAt = getExpiresAt(booked.body) as Date;
      expect(Math.abs(expiresAt.getTime() - (Date.now() + 30 * MINUTE))).toBeLessThan(MINUTE);
    });

    test('Invalid settings fall back to the defaults', () => {
      const setting = [
        { name: 'bookingConfirmTimeoutMinutes', valueInteger: 0 },
        { name: 'bookingMinLeadMinutes', valueString: 'soon' },
        { name: 'bookingChangeMinHours', valueInteger: -1 },
      ];
      const defaults = { confirmTimeoutMinutes: 60, minLeadMinutes: 60, changeMinHours: 24 };
      expect(getBookingSettings({ resourceType: 'Project', setting })).toStrictEqual(defaults);
      expect(getBookingSettings(undefined)).toStrictEqual(defaults);
    });
  });

  describe('Expiry', () => {
    test('An unconfirmed booking is cancelled when it expires, and its time freed', async () => {
      const [time] = await findTimes(patient);
      const { body: booked } = await book(patient, time);

      await maintain(later(59 * MINUTE));
      expect((await readAppointment(booked.id)).status).toBe('pending');

      await maintain(later(61 * MINUTE));
      const expired = await readAppointment(booked.id);
      expect(expired.status).toBe('cancelled');
      expect(expired.cancelationReason?.coding?.[0]).toMatchObject({ system: BOOKING_SYSTEM, code: 'expired' });
      expect(await findTimes(otherPatient)).toContain(time);
      const task = await getConfirmTask(booked.id);
      expect(task.status).toBe('cancelled');
      expect(task.statusReason?.coding?.[0]?.code).toBe('expired');

      const audit = await systemRepo.searchResources<AuditEvent>({
        resourceType: 'AuditEvent',
        filters: [{ code: 'entity', operator: Operator.EQUALS, value: `Appointment/${booked.id}` }],
      });
      expect(audit.map((a) => a.type.code)).toContain('expired');
      expect(await notices(patient, 'expired', booked.id)).toHaveLength(1);
      expect(sendEmail).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ to: patient.user.email, subject: 'Lịch hẹn đã tự hủy' }),
        expect.anything()
      );

      // Running again changes nothing
      await maintain(later(62 * MINUTE));
      expect(await notices(patient, 'expired', booked.id)).toHaveLength(1);

      const late = await confirm(booked.id);
      expect(late.status).toBe(400);
      expect(late.body.issue[0].details.text).toContain('quá hạn xác nhận');
    });

    test('A confirmed booking does not expire', async () => {
      const [time] = await findTimes(patient);
      const { body: booked } = await book(patient, time);
      expect((await confirm(booked.id)).status).toBe(200);
      await maintain(later(2 * HOUR));
      expect((await readAppointment(booked.id)).status).toBe('booked');
      expect(await notices(patient, 'expired', booked.id)).toHaveLength(0);
    });

    test('A doctor confirming while the booking expires', async () => {
      const [time] = await findTimes(patient);
      const { body: booked } = await book(patient, time);
      const [confirmed] = await Promise.all([confirm(booked.id), maintain(later(61 * MINUTE))]);
      const appointment = await readAppointment(booked.id);
      if (appointment.status === 'booked') {
        expect(confirmed.status).toBe(200);
        expect((await getConfirmTask(booked.id)).status).toBe('completed');
        expect(await findTimes(otherPatient)).not.toContain(time);
        expect(await notices(patient, 'expired', booked.id)).toHaveLength(0);
      } else {
        expect(appointment.status).toBe('cancelled');
        expect(confirmed.status).toBe(400);
        expect(await findTimes(otherPatient)).toContain(time);
      }
    });

    test('Bookings made before expiry was recorded expire after the default time', async () => {
      const [time] = await findTimes(patient);
      const { body: booked } = await book(patient, time);
      const appointment = await readAppointment(booked.id);
      await systemRepo.updateResource<Appointment>({
        ...appointment,
        extension: appointment.extension?.filter((e) => e.url !== EXPIRES_AT_URL),
      });

      await maintain(later(30 * MINUTE));
      expect((await readAppointment(booked.id)).status).toBe('pending');
      await maintain(later(61 * MINUTE));
      expect((await readAppointment(booked.id)).status).toBe('cancelled');
    });

    test('A booking never expires after the visit starts', () => {
      const start = '2030-01-01T03:00:00.000Z';
      const appointment: Appointment = {
        resourceType: 'Appointment',
        status: 'pending',
        participant: [],
        start,
        extension: [{ url: EXPIRES_AT_URL, valueDateTime: '2030-01-01T04:00:00.000Z' }],
      };
      expect(getExpiresAt(appointment)?.toISOString()).toBe(start);
      expect(getExpiresAt({ ...appointment, extension: undefined })?.toISOString()).toBe(start);
      const earlier = new Date('2030-01-01T02:00:00.000Z');
      expect(getExpiresAt({ ...appointment, extension: undefined }, earlier)).toStrictEqual(earlier);
    });
  });

  describe('Proposals', () => {
    async function propose(
      user: TestUser,
      appointmentId: string,
      starts: string[],
      reason = 'Bận họp'
    ): Promise<Response> {
      return post(user, `/booking/${appointmentId}/propose`, { starts, reason });
    }

    test('A doctor proposes other times and the patient takes one', async () => {
      const [t0, t1, t2] = await findTimes(patient);
      const { body: booked } = await book(patient, t0);

      const proposed = await propose(doctor, booked.id, [t2, t1]);
      expect(proposed.status).toBe(201);
      const task = proposed.body as WithId<Task>;
      expect(task).toMatchObject({
        status: 'requested',
        owner: { reference: `Patient/${patient.profile.id}` },
        requester: { reference: `Practitioner/${doctor.profile.id}` },
      });
      // The email goes out once the proposal is committed
      expect(sendEmail).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ to: patient.user.email, subject: 'Bác sĩ đề xuất giờ khám khác' }),
        expect.anything()
      );
      expect(task.input?.flatMap((i) => i.valueDateTime ?? [])).toStrictEqual([t1, t2]);

      const original = await readAppointment(booked.id);
      expect(original.status).toBe('cancelled');
      expect(original.cancelationReason?.coding?.[0]?.code).toBe('rescheduled');
      expect((await getConfirmTask(booked.id)).status).toBe('cancelled');
      expect(await findTimes(otherPatient)).toContain(t0);

      expect((await get(patient, '/booking/proposals')).body.map((t: Task) => t.id)).toStrictEqual([task.id]);
      expect((await get(otherPatient, '/booking/proposals')).body).toStrictEqual([]);
      expect(await notices(patient, 'proposal', booked.id)).toHaveLength(1);
      const late = await confirm(booked.id);
      expect(late.status).toBe(400);
      expect(late.body.issue[0].details.text).toContain('giờ khác');

      const accept = (user: TestUser, start: string): Promise<Response> =>
        post(user, `/booking/proposals/${task.id}/accept`, { start });
      expect((await accept(otherPatient, t1)).status).toBe(403);
      expect((await accept(patient, t0)).status).toBe(400);

      const accepted = await accept(patient, t1);
      expect(accepted.status).toBe(201);
      expect(accepted.body).toMatchObject({
        status: 'booked',
        start: t1,
        reasonCode: [{ text: 'Headache' }],
        meta: { tag: [{ system: BOOKING_SYSTEM, code: 'patient-booking' }] },
      });
      const doctorParticipant = (accepted.body as Appointment).participant.find((p) =>
        p.actor?.reference?.startsWith('Practitioner/')
      );
      expect(doctorParticipant?.status).toBe('accepted');
      expect(await findTimes(otherPatient)).not.toContain(t1);

      const done = await systemRepo.readResource<Task>('Task', task.id);
      expect(done.status).toBe('completed');
      expect(done.output?.[0]?.valueReference?.reference).toBe(`Appointment/${accepted.body.id}`);
      expect((await get(patient, '/booking/proposals')).body).toStrictEqual([]);
      expect((await accept(patient, t2)).status).toBe(400);
    });

    test('Rules for proposing', async () => {
      const [t0, t1, t2, t3, t4] = await findTimes(patient);
      const { body: booked } = await book(patient, t0);

      expect((await propose(patient, booked.id, [t1])).status).toBe(403);
      expect((await propose(otherDoctor, booked.id, [t1])).status).toBe(403);
      expect((await propose(doctor, booked.id, [t1, t2, t3, t4])).status).toBe(400);
      expect((await propose(doctor, booked.id, [t1, t1])).status).toBe(400);
      expect((await propose(doctor, booked.id, ['2020-01-01T03:00:00.000Z'])).status).toBe(400);
      expect((await propose(doctor, booked.id, [t1], ' ')).status).toBe(400);

      expect((await book(otherPatient, t1)).status).toBe(201);
      const taken = await propose(doctor, booked.id, [t1]);
      expect(taken.status).toBe(400);
      expect(taken.body.issue[0].details.text).toContain('không còn trống');

      expect((await confirm(booked.id)).status).toBe(200);
      const notPending = await propose(doctor, booked.id, [t2]);
      expect(notPending.status).toBe(400);
      expect(notPending.body.issue[0].details.text).toContain('chờ xác nhận');
    });

    test('The patient chooses a time someone else just took', async () => {
      const [t0, t1, t2] = await findTimes(patient);
      const { body: booked } = await book(patient, t0);
      const { body: task } = await propose(doctor, booked.id, [t1, t2]);
      expect((await book(otherPatient, t1)).status).toBe(201);

      const taken = await post(patient, `/booking/proposals/${task.id}/accept`, { start: t1 });
      expect(taken.status).toBe(400);
      expect(taken.body.issue[0].details.text).toContain('không còn trống');
      expect((await systemRepo.readResource<Task>('Task', task.id)).status).toBe('requested');
      expect((await post(patient, `/booking/proposals/${task.id}/accept`, { start: t2 })).status).toBe(201);
    });

    test('The patient declines a proposal', async () => {
      const [t0, t1] = await findTimes(patient);
      const { body: booked } = await book(patient, t0);
      const { body: task } = await propose(doctor, booked.id, [t1]);
      expect((await post(otherPatient, `/booking/proposals/${task.id}/decline`)).status).toBe(403);
      const declined = await post(patient, `/booking/proposals/${task.id}/decline`);
      expect(declined.status).toBe(200);
      expect(declined.body.status).toBe('rejected');
      expect((await get(patient, '/booking/proposals')).body).toStrictEqual([]);
      expect((await post(patient, `/booking/proposals/${task.id}/accept`, { start: t1 })).status).toBe(400);
    });

    test('An unanswered proposal expires', async () => {
      const [t0, t1] = await findTimes(patient);
      const { body: booked } = await book(patient, t0);
      const { body: task } = await propose(doctor, booked.id, [t1]);

      await maintain(later(30 * MINUTE));
      expect((await systemRepo.readResource<Task>('Task', task.id)).status).toBe('requested');
      await maintain(later(61 * MINUTE));
      const expired = await systemRepo.readResource<Task>('Task', task.id);
      expect(expired.status).toBe('cancelled');
      expect(expired.statusReason?.coding?.[0]?.code).toBe('expired');
      expect(await notices(patient, 'proposal-expired')).toHaveLength(1);
      await maintain(later(62 * MINUTE));
      expect(await notices(patient, 'proposal-expired')).toHaveLength(1);
      expect((await post(patient, `/booking/proposals/${task.id}/accept`, { start: t1 })).status).toBe(400);
    });
  });

  describe('Cancel rules', () => {
    test('The patient says why, and the reason is kept for statistics', async () => {
      const [t0, t1] = await findTimes(patient);
      const { body: first } = await book(patient, t0);
      const cancel = `/booking/${first.id}/cancel`;
      expect((await post(patient, cancel)).status).toBe(400);
      expect((await post(patient, cancel, { reasonCode: 'bored' })).status).toBe(400);
      expect((await post(patient, cancel, { reasonCode: 'other' })).status).toBe(400);
      expect((await post(patient, cancel, { reasonCode: 'other', note: 'x'.repeat(1001) })).status).toBe(400);

      const cancelled = await post(patient, cancel, { reasonCode: 'other', note: 'Con bị ốm' });
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.cancelationReason).toStrictEqual({
        coding: [
          { system: BOOKING_SYSTEM, code: 'patient-cancelled' },
          { system: `${BOOKING_SYSTEM}/cancel-reason`, code: 'other', display: 'Lý do khác' },
        ],
        text: 'Lý do khác: Con bị ốm',
      });

      const { body: second } = await book(patient, t1);
      const { body: plain } = await post(patient, `/booking/${second.id}/cancel`, { reasonCode: 'feeling-better' });
      expect(plain.cancelationReason.text).toBe('Đã đỡ, không cần khám');
    });

    test('A confirmed visit can only be cancelled early enough; a pending one at any time', async () => {
      const [t0, t1] = await findTimes(patient);
      const { body: confirmed } = await book(patient, t0);
      expect((await confirm(confirmed.id)).status).toBe(200);
      const { body: pending } = await book(patient, t1);

      await setSettings({ bookingChangeMinHours: 72 });
      const tooLate = await post(patient, `/booking/${confirmed.id}/cancel`, CANCEL_BODY);
      expect(tooLate.status).toBe(400);
      expect(tooLate.body.issue[0].details.text).toContain('ít nhất 72 giờ');
      expect((await readAppointment(confirmed.id)).status).toBe('booked');
      expect((await post(patient, `/booking/${pending.id}/cancel`, CANCEL_BODY)).status).toBe(200);

      await setSettings({ bookingChangeMinHours: 1 });
      expect((await post(patient, `/booking/${confirmed.id}/cancel`, CANCEL_BODY)).status).toBe(200);
    });
  });

  describe('Reschedule', () => {
    function reschedule(user: TestUser, appointmentId: string, start: string): Promise<Response> {
      return post(user, `/booking/${appointmentId}/reschedule`, { start });
    }

    async function bookConfirmed(start: string): Promise<WithId<Appointment>> {
      const { body } = await book(patient, start);
      expect((await confirm(body.id)).status).toBe(200);
      return readAppointment(body.id);
    }

    test('The patient asks for another time and the doctor approves', async () => {
      const [t0, t1, t2] = await findTimes(patient);
      const original = await bookConfirmed(t0);

      const requested = await reschedule(patient, original.id, t1);
      expect(requested.status).toBe(201);
      expect(requested.body).toMatchObject({
        status: 'pending',
        start: t1,
        reasonCode: [{ text: 'Headache' }],
        extension: expect.arrayContaining([
          { url: `${BOOKING_SYSTEM}/replaces`, valueReference: { reference: `Appointment/${original.id}` } },
        ]),
      });
      // The new time is held, and the old visit stays until the doctor approves
      expect(await findTimes(otherPatient)).not.toContain(t1);
      expect((await readAppointment(original.id)).status).toBe('booked');
      expect((await reschedule(patient, original.id, t2)).status).toBe(400);
      const task = await getConfirmTask(requested.body.id);
      expect(task.code?.text).toBe('Duyệt yêu cầu đổi lịch');
      const propose = await post(doctor, `/booking/${requested.body.id}/propose`, { starts: [t2], reason: 'Bận' });
      expect(propose.status).toBe(400);

      expect((await confirm(requested.body.id)).status).toBe(200);
      expect((await readAppointment(requested.body.id)).status).toBe('booked');
      const old = await readAppointment(original.id);
      expect(old.status).toBe('cancelled');
      expect(old.cancelationReason?.coding?.[0]?.code).toBe('patient-rescheduled');
      expect(await findTimes(otherPatient)).toContain(t0);
      expect((await getConfirmTask(requested.body.id)).status).toBe('completed');
      expect(await notices(patient, 'rescheduled', requested.body.id)).toHaveLength(1);
    });

    test('The doctor declines, and the old visit stays', async () => {
      const [t0, t1] = await findTimes(patient);
      const original = await bookConfirmed(t0);
      const { body: request } = await reschedule(patient, original.id, t1);
      const decline = `/booking/${request.id}/decline-reschedule`;

      expect((await post(otherDoctor, decline)).status).toBe(403);
      expect((await post(patient, decline)).status).toBe(403);
      expect((await post(doctor, `/booking/${original.id}/decline-reschedule`)).status).toBe(400);
      const declined = await post(doctor, decline, { reason: 'Kín lịch' });
      expect(declined.status).toBe(200);
      expect(declined.body.cancelationReason.coding[0].code).toBe('reschedule-declined');
      expect((await readAppointment(original.id)).status).toBe('booked');
      expect(await findTimes(otherPatient)).toContain(t1);
      const [notice] = await notices(patient, 'reschedule-declined', request.id);
      expect(notice.payload?.[0]?.contentString).toContain('Kín lịch');
      expect((await post(doctor, decline)).status).toBe(400);
    });

    test('The patient takes the request back, or cancels the visit with it', async () => {
      const [t0, t1, t2] = await findTimes(patient);
      const original = await bookConfirmed(t0);
      const { body: first } = await reschedule(patient, original.id, t1);
      // Taking a request back needs no reason, and is not counted as a cancelled visit
      const withdrawn = await post(patient, `/booking/${first.id}/cancel`);
      expect(withdrawn.status).toBe(200);
      expect(withdrawn.body.cancelationReason.coding[0].code).toBe('reschedule-withdrawn');
      expect((await readAppointment(original.id)).status).toBe('booked');

      const { body: second } = await reschedule(patient, original.id, t2);
      expect((await post(patient, `/booking/${original.id}/cancel`, CANCEL_BODY)).status).toBe(200);
      expect((await readAppointment(second.id)).status).toBe('cancelled');
      expect(await findTimes(otherPatient)).toEqual(expect.arrayContaining([t0, t1, t2]));
    });

    test('Cannot approve when the old visit was cancelled meanwhile', async () => {
      const [t0, t1] = await findTimes(patient);
      const original = await bookConfirmed(t0);
      const { body: request } = await reschedule(patient, original.id, t1);
      expect((await post(doctor, `/fhir/R4/Appointment/${original.id}/$cancel`)).status).toBe(200);
      const approve = await confirm(request.id);
      expect(approve.status).toBe(400);
      expect(approve.body.issue[0].details.text).toContain('Lịch hẹn cũ không còn hiệu lực');
      expect((await readAppointment(request.id)).status).toBe('pending');
    });

    test('An unanswered request expires and the old visit stays', async () => {
      const [t0, t1] = await findTimes(patient);
      const original = await bookConfirmed(t0);
      const { body: request } = await reschedule(patient, original.id, t1);
      await maintain(later(61 * MINUTE));
      expect((await readAppointment(request.id)).status).toBe('cancelled');
      expect((await readAppointment(original.id)).status).toBe('booked');
      const [notice] = await notices(patient, 'expired', request.id);
      expect(notice.payload?.[0]?.contentString).toContain('vẫn giữ nguyên');
    });

    test('Rules for asking', async () => {
      const [t0, t1, t2] = await findTimes(patient);
      const { body: pending } = await book(patient, t0);
      expect((await reschedule(patient, pending.id, t1)).status).toBe(400);
      expect((await confirm(pending.id)).status).toBe(200);
      expect((await reschedule(otherPatient, pending.id, t1)).status).toBe(403);
      expect((await reschedule(doctor, pending.id, t1)).status).toBe(403);
      expect((await reschedule(patient, pending.id, t0)).status).toBe(400);
      expect((await reschedule(patient, pending.id, '2020-01-01T03:00:00Z')).status).toBe(400);
      await setSettings({ bookingChangeMinHours: 72 });
      const tooLate = await reschedule(patient, pending.id, t2);
      expect(tooLate.status).toBe(400);
      expect(tooLate.body.issue[0].details.text).toContain('ít nhất 72 giờ');
    });
  });

  describe('Reminders', () => {
    // Far enough ahead that the worker, which runs on the real clock, sends nothing during the test
    async function findLaterTime(): Promise<string> {
      const time = (await findTimes(patient)).find((t) => new Date(t).getTime() > Date.now() + 26 * HOUR);
      expect(time).toBeDefined();
      return time as string;
    }

    test('Sends the 24 hour and the 2 hour reminder once each', async () => {
      const time = await findLaterTime();
      const { body: booked } = await book(patient, time);
      expect((await confirm(booked.id)).status).toBe(200);
      const start = new Date(time).getTime();

      await maintain(new Date(start - 25 * HOUR));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(0);
      await maintain(new Date(start - 23 * HOUR));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(1);
      await maintain(new Date(start - 22 * HOUR));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(1);
      await maintain(new Date(start - 90 * MINUTE));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(2);
      await maintain(new Date(start - 30 * MINUTE));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(2);

      const tags = (await readAppointment(booked.id)).meta?.tag?.map((t) => t.code);
      expect(tags).toEqual(expect.arrayContaining(['patient-booking', 'reminder-24h', 'reminder-2h']));
      expect(sendEmail).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ to: patient.user.email, subject: expect.stringContaining('Nhắc lịch khám') }),
        expect.anything()
      );
    });

    test('A late booking only gets the nearest reminder', async () => {
      const time = await findLaterTime();
      const { body: booked } = await book(patient, time);
      expect((await confirm(booked.id)).status).toBe(200);
      const start = new Date(time).getTime();
      await maintain(new Date(start - HOUR));
      await maintain(new Date(start - 30 * MINUTE));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(1);
    });

    test('No reminders for appointments not booked', async () => {
      const time = await findLaterTime();
      const { body: booked } = await book(patient, time);
      await maintain(new Date(new Date(time).getTime() - 23 * HOUR));
      expect(await notices(patient, 'reminder', booked.id)).toHaveLength(0);
    });

    test('Picks the reminder that is due', () => {
      const now = new Date('2030-01-01T00:00:00.000Z');
      const at = (ms: number): Appointment => ({
        resourceType: 'Appointment',
        status: 'booked',
        participant: [],
        start: new Date(now.getTime() + ms).toISOString(),
      });
      expect(getDueReminder(at(25 * HOUR), now)).toBeUndefined();
      expect(getDueReminder(at(23 * HOUR), now)?.code).toBe('reminder-24h');
      expect(getDueReminder(at(HOUR), now)?.code).toBe('reminder-2h');
      expect(getDueReminder(at(-HOUR), now)).toBeUndefined();
      const sent = { ...at(HOUR), meta: { tag: [{ system: BOOKING_SYSTEM, code: 'reminder-2h' }] } };
      expect(getDueReminder(sent, now)).toBeUndefined();
    });

    test('Only patients read their notices', async () => {
      expect((await get(doctor, '/booking/notifications')).status).toBe(403);
      expect((await get(doctor, '/booking/proposals')).status).toBe(403);
    });
  });

  describe('Worker', () => {
    test('Runs the booking maintenance every minute', async () => {
      // BullMQ is mocked in tests
      expect(getBookingQueue()?.upsertJobScheduler).toHaveBeenCalledWith(
        BOOKING_SCHEDULER_ID,
        { every: 60_000 },
        { name: 'BookingMaintenance', data: {} }
      );
      const result = await withTestContext(() => execBookingJob());
      expect(result).toStrictEqual({
        expired: expect.any(Number),
        proposalsExpired: expect.any(Number),
        reminders: expect.any(Number),
        waitlistBooked: expect.any(Number),
      });
    });
  });

  describe('Waiting list', () => {
    function join(user: TestUser, start: string): Promise<Response> {
      return post(user, '/booking/waitlist', {
        scheduleId: schedule.id,
        serviceId: service.id,
        start,
        reason: 'Đau đầu',
      });
    }

    test('books a freed time for the first patient waiting', async () => {
      const [start] = await findTimes(patient);
      const taken = await book(patient, start);
      expect(taken.status).toBe(201);

      // A free time cannot be waited for
      const [free] = (await findTimes(otherPatient)).filter((t) => t !== start);
      expect((await join(otherPatient, free)).status).toBe(400);

      const takenTimes = await get(otherPatient, `/booking/taken?scheduleId=${schedule.id}`);
      expect(takenTimes.body).toContain(start);
      // Patients do not see their own visits as taken
      expect((await get(patient, `/booking/taken?scheduleId=${schedule.id}`)).body).not.toContain(start);

      const joined = await join(otherPatient, start);
      expect(joined.status).toBe(201);
      expect((await join(otherPatient, start)).status).toBe(400);
      expect((await get(otherPatient, '/booking/waitlist')).body).toHaveLength(1);

      // Still taken: nothing happens
      expect((await maintain(new Date())).waitlistBooked).toBe(0);

      expect((await post(patient, `/booking/${taken.body.id}/cancel`, CANCEL_BODY)).status).toBe(200);
      expect((await maintain(new Date())).waitlistBooked).toBe(1);

      const entry = await systemRepo.readResource<Task>('Task', joined.body.id);
      expect(entry.status).toBe('completed');
      const appointment = await systemRepo.readReference<Appointment>(
        entry.output?.[0]?.valueReference as { reference: string }
      );
      expect(appointment).toMatchObject({ status: 'pending', start });
      expect(appointment.participant.some((p) => p.actor?.reference === `Patient/${otherPatient.profile.id}`)).toBe(
        true
      );
      expect(await notices(otherPatient, 'waitlist', appointment.id)).toHaveLength(1);
      expect((await get(otherPatient, '/booking/waitlist')).body).toHaveLength(0);
      // The doctor confirms it like any other booking
      await getConfirmTask(appointment.id);
    });

    test('lets the patient leave, and closes entries whose time has come', async () => {
      const [first, second] = await findTimes(patient);
      expect((await book(patient, first)).status).toBe(201);
      expect((await book(patient, second)).status).toBe(201);
      const a = await join(otherPatient, first);
      const b = await join(otherPatient, second);

      expect((await post(otherPatient, `/booking/waitlist/${a.body.id}/cancel`)).status).toBe(200);
      expect((await systemRepo.readResource<Task>('Task', a.body.id)).status).toBe('cancelled');
      // Another patient cannot take someone else off the list
      expect((await post(patient, `/booking/waitlist/${b.body.id}/cancel`)).status).toBe(400);

      await maintain(later(3 * DAY));
      expect((await systemRepo.readResource<Task>('Task', b.body.id)).status).toBe('failed');
      expect(await notices(otherPatient, 'waitlist')).toHaveLength(1);
    });
  });
});
