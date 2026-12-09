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
  Task,
} from '@medplum/fhirtypes';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { getAuthenticatedContext } from '../context';
import { cancelAppointment } from '../fhir/operations/cancel';
import type { SystemRepository } from '../fhir/repo';
import { authenticateRequest } from '../oauth/middleware';
import { ruleError } from '../primarydoctor/rules';
import type { BookingSettings } from './constants';
import {
  BOOKING_SYSTEM,
  CANCEL_REASON_SYSTEM,
  CANCEL_REASONS,
  getBookingSettings,
  getReplacedReference,
  OTHER_CANCEL_REASON,
  PATIENT_CANCELLED_REASON,
} from './constants';
import { createPatientAppointment } from './create';
import { acceptProposal, declineProposal, listProposals, MAX_REASON_LENGTH, proposeTimes } from './proposals';
import {
  checkChangeAllowed,
  declineReschedule,
  findRescheduleRequests,
  requestReschedule,
  withdrawReschedule,
} from './reschedule';
import {
  answerReferral,
  getWaitlistSchedule,
  isWaitlist,
  joinWaitlist,
  leaveWaitlist,
  listDoctorQueue,
  listReferralOptions,
  listTakenTimes,
  listWaitlist,
  referWaitlist,
} from './waitlist';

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
  const { scheduleId, serviceId } = req.body;
  const reason = isString(req.body.reason) ? req.body.reason.trim() : '';
  if (!isString(scheduleId) || !isString(serviceId)) {
    throw ruleError('Vui lòng chọn loại khám và bác sĩ');
  }
  const startDate = parseStart(req.body.start, settings);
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

// Cancels a visit. A confirmed visit can only be cancelled up to `changeMinHours` before it, and the
// patient says why, so the clinic can see why visits are cancelled.
// For a reschedule request, this takes the request back instead, and the old visit stays.
bookingRouter.post('/:id/cancel', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  const appointment = await readPatientAppointment(systemRepo, patientId, req.params.id as string);
  if (appointment.status !== 'pending' && appointment.status !== 'booked') {
    throw ruleError('Không thể hủy lịch hẹn này');
  }
  if (!appointment.start || new Date(appointment.start).getTime() <= Date.now()) {
    throw ruleError('Không thể hủy lịch hẹn đã qua');
  }
  if (getReplacedReference(appointment)) {
    res.json(await withdrawReschedule(systemRepo, appointment));
    return;
  }

  const reasonCode = req.body.reasonCode;
  const note = isString(req.body.note) ? req.body.note.trim() : '';
  if (!isString(reasonCode) || !Object.hasOwn(CANCEL_REASONS, reasonCode)) {
    throw ruleError('Vui lòng chọn lý do hủy');
  }
  if ((reasonCode === OTHER_CANCEL_REASON && !note) || note.length > MAX_REASON_LENGTH) {
    throw ruleError(`Vui lòng ghi rõ lý do, tối đa ${MAX_REASON_LENGTH} ký tự`);
  }
  checkChangeAllowed(appointment, getBookingSettings(project), 'hủy');

  const label = CANCEL_REASONS[reasonCode];
  const cancelled = await cancelAppointment(systemRepo, appointment.id, {
    coding: [
      { system: BOOKING_SYSTEM, code: PATIENT_CANCELLED_REASON },
      { system: CANCEL_REASON_SYSTEM, code: reasonCode, display: label },
    ],
    text: note ? `${label}: ${note}` : label,
  });
  // A request to move this visit goes with it
  for (const request of await findRescheduleRequests(systemRepo, patientId, appointment)) {
    await withdrawReschedule(systemRepo, request);
  }
  res.json(cancelled);
});

// Asks the doctor to move a confirmed visit to another free time, with the same doctor and service.
// The new time is held until the doctor approves or declines, or the request expires.
bookingRouter.post('/:id/reschedule', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  const settings = getBookingSettings(project);
  const appointment = await readPatientAppointment(systemRepo, patientId, req.params.id as string);
  const start = parseStart(req.body.start, settings);
  const patient = await systemRepo.readResource<Patient>('Patient', patientId);
  if ((await countPending(systemRepo, patient)) >= MAX_PENDING) {
    throw ruleError(`Bạn đang có ${MAX_PENDING} lịch hẹn chờ xác nhận. Hãy chờ bác sĩ xác nhận hoặc hủy bớt.`);
  }
  res
    .status(201)
    .json(await requestReschedule(systemRepo, { projectId: project.id, patientId, appointment, start, settings }));
});

