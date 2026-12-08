// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import {
  createReference,
  forbidden,
  isString,
  normalizeOperationOutcome,
  OperationOutcomeError,
  Operator,
  serviceTypeIncludesService,
  toServiceTypeCodeableConcepts,
} from '@medplum/core';
import type { Appointment, HealthcareService, Patient, Schedule } from '@medplum/fhirtypes';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { getAuthenticatedContext } from '../context';
import { cancelAppointment } from '../fhir/operations/cancel';
import { buildAppointmentSlots, createProposedAppointment } from '../fhir/operations/utils/scheduling';
import { getScheduleSchedulingParameters } from '../fhir/operations/utils/scheduling-parameters';
import type { SystemRepository } from '../fhir/repo';
import { authenticateRequest } from '../oauth/middleware';
import { ruleError } from '../primarydoctor/rules';
import { addMinutes } from '../util/date';
import { withPath } from '../util/withpath';
import { createBookingTasks } from './tasks';

const MAX_REASON_LENGTH = 1000;
const MAX_PENDING = 3;

export const bookingRouter = Router();
bookingRouter.use(authenticateRequest);

// Requests an appointment. It stays pending, with the time reserved, until the doctor confirms it.
bookingRouter.post('/', async (req: Request, res: Response) => {
  const { systemRepo, projectId, patientId } = requirePatient();
  const { scheduleId, serviceId, start } = req.body;
  const reason = isString(req.body.reason) ? req.body.reason.trim() : '';
  if (!isString(scheduleId) || !isString(serviceId)) {
    throw ruleError('Vui lòng chọn loại khám và bác sĩ');
  }
  const startDate = new Date(isString(start) ? start : Number.NaN);
  if (!(startDate.getTime() > Date.now())) {
    throw ruleError('Vui lòng chọn một giờ khám trong tương lai');
  }
  if (!reason || reason.length > MAX_REASON_LENGTH) {
    throw ruleError(`Vui lòng nhập lý do khám, tối đa ${MAX_REASON_LENGTH} ký tự`);
  }

  const [patient, schedule, service] = await Promise.all([
    systemRepo.readResource<Patient>('Patient', patientId),
    systemRepo.readResource<Schedule>('Schedule', scheduleId),
    systemRepo.readResource<HealthcareService>('HealthcareService', serviceId),
  ]);
  if (
    schedule.meta?.project !== projectId ||
    service.meta?.project !== projectId ||
    !serviceTypeIncludesService(schedule.serviceType, service)
  ) {
    throw ruleError('Bác sĩ này không nhận loại khám bạn chọn');
  }
  if ((await countPending(systemRepo, patient)) >= MAX_PENDING) {
    throw ruleError(`Bạn đang có ${MAX_PENDING} lịch hẹn chờ xác nhận. Hãy chờ bác sĩ xác nhận hoặc hủy bớt.`);
  }

  const parameters = getScheduleSchedulingParameters(withPath(schedule, 'Schedule'), withPath(service, 'Service'));
  const interval = { start: startDate, end: addMinutes(startDate, parameters.get('duration')) };
  const proposed: Appointment = {
    resourceType: 'Appointment',
    meta: { project: projectId },
    status: 'proposed',
    start: interval.start.toISOString(),
    end: interval.end.toISOString(),
    created: new Date().toISOString(),
    serviceType: toServiceTypeCodeableConcepts(service),
    reasonCode: [{ text: reason }],
    participant: [
      ...schedule.actor.map((actor) => ({ actor, required: 'required', status: 'needs-action' }) as const),
      { actor: createReference(patient), status: 'accepted' },
    ],
    contained: buildAppointmentSlots({ schedule, parameters, interval }),
  };

  try {
    const appointment = await systemRepo.withTransaction(
      async (txRepo) => {
        // Cloned because the transaction may run again, and creating the appointment changes its input
        const input = withPath(structuredClone(proposed), 'Appointment');
        const bundle = await createProposedAppointment(txRepo, input, (appointment, slots) => {
          appointment.status = 'pending';
          for (const slot of slots) {
            slot.meta = { project: projectId };
            if (slot.status === 'busy') {
              slot.status = 'busy-tentative';
            }
          }
        });
        const created = bundle.entry?.[0]?.resource as WithId<Appointment>;
        await createBookingTasks(txRepo, created);
        return created;
      },
      {
        serializable: true,
        resourceTypes: ['Appointment', 'HealthcareService', 'Schedule', 'Slot', 'Task'],
        source: 'booking',
      }
    );
    res.status(201).json(appointment);
  } catch (err) {
    if (normalizeOperationOutcome(err).issue[0]?.details?.text === 'Requested time slot is not available') {
      throw ruleError('Giờ này không còn trống. Vui lòng chọn giờ khác.');
    }
    throw err;
  }
});

bookingRouter.post('/:id/cancel', async (req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  const appointment = await systemRepo.readResource<Appointment>('Appointment', req.params.id as string);
  if (!appointment.participant.some((p) => p.actor?.reference === `Patient/${patientId}`)) {
    throw new OperationOutcomeError(forbidden);
  }
  if (appointment.status !== 'pending' && appointment.status !== 'booked') {
    throw ruleError('Không thể hủy lịch hẹn này');
  }
  if (!appointment.start || new Date(appointment.start).getTime() <= Date.now()) {
    throw ruleError('Không thể hủy lịch hẹn đã qua');
  }
  res.json(await cancelAppointment(systemRepo, appointment.id, { text: 'Bệnh nhân hủy' }));
});

function requirePatient(): { systemRepo: SystemRepository; projectId: string; patientId: string } {
  const { repo, project } = getAuthenticatedContext();
  const [resourceType, patientId] = repo.getAuthor().reference?.split('/') ?? [];
  if (resourceType !== 'Patient') {
    throw new OperationOutcomeError(forbidden);
  }
  return { systemRepo: repo.getSystemRepo(), projectId: project.id, patientId };
}

async function countPending(systemRepo: SystemRepository, patient: WithId<Patient>): Promise<number> {
  const pending = await systemRepo.searchResources<Appointment>({
    resourceType: 'Appointment',
    filters: [
      { code: 'patient', operator: Operator.EQUALS, value: `Patient/${patient.id}` },
      { code: 'status', operator: Operator.EQUALS, value: 'pending' },
      { code: 'date', operator: Operator.GREATER_THAN, value: new Date().toISOString() },
    ],
    count: MAX_PENDING,
  });
  return pending.length;
}
