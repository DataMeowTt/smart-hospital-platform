// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import {
  createReference,
  forbidden,
  getExtension,
  getReferenceString,
  OperationOutcomeError,
  Operator,
  resolveId,
  ServiceTypeReferenceURI,
} from '@medplum/core';
import type {
  Appointment,
  HealthcareService,
  Patient,
  Practitioner,
  Project,
  Reference,
  Schedule,
  Slot,
  Task,
} from '@medplum/fhirtypes';
import { cancelAppointment } from '../fhir/operations/cancel';
import { findAvailableAppointments } from '../fhir/operations/find';
import type { SystemRepository } from '../fhir/repo';
import { ruleError } from '../primarydoctor/rules';
import { withPath } from '../util/withpath';
import type { BookingSettings } from './constants';
import {
  BOOKING_SYSTEM,
  CHOOSE_TIME_CODE,
  formatClinicTime,
  getReplacedReference,
  hasBookingTag,
  PATIENT_BOOKING_TAG,
  PROPOSED_TIME_CODE,
  RESCHEDULED_REASON,
} from './constants';
import { checkScheduleOffersService, createPatientAppointment, getVisitMinutes, SLOT_TAKEN_MESSAGE } from './create';
import type { Notice } from './notify';
import { createNotice, emailNotice } from './notify';

export const MAX_PROPOSED_TIMES = 3;
export const MAX_REASON_LENGTH = 1000;

const transactionOptions = {
  serializable: true,
  resourceTypes: ['Appointment', 'HealthcareService', 'Schedule', 'Slot', 'Task', 'Communication'],
  source: 'booking.proposal',
} as const;

export interface ProposeInput {
  readonly appointmentId: string;
  /** The doctor proposing, if the caller is a Practitioner. */
  readonly doctor: Reference<Practitioner> | undefined;
  /** A project admin may propose for any doctor of the project; others only for their own appointments. */
  readonly actingForClinic: boolean;
  readonly starts: string[];
  readonly reason: string;
}

/**
 * A doctor who cannot make a pending appointment offers other times instead. The pending
 * appointment is cancelled, and the patient gets a task to choose one of the times.
 * The times are not held: if one is taken in the meantime, the patient chooses another.
 * @param systemRepo - The system repository.
 * @param project - The project of the caller.
 * @param settings - The booking settings of the project.
 * @param input - The proposal.
 * @returns The task for the patient.
 */
