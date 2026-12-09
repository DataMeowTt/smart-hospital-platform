// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, getReferenceString, normalizeOperationOutcome, Operator } from '@medplum/core';
import type {
  Appointment,
  HealthcareService,
  Patient,
  Practitioner,
  Project,
  Reference,
  Schedule,
  Task,
} from '@medplum/fhirtypes';
import { findAvailableAppointments } from '../fhir/operations/find';
import type { SystemRepository } from '../fhir/repo';
import { getLogger } from '../logger';
import { ruleError } from '../primarydoctor/rules';
import { withPath } from '../util/withpath';
import type { BookingSettings } from './constants';
import { BOOKING_SYSTEM, formatClinicTime, getBookingSettings } from './constants';
import { checkScheduleOffersService, createPatientAppointment, getVisitMinutes, SLOT_TAKEN_MESSAGE } from './create';
import type { Notice } from './notify';
import { createNotice, emailNotice } from './notify';

/** Task for a patient waiting for a taken time. */
export const WAITLIST_CODE = 'waitlist';
/** How many times one patient can wait for at once. */
export const MAX_WAITING = 3;
/** Task recording one referral: requester is the doctor referring, owner the doctor referred to. */
export const REFERRAL_CODE = 'referral';
/** How far ahead patients can see taken times, as for free times. */
const DAYS_AHEAD = 14;
/** Appointments that hold their time. */
const ACTIVE_STATUSES = 'proposed,pending,booked,arrived,checked-in';
const MAX_PENDING = 3;
/** Why an entry closes when its time comes without a place. */
export const NO_PLACE_REASON = 'Không trống lịch';
/** How long patients still see entries that closed without a place. */
const CLOSED_SHOWN_DAYS = 7;

export interface WaitlistInput {
  readonly scheduleId: string;
  readonly serviceId: string;
  readonly start: Date;
  readonly reason: string;
}

/**
 * Lists the start times other patients have taken with a doctor, which a patient can wait for.
 * @param systemRepo - The system repository.
 * @param patientId - The patient asking. Their own visits are left out.
 * @param schedule - The doctor's schedule.
 * @param settings - The project's booking settings.
 * @param now - The current time.
 * @returns The start times, earliest first.
 */
export async function listTakenTimes(
  systemRepo: SystemRepository,
  patientId: string,
  schedule: WithId<Schedule>,
  settings: BookingSettings,
  now = new Date()
): Promise<string[]> {
  const doctor = schedule.actor[0]?.reference;
  if (!doctor) {
    return [];
  }
  const from = now.getTime() + settings.minLeadMinutes * 60_000;
  const appointments = await systemRepo.searchResources<Appointment>({
    resourceType: 'Appointment',
    filters: [
      { code: 'actor', operator: Operator.EQUALS, value: doctor },
      { code: 'status', operator: Operator.EQUALS, value: ACTIVE_STATUSES },
      { code: 'date', operator: Operator.GREATER_THAN_OR_EQUALS, value: new Date(from).toISOString() },
      { code: 'date', operator: Operator.LESS_THAN, value: new Date(from + DAYS_AHEAD * 86_400_000).toISOString() },
    ],
    count: 1000,
  });
  const starts = appointments
    .filter((a) => a.start && !a.participant.some((p) => p.actor?.reference === `Patient/${patientId}`))
    .map((a) => new Date(a.start as string).toISOString());
  return [...new Set(starts)].sort();
}

/**
 * Puts a patient on the waiting list for a taken time. When the time frees up, the booking job books
 * it for the first patient waiting, as a pending appointment for the doctor to confirm.
 * @param systemRepo - The system repository.
 * @param project - The project.
 * @param patientId - The patient.
 * @param input - The doctor, service, time and reason.
 * @returns The waiting list entry.
 */
