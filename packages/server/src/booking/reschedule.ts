// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { badRequest, getReferenceString, OperationOutcomeError, Operator } from '@medplum/core';
import type { Appointment, Patient, Reference } from '@medplum/fhirtypes';
import { cancelAppointment } from '../fhir/operations/cancel';
import type { Repository, SystemRepository } from '../fhir/repo';
import { ruleError } from '../primarydoctor/rules';
import type { BookingSettings } from './constants';
import {
  BOOKING_SYSTEM,
  formatClinicTime,
  getReplacedReference,
  hasBookingTag,
  PATIENT_BOOKING_TAG,
  PATIENT_RESCHEDULED_REASON,
  RESCHEDULE_DECLINED_REASON,
  RESCHEDULE_WITHDRAWN_REASON,
} from './constants';
import { createPatientAppointment } from './create';
import type { Notice } from './notify';
import { createNotice, emailNotice } from './notify';
import { readScheduleAndService } from './proposals';

const HOUR = 3600_000;

/*
 * A patient moves a confirmed visit by asking for a new time with the same doctor and service.
 * The request is a pending appointment at the new time, holding that time, with an extension
 * pointing at the visit it replaces. The doctor approves it with Appointment/$confirm, which also
 * cancels the old visit, or declines it, which leaves the old visit as it was. If nobody answers,
 * the request expires like any pending booking and the old visit stays.
 */

/**
 * Throws if a confirmed visit is too close to cancel or move.
 * @param appointment - The visit.
 * @param settings - The booking settings of the project.
 * @param action - What the patient wants to do, for the message.
 */
export function checkChangeAllowed(appointment: Appointment, settings: BookingSettings, action: 'hủy' | 'đổi'): void {
  if (appointment.status !== 'booked') {
    return;
  }
  const left = new Date(appointment.start as string).getTime() - Date.now();
  if (left < settings.changeMinHours * HOUR) {
    throw ruleError(
      `Chỉ ${action} được lịch đã xác nhận trước giờ khám ít nhất ${settings.changeMinHours} giờ. ` +
        'Vui lòng liên hệ phòng khám.'
    );
  }
}

/**
 * Lists the open requests to move a visit.
 * @param systemRepo - The system repository.
 * @param patientId - The patient.
 * @param appointment - The visit.
 * @returns The pending reschedule requests.
 */
export async function findRescheduleRequests(
  systemRepo: SystemRepository,
  patientId: string,
  appointment: WithId<Appointment>
): Promise<WithId<Appointment>[]> {
  const pending = await systemRepo.searchResources<Appointment>({
    resourceType: 'Appointment',
    filters: [
      { code: 'patient', operator: Operator.EQUALS, value: `Patient/${patientId}` },
      { code: 'status', operator: Operator.EQUALS, value: 'pending' },
    ],
    count: 100,
  });
  const reference = getReferenceString(appointment);
  return pending.filter((a) => getReplacedReference(a) === reference);
}

export interface RescheduleInput {
  readonly projectId: string;
  readonly patientId: string;
  readonly appointment: WithId<Appointment>;
  readonly start: Date;
  readonly settings: BookingSettings;
}

/**
 * Asks the doctor to move a confirmed visit to another time.
 * @param systemRepo - The system repository.
 * @param input - The visit and the new time.
 * @returns The request: a pending appointment at the new time.
 */
export async function requestReschedule(
  systemRepo: SystemRepository,
  input: RescheduleInput
): Promise<WithId<Appointment>> {
  const { appointment, start, settings, patientId } = input;
  if (appointment.status !== 'booked' || !hasBookingTag(appointment, PATIENT_BOOKING_TAG)) {
    throw ruleError('Chỉ đổi được lịch hẹn đã được bác sĩ xác nhận');
  }
  checkChangeAllowed(appointment, settings, 'đổi');
  if (start.getTime() === new Date(appointment.start as string).getTime()) {
    throw ruleError('Vui lòng chọn một giờ khác giờ hiện tại');
  }
  if ((await findRescheduleRequests(systemRepo, patientId, appointment)).length > 0) {
    throw ruleError('Bạn đã gửi yêu cầu đổi lịch hẹn này. Vui lòng chờ bác sĩ duyệt hoặc rút yêu cầu.');
  }
  const [patient, { schedule, service }] = await Promise.all([
    systemRepo.readResource<Patient>('Patient', patientId),
    readScheduleAndService(systemRepo, appointment),
  ]);
  return createPatientAppointment(systemRepo, {
    projectId: input.projectId,
    patient,
    schedule,
    service,
    start,
    reasonCode: appointment.reasonCode,
    status: 'pending',
    expiresAt: new Date(Date.now() + settings.confirmTimeoutMinutes * 60_000),
    replaces: appointment,
  });
}

/**
 * Checks, before a reschedule request is confirmed, that the visit it replaces is still booked.
 * @param repo - The repository, inside the confirming transaction.
 * @param request - The appointment being confirmed.
 * @returns The visit it replaces, or undefined if the appointment is not a reschedule request.
 */