export async function proposeTimes(
  systemRepo: SystemRepository,
  project: WithId<Project>,
  settings: BookingSettings,
  input: ProposeInput
): Promise<WithId<Task>> {
  const reason = input.reason.trim();
  if (!reason || reason.length > MAX_REASON_LENGTH) {
    throw ruleError(`Vui lòng nhập lý do, tối đa ${MAX_REASON_LENGTH} ký tự`);
  }
  const starts = [...new Set(input.starts)].map((s) => new Date(s));
  if (
    starts.length === 0 ||
    starts.length > MAX_PROPOSED_TIMES ||
    starts.length !== input.starts.length ||
    starts.some((s) => !(s.getTime() > Date.now()))
  ) {
    throw ruleError(`Vui lòng chọn từ 1 đến ${MAX_PROPOSED_TIMES} giờ khác nhau trong tương lai`);
  }

  const appointment = await systemRepo.readResource<Appointment>('Appointment', input.appointmentId);
  if (appointment.meta?.project !== project.id) {
    throw new OperationOutcomeError(forbidden);
  }
  const { doctor } = input;
  const isParticipant =
    !!doctor && appointment.participant.some((p) => p.actor?.reference === getReferenceString(doctor));
  if (!input.actingForClinic && !isParticipant) {
    throw new OperationOutcomeError(forbidden);
  }
  if (appointment.status !== 'pending' || !hasBookingTag(appointment, PATIENT_BOOKING_TAG)) {
    throw ruleError('Chỉ đề xuất giờ khác được cho lịch hẹn đang chờ xác nhận');
  }
  if (getReplacedReference(appointment)) {
    throw ruleError('Đây là yêu cầu đổi lịch: hãy duyệt hoặc từ chối yêu cầu');
  }
  const patient = appointment.participant.find((p) => p.actor?.reference?.startsWith('Patient/'))
    ?.actor as Reference<Patient>;
  const { schedule, service } = await readScheduleAndService(systemRepo, appointment);
  checkScheduleOffersService(project.id, schedule, service);
  const minutes = getVisitMinutes(schedule, service);
  for (const start of starts) {
    await checkAvailable(systemRepo, schedule, service, appointment, start, minutes);
  }

  const latest = Math.max(...starts.map((s) => s.getTime()));
  const expiresAt = new Date(Math.min(Date.now() + settings.confirmTimeoutMinutes * 60_000, latest));
  const sorted = starts.sort((a, b) => a.getTime() - b.getTime()).map((s) => s.toISOString());
  const appointmentDoctor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))
    ?.actor as Reference<Practitioner> | undefined;
  const doctorName = appointmentDoctor?.display;
  const notice: Notice = {
    patient,
    code: 'proposal',
    subject: 'Bác sĩ đề xuất giờ khám khác',
    text:
      `${doctorName ? `Bác sĩ ${doctorName}` : 'Bác sĩ'} không khám được lúc ${formatClinicTime(appointment.start)} ` +
      `và đề xuất: ${sorted.map(formatClinicTime).join('; ')}. Lý do: ${reason}. ` +
      `Vui lòng chọn giờ trong ứng dụng trước ${formatClinicTime(expiresAt.toISOString())}.`,
  };

  const proposal = await systemRepo.withTransaction(async (txRepo) => {
    const current = await txRepo.readResource<Appointment>('Appointment', appointment.id);
    if (current.status !== 'pending') {
      throw ruleError('Lịch hẹn này không còn chờ xác nhận');
    }
    const cancelled = await cancelAppointment(txRepo, current.id, {
      coding: [{ system: BOOKING_SYSTEM, code: RESCHEDULED_REASON }],
      text: `Bác sĩ đề xuất giờ khác: ${reason}`,
    });
    const task = await txRepo.createResource<Task>({
      resourceType: 'Task',
      meta: { project: project.id },
      status: 'requested',
      intent: 'proposal',
      code: { coding: [{ system: BOOKING_SYSTEM, code: CHOOSE_TIME_CODE }], text: 'Chọn giờ khám khác' },
      focus: createReference(cancelled),
      for: patient,
      owner: patient,
      requester: doctor ?? appointmentDoctor,
      authoredOn: new Date().toISOString(),
      reasonCode: { text: reason },
      restriction: { period: { end: expiresAt.toISOString() } },
      input: [
        { type: { text: 'Schedule' }, valueReference: createReference(schedule) },
        { type: { text: 'HealthcareService' }, valueReference: createReference(service) },
        ...sorted.map((start) => ({
          type: { coding: [{ system: BOOKING_SYSTEM, code: PROPOSED_TIME_CODE }] },
          valueDateTime: start,
        })),
      ],
    });
    await createNotice(txRepo, project.id, { ...notice, about: cancelled });
    return task;
  }, transactionOptions);
  // Outside the transaction: the email is best effort and must not hold the transaction open.
  await emailNotice(systemRepo, project.id, notice);
  return proposal;
}

/**
 * Lists the proposals a patient can still answer.
 * @param systemRepo - The system repository.
 * @param patientId - The patient.
 * @returns The open proposals, newest first.
 */