export async function joinWaitlist(
  systemRepo: SystemRepository,
  project: WithId<Project>,
  patientId: string,
  input: WaitlistInput
): Promise<WithId<Task>> {
  const [patient, schedule, service] = await Promise.all([
    systemRepo.readResource<Patient>('Patient', patientId),
    systemRepo.readResource<Schedule>('Schedule', input.scheduleId),
    systemRepo.readResource<HealthcareService>('HealthcareService', input.serviceId),
  ]);
  checkScheduleOffersService(project.id, schedule, service);
  const start = input.start.toISOString();
  const taken = await listTakenTimes(systemRepo, patientId, schedule, getBookingSettings(project));
  if (!taken.includes(start)) {
    throw ruleError('Giờ này đang trống hoặc không còn nhận đăng ký chờ. Bạn có thể đặt lịch ngay.');
  }
  const waiting = await listWaitlist(systemRepo, patientId);
  if (waiting.some((t) => getInput(t, 'schedule') === `Schedule/${schedule.id}` && getStart(t) === start)) {
    throw ruleError('Bạn đã đăng ký chờ giờ này rồi');
  }
  if (waiting.length >= MAX_WAITING) {
    throw ruleError(`Bạn chỉ được đăng ký chờ tối đa ${MAX_WAITING} giờ cùng lúc. Hãy rút bớt đăng ký cũ.`);
  }
  return systemRepo.createResource<Task>({
    resourceType: 'Task',
    meta: { project: project.id },
    status: 'requested',
    intent: 'order',
    code: { coding: [{ system: BOOKING_SYSTEM, code: WAITLIST_CODE, display: 'Danh sách chờ' }] },
    description: `Chờ giờ ${formatClinicTime(start)} với bác sĩ ${schedule.actor[0]?.display ?? ''}`.trim(),
    for: createReference(patient),
    requester: createReference(patient),
    owner: createReference(patient),
    authoredOn: new Date().toISOString(),
    // The entry ends when the time comes
    restriction: { period: { end: start } },
    input: [
      waitlistInput('schedule', { valueReference: createReference(schedule) }),
      waitlistInput('service', { valueReference: createReference(service) }),
      waitlistInput('start', { valueDateTime: start }),
      waitlistInput('reason', { valueString: input.reason }),
    ],
  });
}

/**
 * Lists the times a patient is waiting for.
 * @param systemRepo - The system repository.
 * @param patientId - The patient.
 * @returns The open waiting list entries, earliest time first.
 */
export async function listWaitlist(
  systemRepo: SystemRepository,
  patientId: string,
  withClosed = false
): Promise<WithId<Task>[]> {
  const tasks = await systemRepo.searchResources<Task>({
    resourceType: 'Task',
    filters: [
      { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${WAITLIST_CODE}` },
      { code: 'status', operator: Operator.EQUALS, value: withClosed ? 'requested,failed' : 'requested' },
      ...(withClosed
        ? [
            {
              code: '_lastUpdated',
              operator: Operator.GREATER_THAN,
              value: new Date(Date.now() - CLOSED_SHOWN_DAYS * 86_400_000).toISOString(),
            },
          ]
        : []),
      { code: 'subject', operator: Operator.EQUALS, value: `Patient/${patientId}` },
    ],
    count: 100,
  });
  return tasks.sort((a, b) => (getStart(a) ?? '').localeCompare(getStart(b) ?? ''));
}

/**
 * Takes a patient off the waiting list for a time.
 * @param systemRepo - The system repository.
 * @param patientId - The patient.
 * @param taskId - The waiting list entry.
 * @returns The closed entry.
 */
export async function leaveWaitlist(
  systemRepo: SystemRepository,
  patientId: string,
  taskId: string
): Promise<WithId<Task>> {
  const task = await systemRepo.readResource<Task>('Task', taskId);
  if (!isWaitlist(task) || task.for?.reference !== `Patient/${patientId}`) {
    throw ruleError('Không tìm thấy đăng ký chờ này');
  }
  if (task.status !== 'requested') {
    return task;
  }
  await closeReferral(systemRepo, task, 'failed', 'Bệnh nhân rút khỏi hàng chờ');
  return systemRepo.updateResource<Task>({ ...task, status: 'cancelled', lastModified: new Date().toISOString() });
}

/**
 * Books freed times for the patients waiting for them, first come first served, and closes entries
 * whose time has come. Run by the booking job every minute.
 * @param systemRepo - The system repository.
 * @param now - The current time.
 * @returns The number of patients booked.
 */
export async function fillWaitlists(systemRepo: SystemRepository, now: Date): Promise<number> {
  const tasks: WithId<Task>[] = [];
  await systemRepo.processAllResources<Task>(
    {
      resourceType: 'Task',
      filters: [
        { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${WAITLIST_CODE}` },
        { code: 'status', operator: Operator.EQUALS, value: 'requested' },
      ],
      count: 1000,
    },
    async (task) => {
      tasks.push(task);
    }
  );
  tasks.sort((a, b) => (a.authoredOn ?? '').localeCompare(b.authoredOn ?? ''));

  const projects = new Map<string, Project | undefined>();
  let booked = 0;
  for (const task of tasks) {
    try {
      const projectId = task.meta?.project;
      if (projectId && !projects.has(projectId)) {
        projects.set(projectId, await systemRepo.readResource<Project>('Project', projectId).catch(() => undefined));
      }
      if (await fillOne(systemRepo, task, getBookingSettings(projectId ? projects.get(projectId) : undefined), now)) {
        booked++;
      }
    } catch (err) {
      getLogger().error('Could not fill waiting list entry', { task: task.id, err });
    }
  }
  return booked;
}

