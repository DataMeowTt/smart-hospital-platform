// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { forbidden, isString, OperationOutcomeError, Operator } from '@medplum/core';
import type {
  Appointment,
  Communication,
  HealthcareService,
  Patient,
  Practitioner,
  Project,
  Reference,
  Schedule,
} from '@medplum/fhirtypes';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { getAuthenticatedContext } from '../context';
import { cancelAppointment } from '../fhir/operations/cancel';
import type { SystemRepository } from '../fhir/repo';
import { authenticateRequest } from '../oauth/middleware';
import { ruleError } from '../primarydoctor/rules';
import { BOOKING_SYSTEM, getBookingSettings, PATIENT_CANCELLED_REASON } from './constants';
import { createPatientAppointment } from './create';
import { acceptProposal, declineProposal, listProposals, MAX_REASON_LENGTH, proposeTimes } from './proposals';

const MAX_PENDING = 3;

export const bookingRouter = Router();
bookingRouter.use(authenticateRequest);

// The booking rules of the project, so the app can show only times that can be booked.
bookingRouter.get('/settings', (_req: Request, res: Response) => {
  const { project } = getAuthenticatedContext();
  res.json(getBookingSettings(project));
});

// Requests an appointment. It stays pending, with the time reserved, until the doctor confirms it.
// If no doctor confirms it in time, it is cancelled and the time is freed.
bookingRouter.post('/', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  const settings = getBookingSettings(project);
  const { scheduleId, serviceId, start } = req.body;
  const reason = isString(req.body.reason) ? req.body.reason.trim() : '';
  if (!isString(scheduleId) || !isString(serviceId)) {
    throw ruleError('Vui lòng chọn loại khám và bác sĩ');
  }
  const startDate = new Date(isString(start) ? start : Number.NaN);
  if (!(startDate.getTime() > Date.now())) {
    throw ruleError('Vui lòng chọn một giờ khám trong tương lai');
  }
  if (startDate.getTime() < Date.now() + settings.minLeadMinutes * 60_000) {
    throw ruleError(`Vui lòng đặt lịch trước giờ khám ít nhất ${settings.minLeadMinutes} phút`);
  }
  if (!reason || reason.length > MAX_REASON_LENGTH) {
    throw ruleError(`Vui lòng nhập lý do khám, tối đa ${MAX_REASON_LENGTH} ký tự`);
  }

  const [patient, schedule, service] = await Promise.all([
    systemRepo.readResource<Patient>('Patient', patientId),
    systemRepo.readResource<Schedule>('Schedule', scheduleId),
    systemRepo.readResource<HealthcareService>('HealthcareService', serviceId),
  ]);
  if ((await countPending(systemRepo, patient)) >= MAX_PENDING) {
    throw ruleError(`Bạn đang có ${MAX_PENDING} lịch hẹn chờ xác nhận. Hãy chờ bác sĩ xác nhận hoặc hủy bớt.`);
  }

  const appointment = await createPatientAppointment(systemRepo, {
    projectId: project.id,
    patient,
    schedule,
    service,
    start: startDate,
    reasonCode: [{ text: reason }],
    status: 'pending',
    expiresAt: new Date(Date.now() + settings.confirmTimeoutMinutes * 60_000),
  });
  res.status(201).json(appointment);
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
  res.json(
    await cancelAppointment(systemRepo, appointment.id, {
      coding: [{ system: BOOKING_SYSTEM, code: PATIENT_CANCELLED_REASON }],
      text: 'Bệnh nhân hủy',
    })
  );
});

// A doctor who cannot make a pending appointment offers up to three other times.
bookingRouter.post('/:id/propose', async (req: Request, res: Response) => {
  const { repo, project, profile } = getAuthenticatedContext();
  const isAdmin = repo.isSuperAdmin() || repo.isProjectAdmin();
  const doctor = profile.reference?.startsWith('Practitioner/') ? (profile as Reference<Practitioner>) : undefined;
  if (!doctor && !isAdmin) {
    throw new OperationOutcomeError(forbidden);
  }
  const starts = req.body.starts;
  if (!Array.isArray(starts) || !starts.every(isString)) {
    throw ruleError('Vui lòng chọn giờ khám đề xuất');
  }
  const task = await proposeTimes(repo.getSystemRepo(), project, getBookingSettings(project), {
    appointmentId: req.params.id as string,
    doctor,
    actingForClinic: isAdmin,
    starts,
    reason: isString(req.body.reason) ? req.body.reason : '',
  });
  res.status(201).json(task);
});

// The proposals the signed-in patient can still answer.
bookingRouter.get('/proposals', async (_req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  res.json(await listProposals(systemRepo, patientId));
});

bookingRouter.post('/proposals/:id/accept', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  if (!isString(req.body.start)) {
    throw ruleError('Vui lòng chọn một trong các giờ bác sĩ đề xuất');
  }
  res
    .status(201)
    .json(await acceptProposal(systemRepo, project.id, patientId, req.params.id as string, req.body.start));
});

bookingRouter.post('/proposals/:id/decline', async (req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  res.json(await declineProposal(systemRepo, patientId, req.params.id as string));
});

// Booking notices for the signed-in patient: reminders, expired bookings and proposals.
bookingRouter.get('/notifications', async (_req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  const notices = await systemRepo.searchResources<Communication>({
    resourceType: 'Communication',
    filters: [
      { code: 'recipient', operator: Operator.EQUALS, value: `Patient/${patientId}` },
      { code: 'category', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|` },
    ],
    sortRules: [{ code: 'sent', descending: true }],
    count: 20,
  });
  res.json(notices);
});

function requirePatient(): { systemRepo: SystemRepository; project: WithId<Project>; patientId: string } {
  const { repo, project } = getAuthenticatedContext();
  const [resourceType, patientId] = repo.getAuthor().reference?.split('/') ?? [];
  if (resourceType !== 'Patient') {
    throw new OperationOutcomeError(forbidden);
  }
  return { systemRepo: repo.getSystemRepo(), project, patientId };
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