// A doctor of the visit, or a project admin, declines a patient's request to move it.
bookingRouter.post('/:id/decline-reschedule', async (req: Request, res: Response) => {
  const { repo, project } = getAuthenticatedContext();
  const systemRepo = repo.getSystemRepo();
  const request = await systemRepo.readResource<Appointment>('Appointment', req.params.id as string);
  if (request.meta?.project !== project.id || !isDoctorOfOrAdmin(request)) {
    throw new OperationOutcomeError(forbidden);
  }
  const reason = isString(req.body.reason) ? req.body.reason.trim() : '';
  if (reason.length > MAX_REASON_LENGTH) {
    throw ruleError(`Lý do tối đa ${MAX_REASON_LENGTH} ký tự`);
  }
  res.json(await declineReschedule(systemRepo, request, reason));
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

// Times other patients have taken with a doctor, which the signed-in patient can wait for.
bookingRouter.get('/taken', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  const scheduleId = req.query.scheduleId;
  if (!isString(scheduleId)) {
    throw ruleError('Vui lòng chọn bác sĩ');
  }
  const schedule = await systemRepo.readResource<Schedule>('Schedule', scheduleId);
  if (schedule.meta?.project !== project.id) {
    throw new OperationOutcomeError(forbidden);
  }
  res.json(await listTakenTimes(systemRepo, patientId, schedule, getBookingSettings(project)));
});

// The taken times the signed-in patient is waiting for.
bookingRouter.get('/waitlist', async (_req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  res.json(await listWaitlist(systemRepo, patientId, true));
});

// The patients waiting for the signed-in doctor's times.
bookingRouter.get('/waitlist/queue', async (req: Request, res: Response) => {
  const { repo, project, profile } = getAuthenticatedContext();
  const isAdmin = repo.isSuperAdmin() || repo.isProjectAdmin();
  const doctor = isAdmin && isString(req.query.doctor) ? req.query.doctor : profile.reference;
  if (!doctor?.startsWith('Practitioner/')) {
    throw new OperationOutcomeError(forbidden);
  }
  res.json(await listDoctorQueue(repo.getSystemRepo(), project.id, doctor));
});

// Other doctors free at the time a patient waits for.
bookingRouter.get('/waitlist/:id/referrals', async (req: Request, res: Response) => {
  const { systemRepo, project, task } = await readDoctorWaitlist(req.params.id as string);
  res.json(await listReferralOptions(systemRepo, project.id, task));
});

// The doctor suggests another doctor; the patient accepts or declines.
bookingRouter.post('/waitlist/:id/refer', async (req: Request, res: Response) => {
  const { systemRepo, project, task, doctor } = await readDoctorWaitlist(req.params.id as string);
  if (!isString(req.body.scheduleId)) {
    throw ruleError('Vui lòng chọn bác sĩ');
  }
  res.json(await referWaitlist(systemRepo, project.id, task, req.body.scheduleId, doctor));
});

bookingRouter.post('/waitlist/:id/referral/accept', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  res.status(201).json(await answerReferral(systemRepo, project.id, patientId, req.params.id as string, true));
});

bookingRouter.post('/waitlist/:id/referral/decline', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  res.json(await answerReferral(systemRepo, project.id, patientId, req.params.id as string, false));
});

// Waits for a taken time. If it frees up, the booking job books it for the first patient waiting.
bookingRouter.post('/waitlist', async (req: Request, res: Response) => {
  const { systemRepo, project, patientId } = requirePatient();
  const { scheduleId, serviceId } = req.body;
  const reason = isString(req.body.reason) ? req.body.reason.trim() : '';
  if (!isString(scheduleId) || !isString(serviceId)) {
    throw ruleError('Vui lòng chọn loại khám và bác sĩ');
  }
  const start = parseStart(req.body.start, getBookingSettings(project));
  if (!reason || reason.length > MAX_REASON_LENGTH) {
    throw ruleError(`Vui lòng nhập lý do khám, tối đa ${MAX_REASON_LENGTH} ký tự`);
  }
  res.status(201).json(await joinWaitlist(systemRepo, project, patientId, { scheduleId, serviceId, start, reason }));
});

bookingRouter.post('/waitlist/:id/cancel', async (req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  res.json(await leaveWaitlist(systemRepo, patientId, req.params.id as string));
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

function parseStart(start: unknown, settings: BookingSettings): Date {
  const startDate = new Date(isString(start) ? start : Number.NaN);
  if (!(startDate.getTime() > Date.now())) {
    throw ruleError('Vui lòng chọn một giờ khám trong tương lai');
  }
  if (startDate.getTime() < Date.now() + settings.minLeadMinutes * 60_000) {
    throw ruleError(`Vui lòng đặt lịch trước giờ khám ít nhất ${settings.minLeadMinutes} phút`);
  }
  return startDate;
}

async function readPatientAppointment(
  systemRepo: SystemRepository,
  patientId: string,
  id: string
): Promise<WithId<Appointment>> {
  const appointment = await systemRepo.readResource<Appointment>('Appointment', id);
  if (!appointment.participant.some((p) => p.actor?.reference === `Patient/${patientId}`)) {
    throw new OperationOutcomeError(forbidden);
  }
  return appointment;
}

function isDoctorOfOrAdmin(appointment: Appointment): boolean {
  const { repo, profile } = getAuthenticatedContext();
  if (repo.isSuperAdmin() || repo.isProjectAdmin()) {
    return true;
  }
  return (
    !!profile.reference?.startsWith('Practitioner/') &&
    appointment.participant.some((p) => p.actor?.reference === profile.reference)
  );
}

async function readDoctorWaitlist(id: string): Promise<{
  systemRepo: SystemRepository;
  project: WithId<Project>;
  task: WithId<Task>;
  doctor: Reference<Practitioner> | undefined;
}> {
  const { repo, project, profile } = getAuthenticatedContext();
  const systemRepo = repo.getSystemRepo();
  const task = await systemRepo.readResource<Task>('Task', id);
  if (!isWaitlist(task) || task.meta?.project !== project.id) {
    throw new OperationOutcomeError(forbidden);
  }
  if (repo.isSuperAdmin() || repo.isProjectAdmin()) {
    return { systemRepo, project, task, doctor: undefined };
  }
  const schedule = await systemRepo.readReference<Schedule>({ reference: getWaitlistSchedule(task) });
  if (!profile.reference?.startsWith('Practitioner/') || schedule.actor[0]?.reference !== profile.reference) {
    throw new OperationOutcomeError(forbidden);
  }
  const doctor = (schedule.actor[0] ?? profile) as Reference<Practitioner>;
  return { systemRepo, project, task, doctor };
}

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