async function fillOne(
  systemRepo: SystemRepository,
  task: WithId<Task>,
  settings: BookingSettings,
  now: Date
): Promise<boolean> {
  const start = getStart(task);
  const patient = task.for as Reference<Patient> | undefined;
  const projectId = task.meta?.project;
  if (!start || !patient?.reference || !projectId) {
    await close(systemRepo, task, 'failed');
    return false;
  }
  if (new Date(start).getTime() <= now.getTime()) {
    // The time came and the patient got no place, nor answered a doctor's referral
    await close(systemRepo, task, 'failed', {
      patient,
      code: 'waitlist',
      subject: 'Quá hạn, chưa khám',
      text: `Giờ ${formatClinicTime(start)} bạn đăng ký chờ đã qua: ${NO_PLACE_REASON.toLowerCase()}. Bạn có thể đặt giờ khác trong ứng dụng.`,
    });
    return false;
  }
  if (new Date(start).getTime() < now.getTime() + settings.minLeadMinutes * 60_000) {
    // Too close to book; the entry stays until the time comes, so a referral can still be answered
    return false;
  }

  const [patientResource, schedule, service] = await Promise.all([
    systemRepo.readReference<Patient>(patient),
    systemRepo.readReference<Schedule>({ reference: getInput(task, 'schedule') }),
    systemRepo.readReference<HealthcareService>({ reference: getInput(task, 'service') }),
  ]);
  // Already booked at that time, for example by an earlier run that stopped before closing the entry
  const own = await systemRepo.searchOne<Appointment>({
    resourceType: 'Appointment',
    filters: [
      { code: 'patient', operator: Operator.EQUALS, value: getReferenceString(patientResource) },
      { code: 'status', operator: Operator.EQUALS, value: ACTIVE_STATUSES },
      { code: 'date', operator: Operator.EQUALS, value: start },
    ],
  });
  if (own) {
    await close(systemRepo, task, 'completed', undefined, own);
    return false;
  }
  if ((await countPending(systemRepo, patientResource.id, now)) >= MAX_PENDING) {
    // Waits until the patient has fewer bookings waiting for a doctor
    return false;
  }

  let appointment: WithId<Appointment>;
  try {
    appointment = await createPatientAppointment(systemRepo, {
      projectId,
      patient: patientResource,
      schedule,
      service,
      start: new Date(start),
      reasonCode: [{ text: task.input?.find((i) => i.type.coding?.[0]?.code === 'reason')?.valueString ?? '' }],
      status: 'pending',
      expiresAt: new Date(now.getTime() + settings.confirmTimeoutMinutes * 60_000),
    });
  } catch (err) {
    const message = normalizeOperationOutcome(err).issue[0]?.details?.text;
    if (message === SLOT_TAKEN_MESSAGE) {
      // Still taken: keep waiting
      return false;
    }
    await close(systemRepo, task, 'failed', {
      patient,
      code: 'waitlist',
      subject: 'Không thể đặt giờ bạn chờ',
      text: `Không thể đặt giờ ${formatClinicTime(start)}: ${message ?? 'lỗi không xác định'}. Bạn có thể đặt giờ khác trong ứng dụng.`,
    });
    return false;
  }

  await close(
    systemRepo,
    task,
    'completed',
    {
      patient,
      code: 'waitlist',
      about: appointment,
      subject: 'Đã có chỗ trống cho bạn',
      text:
        `Có người vừa hủy lịch, nên chúng tôi đã đặt cho bạn giờ ${formatClinicTime(start)} ` +
        `với bác sĩ ${schedule.actor[0]?.display ?? ''}. Lịch đang chờ bác sĩ xác nhận. ` +
        'Nếu không còn cần, bạn có thể hủy trong mục Lịch hẹn.',
    },
    appointment
  );
  return true;
}