export async function readReplacedAppointment(
  repo: Repository,
  request: Appointment
): Promise<WithId<Appointment> | undefined> {
  const reference = getReplacedReference(request);
  if (!reference) {
    return undefined;
  }
  // The doctor may not be able to read every appointment of the patient
  const replaced = await repo.getSystemRepo().readReference<Appointment>({ reference });
  if (replaced.status !== 'booked') {
    throw new OperationOutcomeError(
      badRequest('Lịch hẹn cũ không còn hiệu lực nên không thể đổi. Vui lòng từ chối yêu cầu này.')
    );
  }
  return replaced;
}

/**
 * After a reschedule request is confirmed: cancels the visit it replaces and tells the patient.
 * @param repo - The repository, inside the confirming transaction.
 * @param request - The confirmed request.
 * @param replaced - The visit it replaces.
 * @returns The notice to email once the transaction commits.
 */
export async function completeReschedule(
  repo: Repository,
  request: WithId<Appointment>,
  replaced: WithId<Appointment>
): Promise<Notice | undefined> {
  const systemRepo = repo.getSystemRepo();
  await cancelAppointment(systemRepo, replaced.id, {
    coding: [{ system: BOOKING_SYSTEM, code: PATIENT_RESCHEDULED_REASON }],
    text: `Đã đổi sang ${formatClinicTime(request.start)}`,
  });
  const patient = getPatient(request);
  if (!patient) {
    return undefined;
  }
  const notice: Notice = {
    patient,
    code: 'rescheduled',
    about: request,
    subject: 'Bác sĩ đã duyệt đổi lịch',
    text: `Lịch khám của bạn đã được đổi từ ${formatClinicTime(replaced.start)} sang ${formatClinicTime(request.start)}.`,
  };
  await createNotice(systemRepo, request.meta?.project, notice);
  return notice;
}

/**
 * The doctor declines a reschedule request. The old visit stays booked.
 * @param systemRepo - The system repository.
 * @param request - The pending reschedule request.
 * @param reason - Optional explanation for the patient.
 * @returns The cancelled request.
 */
export async function declineReschedule(
  systemRepo: SystemRepository,
  request: WithId<Appointment>,
  reason: string
): Promise<WithId<Appointment>> {
  if (request.status !== 'pending' || !getReplacedReference(request)) {
    throw ruleError('Đây không phải yêu cầu đổi lịch đang chờ duyệt');
  }
  const patient = getPatient(request);
  const replaced = await systemRepo.readReference<Appointment>({ reference: getReplacedReference(request) });
  const notice: Notice | undefined = patient && {
    patient,
    code: 'reschedule-declined',
    about: request,
    subject: 'Bác sĩ không đồng ý đổi lịch',
    text:
      `Bác sĩ không đổi được lịch sang ${formatClinicTime(request.start)}` +
      `${reason ? `. Lý do: ${reason}` : ''}. Lịch cũ lúc ${formatClinicTime(replaced.start)} vẫn giữ nguyên.`,
  };
  const cancelled = await systemRepo.withTransaction(
    async (txRepo) => {
      const current = await txRepo.readResource<Appointment>('Appointment', request.id);
      if (current.status !== 'pending') {
        throw ruleError('Yêu cầu đổi lịch này đã được xử lý');
      }
      const result = await cancelAppointment(txRepo, current.id, {
        coding: [{ system: BOOKING_SYSTEM, code: RESCHEDULE_DECLINED_REASON }],
        text: reason ? `Bác sĩ từ chối đổi lịch: ${reason}` : 'Bác sĩ từ chối đổi lịch',
      });
      if (notice) {
        await createNotice(txRepo, current.meta?.project, notice);
      }
      return result;
    },
    {
      serializable: true,
      resourceTypes: ['Appointment', 'Slot', 'Task', 'Communication'],
      source: 'booking.reschedule-decline',
    }
  );
  if (notice) {
    await emailNotice(systemRepo, cancelled.meta?.project, notice);
  }
  return cancelled;
}

/**
 * The patient takes back a reschedule request. The old visit stays booked.
 * @param systemRepo - The system repository.
 * @param request - The pending reschedule request.
 * @returns The cancelled request.
 */
export function withdrawReschedule(
  systemRepo: SystemRepository,
  request: WithId<Appointment>
): Promise<WithId<Appointment>> {
  return cancelAppointment(systemRepo, request.id, {
    coding: [{ system: BOOKING_SYSTEM, code: RESCHEDULE_WITHDRAWN_REASON }],
    text: 'Bệnh nhân rút yêu cầu đổi lịch',
  });
}

function getPatient(appointment: Appointment): Reference<Patient> | undefined {
  const actor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Patient/'))?.actor;
  return actor ? { reference: getReferenceString(actor) } : undefined;
}
