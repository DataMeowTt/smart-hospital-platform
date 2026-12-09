// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import {
  createReference,
  getReferenceString,
  normalizeOperationOutcome,
  serviceTypeIncludesService,
  toServiceTypeCodeableConcepts,
} from '@medplum/core';
import type { Appointment, CodeableConcept, Extension, HealthcareService, Patient, Schedule } from '@medplum/fhirtypes';
import { buildAppointmentSlots, createProposedAppointment } from '../fhir/operations/utils/scheduling';
import { getScheduleSchedulingParameters } from '../fhir/operations/utils/scheduling-parameters';
import type { SystemRepository } from '../fhir/repo';
import { ruleError } from '../primarydoctor/rules';
import { addMinutes } from '../util/date';
import { withPath } from '../util/withpath';
import { BOOKING_SYSTEM, EXPIRES_AT_URL, PATIENT_BOOKING_TAG, REPLACES_URL } from './constants';
import { createBookingTasks } from './tasks';

export const SLOT_TAKEN_MESSAGE = 'Giờ này không còn trống. Vui lòng chọn giờ khác.';

export interface PatientAppointmentInput {
  readonly projectId: string;
  readonly patient: WithId<Patient>;
  readonly schedule: WithId<Schedule>;
  readonly service: WithId<HealthcareService>;
  readonly start: Date;
  readonly reasonCode?: CodeableConcept[];
  /**
   * pending: the patient asked for this time; it is held until a doctor confirms it or it expires.
   * booked: a doctor already offered this time.
   */
  readonly status: 'pending' | 'booked';
  /** When a pending appointment expires. */
  readonly expiresAt?: Date;
  /** For a reschedule request: the booked appointment it replaces once a doctor confirms it. */
  readonly replaces?: WithId<Appointment>;
}

/**
 * Returns how long a visit for this service on this schedule lasts.
 * @param schedule - The schedule.
 * @param service - The service.
 * @returns The duration in minutes.
 */
export function getVisitMinutes(schedule: WithId<Schedule>, service: WithId<HealthcareService>): number {
  return getScheduleSchedulingParameters(withPath(schedule, 'Schedule'), withPath(service, 'Service')).get('duration');
}

export function checkScheduleOffersService(
  projectId: string,
  schedule: WithId<Schedule>,
  service: WithId<HealthcareService>
): void {
  if (
    schedule.meta?.project !== projectId ||
    service.meta?.project !== projectId ||
    schedule.active === false ||
    service.active === false ||
    !serviceTypeIncludesService(schedule.serviceType, service)
  ) {
    throw ruleError('Bác sĩ này không nhận loại khám bạn chọn');
  }
}

/**
 * Creates an appointment for a patient, with the slots it takes. A pending appointment also gets
 * a task for each doctor to confirm it.
 * @param systemRepo - The system repository. Runs in its own serializable transaction.
 * @param input - The appointment to create.
 * @returns The created appointment.
 */
export async function createPatientAppointment(
  systemRepo: SystemRepository,
  input: PatientAppointmentInput
): Promise<WithId<Appointment>> {
  const { projectId, patient, schedule, service, start, status } = input;
  checkScheduleOffersService(projectId, schedule, service);

  const parameters = getScheduleSchedulingParameters(withPath(schedule, 'Schedule'), withPath(service, 'Service'));
  const interval = { start, end: addMinutes(start, parameters.get('duration')) };
  const pending = status === 'pending';
  const extension: Extension[] = [];
  if (pending && input.expiresAt) {
    extension.push({ url: EXPIRES_AT_URL, valueDateTime: input.expiresAt.toISOString() });
  }
  if (input.replaces) {
    extension.push({ url: REPLACES_URL, valueReference: { reference: getReferenceString(input.replaces) } });
  }
  const proposed: Appointment = {
    resourceType: 'Appointment',
    meta: { project: projectId, tag: [{ system: BOOKING_SYSTEM, code: PATIENT_BOOKING_TAG }] },
    status: 'proposed',
    start: interval.start.toISOString(),
    end: interval.end.toISOString(),
    created: new Date().toISOString(),
    serviceType: toServiceTypeCodeableConcepts(service),
    reasonCode: input.reasonCode,
    participant: [
      ...schedule.actor.map(
        (actor) => ({ actor, required: 'required', status: pending ? 'needs-action' : 'accepted' }) as const
      ),
      { actor: createReference(patient), status: 'accepted' },
    ],
    extension: extension.length > 0 ? extension : undefined,
    contained: buildAppointmentSlots({ schedule, parameters, interval }),
  };

  try {
    return await systemRepo.withTransaction(
      async (txRepo) => {
        // Cloned because the transaction may run again, and creating the appointment changes its input
        const appointmentInput = withPath(structuredClone(proposed), 'Appointment');
        const bundle = await createProposedAppointment(txRepo, appointmentInput, (appointment, slots) => {
          appointment.status = status;
          for (const slot of slots) {
            slot.meta = { project: projectId };
            if (pending && slot.status === 'busy') {
              slot.status = 'busy-tentative';
            }
          }
        });
        const created = bundle.entry?.[0]?.resource as WithId<Appointment>;
        if (pending) {
          await createBookingTasks(txRepo, created);
        }
        return created;
      },
      {
        serializable: true,
        resourceTypes: ['Appointment', 'HealthcareService', 'Schedule', 'Slot', 'Task'],
        source: 'booking',
      }
    );
  } catch (err) {
    if (normalizeOperationOutcome(err).issue[0]?.details?.text === 'Requested time slot is not available') {
      throw ruleError(SLOT_TAKEN_MESSAGE);
    }
    throw err;
  }
}