async function close(
  systemRepo: SystemRepository,
  task: WithId<Task>,
  status: 'completed' | 'failed',
  notice?: Notice,
  appointment?: WithId<Appointment>
): Promise<void> {
  const projectId = task.meta?.project;
  await closeReferral(systemRepo, task, 'failed', 'Bệnh nhân không trả lời');
  await systemRepo.updateResource<Task>({
    ...task,
    status,
    ...(status === 'failed' && !appointment
      ? { businessStatus: { text: 'Quá hạn (chưa khám)' }, statusReason: { text: NO_PLACE_REASON } }
      : {}),
    lastModified: new Date().toISOString(),
    output: appointment
      ? [
          {
            type: { coding: [{ system: BOOKING_SYSTEM, code: 'appointment' }] },
            valueReference: createReference(appointment),
          },
        ]
      : task.output,
  });
  if (notice) {
    await createNotice(systemRepo, projectId, notice);
    await emailNotice(systemRepo, projectId, notice);
  }
}

async function countPending(systemRepo: SystemRepository, patientId: string, now: Date): Promise<number> {
  const pending = await systemRepo.searchResources<Appointment>({
    resourceType: 'Appointment',
    filters: [
      { code: 'patient', operator: Operator.EQUALS, value: `Patient/${patientId}` },
      { code: 'status', operator: Operator.EQUALS, value: 'pending' },
      { code: 'date', operator: Operator.GREATER_THAN, value: now.toISOString() },
    ],
    count: MAX_PENDING,
  });
  return pending.length;
}

function waitlistInput(
  code: string,
  value: Omit<NonNullable<Task['input']>[number], 'type'>
): NonNullable<Task['input']>[number] {
  return { type: { coding: [{ system: BOOKING_SYSTEM, code }] }, ...value };
}

// --- Doctor's view and referrals ---

/**
 * Lists the patients waiting for a doctor's times, first come first served.
 * @param systemRepo - The system repository.
 * @param projectId - The project.
 * @param doctor - The doctor.
 * @returns The open entries.
 */