export async function listProposals(systemRepo: SystemRepository, patientId: string): Promise<WithId<Task>[]> {
  const tasks = await systemRepo.searchResources<Task>({
    resourceType: 'Task',
    filters: [
      { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${CHOOSE_TIME_CODE}` },
      { code: 'owner', operator: Operator.EQUALS, value: `Patient/${patientId}` },
      { code: 'status', operator: Operator.EQUALS, value: 'requested' },
    ],
    sortRules: [{ code: 'authored-on', descending: true }],
    count: 20,
  });
  return tasks.filter((task) => !isExpired(task, new Date()));
}

/**
 * The patient takes one of the proposed times. The appointment is booked at once, since the doctor
 * offered the time.
 * @param systemRepo - The system repository.
 * @param projectId - The project of the patient.
 * @param patientId - The patient.
 * @param taskId - The proposal.
 * @param start - The chosen time.
 * @returns The booked appointment.
 */
export async function acceptProposal(
  systemRepo: SystemRepository,
  projectId: string,
  patientId: string,
  taskId: string,
  start: string
): Promise<WithId<Appointment>> {
  const task = await readOpenProposal(systemRepo, patientId, taskId);
  const startDate = new Date(start);
  if (!getProposedTimes(task).includes(start) || !(startDate.getTime() > Date.now())) {
    throw ruleError('Vui lòng chọn một trong các giờ bác sĩ đề xuất');
  }
  const [patient, schedule, service, original] = await Promise.all([
    systemRepo.readResource<Patient>('Patient', patientId),
    systemRepo.readReference<Schedule>(getInputReference(task, 'Schedule') as Reference<Schedule>),
    systemRepo.readReference<HealthcareService>(
      getInputReference(task, 'HealthcareService') as Reference<HealthcareService>
    ),
    systemRepo.readReference<Appointment>(task.focus as Reference<Appointment>),
  ]);

  return systemRepo.withTransaction(async (txRepo) => {
    const current = await txRepo.readResource<Task>('Task', task.id);
    if (current.status !== 'requested') {
      throw ruleError('Đề xuất này đã được xử lý');
    }
    const appointment = await createPatientAppointment(txRepo, {
      projectId,
      patient,
      schedule,
      service,
      start: startDate,
      reasonCode: original.reasonCode,
      status: 'booked',
    });
    await txRepo.updateResource<Task>({
      ...current,
      status: 'completed',
      lastModified: new Date().toISOString(),
      output: [{ type: { text: 'Appointment' }, valueReference: createReference(appointment) }],
    });
    return appointment;
  }, transactionOptions);
}

/**
 * The patient takes none of the proposed times.
 * @param systemRepo - The system repository.
 * @param patientId - The patient.
 * @param taskId - The proposal.
 * @returns The closed proposal.
 */
export async function declineProposal(
  systemRepo: SystemRepository,
  patientId: string,
  taskId: string
): Promise<WithId<Task>> {
  const task = await readOpenProposal(systemRepo, patientId, taskId);
  return systemRepo.withTransaction(async (txRepo) => {
    const current = await txRepo.readResource<Task>('Task', task.id);
    if (current.status !== 'requested') {
      throw ruleError('Đề xuất này đã được xử lý');
    }
    return txRepo.updateResource<Task>({ ...current, status: 'rejected', lastModified: new Date().toISOString() });
  }, transactionOptions);
}

export function isExpired(task: Task, now: Date): boolean {
  const end = task.restriction?.period?.end;
  return !!end && new Date(end).getTime() <= now.getTime();
}

export function getProposedTimes(task: Task): string[] {
  return (task.input ?? [])
    .filter((i) => i.type.coding?.some((c) => c.system === BOOKING_SYSTEM && c.code === PROPOSED_TIME_CODE))
    .flatMap((i) => (i.valueDateTime ? [i.valueDateTime] : []));
}

function getInputReference(task: Task, resourceType: string): Reference | undefined {
  return task.input?.find((i) => i.valueReference?.reference?.startsWith(`${resourceType}/`))?.valueReference;
}

async function readOpenProposal(
  systemRepo: SystemRepository,
  patientId: string,
  taskId: string
): Promise<WithId<Task>> {
  const task = await systemRepo.readResource<Task>('Task', taskId);
  if (
    task.owner?.reference !== `Patient/${patientId}` ||
    !task.code?.coding?.some((c) => c.system === BOOKING_SYSTEM && c.code === CHOOSE_TIME_CODE)
  ) {
    throw new OperationOutcomeError(forbidden);
  }
  if (task.status !== 'requested') {
    throw ruleError('Đề xuất này đã được xử lý');
  }
  if (isExpired(task, new Date())) {
    throw ruleError('Đề xuất này đã hết hạn. Vui lòng đặt lịch mới.');
  }
  return task;
}

export async function readScheduleAndService(
  systemRepo: SystemRepository,
  appointment: Appointment
): Promise<{ schedule: WithId<Schedule>; service: WithId<HealthcareService> }> {
  const slotRef = appointment.slot?.[0];
  const serviceRef = appointment.serviceType
    ?.map((concept) => getExtension(concept, ServiceTypeReferenceURI)?.valueReference)
    .find(Boolean) as Reference<HealthcareService> | undefined;
  if (!slotRef || !serviceRef) {
    throw ruleError('Không tìm thấy lịch làm việc của bác sĩ cho lịch hẹn này');
  }
  const slot = await systemRepo.readResource<Slot>('Slot', resolveId(slotRef) as string);
  const [schedule, service] = await Promise.all([
    systemRepo.readReference<Schedule>(slot.schedule),
    systemRepo.readReference<HealthcareService>(serviceRef),
  ]);
  return { schedule, service };
}

async function checkAvailable(
  systemRepo: SystemRepository,
  schedule: WithId<Schedule>,
  service: WithId<HealthcareService>,
  appointment: WithId<Appointment>,
  start: Date,
  minutes: number
): Promise<void> {
  const found = await findAvailableAppointments(systemRepo, {
    schedules: [withPath({ reference: getReferenceString(schedule) }, 'schedule')],
    healthcareService: { reference: getReferenceString(service) },
    ignoreAppointment: withPath({ reference: getReferenceString(appointment) }, 'appointment'),
    searchRange: { start, end: new Date(start.getTime() + minutes * 60_000) },
    pageSize: 1,
  });
  if (!found.some((a) => a.start && new Date(a.start).getTime() === start.getTime())) {
    throw ruleError(`${formatClinicTime(start.toISOString())}: ${SLOT_TAKEN_MESSAGE}`);
  }
}