export async function listDoctorQueue(
  systemRepo: SystemRepository,
  projectId: string,
  doctor: string
): Promise<WithId<Task>[]> {
  const schedules = await systemRepo.searchResources<Schedule>({
    resourceType: 'Schedule',
    filters: [
      { code: '_project', operator: Operator.EQUALS, value: projectId },
      { code: 'actor', operator: Operator.EQUALS, value: doctor },
    ],
    count: 100,
  });
  if (!schedules.length) {
    return [];
  }
  const tasks = await systemRepo.searchResources<Task>({
    resourceType: 'Task',
    filters: [
      { code: '_project', operator: Operator.EQUALS, value: projectId },
      { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${WAITLIST_CODE}` },
      { code: 'status', operator: Operator.EQUALS, value: 'requested' },
    ],
    count: 1000,
  });
  const refs = new Set(schedules.map((sc) => `Schedule/${sc.id}`));
  return tasks
    .filter((t) => refs.has(getInput(t, 'schedule') ?? ''))
    .sort((a, b) => (a.authoredOn ?? '').localeCompare(b.authoredOn ?? ''));
}

export interface ReferralOption {
  readonly scheduleId: string;
  readonly doctor: Reference<Practitioner>;
}

/**
 * Lists the other doctors who offer the entry's service and are free at its time.
 * @param systemRepo - The system repository.
 * @param projectId - The project.
 * @param task - The waiting list entry.
 * @returns The doctors free at that time.
 */
export async function listReferralOptions(
  systemRepo: SystemRepository,
  projectId: string,
  task: WithId<Task>
): Promise<ReferralOption[]> {
  const start = getStart(task);
  const service = await systemRepo.readReference<HealthcareService>({ reference: getInput(task, 'service') });
  if (!start || new Date(start).getTime() <= Date.now()) {
    return [];
  }
  const schedules = await systemRepo.searchResources<Schedule>({
    resourceType: 'Schedule',
    filters: [{ code: '_project', operator: Operator.EQUALS, value: projectId }],
    count: 200,
  });
  const result: ReferralOption[] = [];
  for (const schedule of schedules) {
    const doctor = schedule.actor[0] as Reference<Practitioner> | undefined;
    if (`Schedule/${schedule.id}` === getInput(task, 'schedule') || !doctor?.reference?.startsWith('Practitioner/')) {
      continue;
    }
    if (await isFreeAt(systemRepo, projectId, schedule, service, new Date(start))) {
      result.push({ scheduleId: schedule.id, doctor });
    }
  }
  return result;
}

async function isFreeAt(
  systemRepo: SystemRepository,
  projectId: string,
  schedule: WithId<Schedule>,
  service: WithId<HealthcareService>,
  start: Date
): Promise<boolean> {
  try {
    checkScheduleOffersService(projectId, schedule, service);
    const found = await findAvailableAppointments(systemRepo, {
      schedules: [withPath({ reference: getReferenceString(schedule) }, 'schedule')],
      healthcareService: { reference: getReferenceString(service) },
      searchRange: { start, end: new Date(start.getTime() + getVisitMinutes(schedule, service) * 60_000) },
      pageSize: 1,
    });
    return found.some((a) => a.start && new Date(a.start).getTime() === start.getTime());
  } catch {
    return false;
  }
}

/**
 * The doctor the patient waits for suggests another doctor who is free at that time. The patient
 * accepts or declines; until then, and after declining, the patient keeps waiting.
 * @param systemRepo - The system repository.
 * @param projectId - The project.
 * @param task - The waiting list entry.
 * @param scheduleId - The other doctor's schedule.
 * @param referredBy - The doctor referring.
 * @returns The updated entry.
 */
export async function referWaitlist(
  systemRepo: SystemRepository,
  projectId: string,
  task: WithId<Task>,
  scheduleId: string,
  referredBy: Reference<Practitioner> | undefined
): Promise<WithId<Task>> {
  if (task.status !== 'requested') {
    throw ruleError('Bệnh nhân không còn trong hàng chờ');
  }
  const option = (await listReferralOptions(systemRepo, projectId, task)).find((o) => o.scheduleId === scheduleId);
  if (!option) {
    throw ruleError('Bác sĩ này không còn trống giờ đó');
  }
  const start = getStart(task) as string;
  const from =
    referredBy ??
    ((await systemRepo.readReference<Schedule>({ reference: getInput(task, 'schedule') })).actor[0] as
      | Reference<Practitioner>
      | undefined);
  await closeReferral(systemRepo, task, 'cancelled', 'Bác sĩ giới thiệu lại người khác');
  const record = await systemRepo.createResource<Task>({
    resourceType: 'Task',
    meta: { project: projectId },
    status: 'requested',
    intent: 'proposal',
    code: { coding: [{ system: BOOKING_SYSTEM, code: REFERRAL_CODE, display: 'Giới thiệu bác sĩ' }] },
    description: `Giới thiệu sang BS ${option.doctor.display ?? ''} cho giờ ${formatClinicTime(start)}`,
    for: task.for,
    requester: from,
    owner: option.doctor,
    focus: createReference(task),
    authoredOn: new Date().toISOString(),
    input: [waitlistInput('start', { valueDateTime: start })],
  });
  const updated = await systemRepo.updateResource<Task>({
    ...task,
    lastModified: new Date().toISOString(),
    input: [
      ...withoutReferralInputs(task),
      waitlistInput('referral', { valueReference: { reference: `Schedule/${scheduleId}`, display: option.doctor.display } }),
      waitlistInput('referralTask', { valueReference: createReference(record) }),
      ...(referredBy ? [waitlistInput('referredBy', { valueReference: referredBy })] : []),
    ],
  });
  const notice: Notice = {
    patient: task.for as Reference<Patient>,
    code: 'waitlist',
    subject: 'Bác sĩ giới thiệu bác sĩ khác cho bạn',
    text:
      `Giờ ${formatClinicTime(start)} bạn đang chờ vẫn kín. ${referredBy?.display ? `Bác sĩ ${referredBy.display}` : 'Phòng khám'} ` +
      `giới thiệu bác sĩ ${option.doctor.display ?? ''}, đang trống giờ này. Vào mục Lịch hẹn để đồng ý hoặc từ chối.`,
  };
  await createNotice(systemRepo, projectId, notice);
  await emailNotice(systemRepo, projectId, notice);
  return updated;
}

/**
 * The patient answers a referral. Accepting books the other doctor at that time; declining keeps
 * the patient waiting for the first doctor.
 * @param systemRepo - The system repository.
 * @param projectId - The project.
 * @param patientId - The patient.
 * @param taskId - The waiting list entry.
 * @param accept - Whether the patient accepts.
 * @returns The appointment if accepted, else the entry.
 */
export async function answerReferral(
  systemRepo: SystemRepository,
  projectId: string,
  patientId: string,
  taskId: string,
  accept: boolean
): Promise<WithId<Appointment> | WithId<Task>> {
  const task = await systemRepo.readResource<Task>('Task', taskId);
  const referral = getInput(task, 'referral');
  if (!isWaitlist(task) || task.for?.reference !== `Patient/${patientId}` || task.status !== 'requested' || !referral) {
    throw ruleError('Không tìm thấy lời giới thiệu này');
  }
  const withoutReferral = { ...task, lastModified: new Date().toISOString(), input: withoutReferralInputs(task) };
  if (!accept) {
    await closeReferral(systemRepo, task, 'rejected', 'Bệnh nhân từ chối');
    return systemRepo.updateResource<Task>(withoutReferral);
  }
  const start = getStart(task) as string;
  if (new Date(start).getTime() <= Date.now()) {
    throw ruleError('Giờ này đã qua');
  }
  const [patient, schedule, service] = await Promise.all([
    systemRepo.readResource<Patient>('Patient', patientId),
    systemRepo.readReference<Schedule>({ reference: referral }),
    systemRepo.readReference<HealthcareService>({ reference: getInput(task, 'service') }),
  ]);
  let appointment: WithId<Appointment>;
  try {
    appointment = await createPatientAppointment(systemRepo, {
      projectId,
      patient,
      schedule,
      service,
      start: new Date(start),
      reasonCode: [{ text: task.input?.find((i) => i.type.coding?.[0]?.code === 'reason')?.valueString ?? '' }],
      // A doctor offered this time
      status: 'booked',
    });
  } catch (err) {
    if (normalizeOperationOutcome(err).issue[0]?.details?.text === SLOT_TAKEN_MESSAGE) {
      await closeReferral(systemRepo, task, 'failed', 'Bác sĩ được giới thiệu đã kín giờ');
      await systemRepo.updateResource<Task>(withoutReferral);
      throw ruleError('Bác sĩ được giới thiệu vừa kín giờ này. Bạn vẫn ở trong hàng chờ.');
    }
    throw err;
  }
  await closeReferral(systemRepo, task, 'completed', 'Bệnh nhân đồng ý', appointment);
  await close(systemRepo, task, 'completed', undefined, appointment);
  return appointment;
}

function withoutReferralInputs(task: Task): NonNullable<Task['input']> {
  return (task.input ?? []).filter(
    (i) => !['referral', 'referredBy', 'referralTask'].includes(i.type.coding?.[0]?.code ?? '')
  );
}

/**
 * Closes the open referral of a waiting list entry, if any, keeping how it ended for the report.
 * @param systemRepo - The system repository.
 * @param task - The waiting list entry.
 * @param status - completed (accepted), rejected (declined), failed (no answer) or cancelled (replaced).
 * @param reason - How it ended.
 * @param appointment - The appointment booked, if accepted.
 */
async function closeReferral(
  systemRepo: SystemRepository,
  task: Task,
  status: 'completed' | 'rejected' | 'failed' | 'cancelled',
  reason: string,
  appointment?: WithId<Appointment>
): Promise<void> {
  const ref = getInput(task, 'referralTask');
  if (!ref) {
    return;
  }
  const record = await systemRepo.readReference<Task>({ reference: ref }).catch(() => undefined);
  if (record?.status !== 'requested') {
    return;
  }
  await systemRepo.updateResource<Task>({
    ...record,
    status,
    statusReason: { text: reason },
    lastModified: new Date().toISOString(),
    ...(appointment
      ? {
          output: [
            {
              type: { coding: [{ system: BOOKING_SYSTEM, code: 'appointment' }] },
              valueReference: createReference(appointment),
            },
          ],
        }
      : {}),
  });
}

export function getWaitlistSchedule(task: Task): string | undefined {
  return getInput(task, 'schedule');
}

export { isWaitlist };

function getInput(task: Task, code: string): string | undefined {
  return task.input?.find((i) => i.type.coding?.[0]?.code === code)?.valueReference?.reference;
}

function getStart(task: Task): string | undefined {
  return task.input?.find((i) => i.type.coding?.[0]?.code === 'start')?.valueDateTime;
}

function isWaitlist(task: Task): boolean {
  return !!task.code?.coding?.some((c) => c.system === BOOKING_SYSTEM && c.code === WAITLIST_CODE);
}
