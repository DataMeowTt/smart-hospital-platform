// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, getReferenceString, Operator } from '@medplum/core';
import type { Appointment, AuditEvent, Patient, Project, Reference, ResourceType, Task } from '@medplum/fhirtypes';
import type { SystemRepository } from '../fhir/repo';
import { getLogger } from '../logger';
import { incrementCounter } from '../otel/otel';
import {
  BOOKING_SYSTEM,
  CHOOSE_TIME_CODE,
  CONFIRM_CODE,
  EXPIRED_REASON,
  formatClinicTime,
  getBookingSettings,
  getExpiresAt,
  getReplacedReference,
  hasBookingTag,
  PATIENT_BOOKING_TAG,
  REMINDERS,
} from './constants';
import type { Notice } from './notify';
import { createNotice, emailNotice } from './notify';
import { isExpired } from './proposals';
import { closeBookingTasks } from './tasks';
import { fillWaitlists } from './waitlist';

export interface BookingMaintenanceResult {
  /** Pending appointments cancelled because no doctor confirmed them in time. */
  expired: number;
  /** Proposals closed because the patient did not choose a time in time. */
  proposalsExpired: number;
  /** Reminders sent for booked appointments. */
  reminders: number;
  /** Freed times booked for patients on the waiting list. */
  waitlistBooked: number;
}

const PAGE_SIZE = 1000;

/*
 * Every step reads the current state again inside its own transaction, and writes the very
 * Appointment or Task row that a doctor or patient acting at the same time would also write.
 * REPEATABLE READ then settles each race: the later writer fails with a serialization error,
 * the transaction is retried, and it sees the new state. SERIALIZABLE is not used on purpose:
 * its predicate locks would make unrelated bookings and confirmations fail.
 */
const transactionOptions = (source: string): { resourceTypes: ResourceType[]; source: string } => ({
  resourceTypes: ['Appointment', 'AuditEvent', 'Communication', 'Project', 'Slot', 'Task'],
  source,
});

/**
 * Runs the periodic booking work. Running it twice, or at the same time as a doctor or patient
 * acts, is safe.
 * @param systemRepo - The system repository.
 * @param now - The current time. Tests pass a later time to avoid waiting.
 * @returns What was done.
 */
export async function runBookingMaintenance(
  systemRepo: SystemRepository,
  now: Date = new Date()
): Promise<BookingMaintenanceResult> {
  const result: BookingMaintenanceResult = {
    expired: await expirePendingAppointments(systemRepo, now),
    proposalsExpired: await expireProposals(systemRepo, now),
    reminders: await sendReminders(systemRepo, now),
    // After expiry, so times freed this run go to waiting patients straight away
    waitlistBooked: await fillWaitlists(systemRepo, now),
  };
  incrementCounter('medplum.booking.expired', undefined, result.expired);
  incrementCounter('medplum.booking.proposals_expired', undefined, result.proposalsExpired);
  incrementCounter('medplum.booking.reminders', undefined, result.reminders);
  incrementCounter('medplum.booking.waitlist_booked', undefined, result.waitlistBooked);
  return result;
}

async function findOpenTasks(systemRepo: SystemRepository, code: string): Promise<WithId<Task>[]> {
  const tasks: WithId<Task>[] = [];
  await systemRepo.processAllResources<Task>(
    {
      resourceType: 'Task',
      filters: [
        { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${code}` },
        { code: 'status', operator: Operator.EQUALS, value: 'requested' },
      ],
      count: PAGE_SIZE,
    },
    async (task) => {
      tasks.push(task);
    }
  );
  return tasks;
}

/**
 * Cancels pending appointments that no doctor confirmed before they expired, and frees their time.
 * @param systemRepo - The system repository.
 * @param now - The current time.
 * @returns The number of appointments cancelled.
 */
async function expirePendingAppointments(systemRepo: SystemRepository, now: Date): Promise<number> {
  // Every pending booking has an open confirm task, so the tasks are the index of what may expire.
  // Several doctors can share one appointment, so each appointment is handled once.
  const appointmentRefs = new Map<string, WithId<Task>>();
  for (const task of await findOpenTasks(systemRepo, CONFIRM_CODE)) {
    const ref = task.focus?.reference;
    if (ref?.startsWith('Appointment/') && !appointmentRefs.has(ref)) {
      appointmentRefs.set(ref, task);
    }
  }

  let count = 0;
  for (const [reference, task] of appointmentRefs) {
    try {
      if (await expireAppointment(systemRepo, reference, task, now)) {
        count++;
      }
    } catch (err) {
      getLogger().error('Could not expire pending appointment', { appointment: reference, err });
    }
  }
  return count;
}

async function expireAppointment(
  systemRepo: SystemRepository,
  reference: string,
  task: Task,
  now: Date
): Promise<boolean> {
  let notice: Notice | undefined;
  let projectId: string | undefined;
  const expired = await systemRepo.withTransaction(async (txRepo) => {
    const appointment = await txRepo.readReference<Appointment>({ reference });
    if (appointment.status !== 'pending') {
      return false;
    }
    // Appointments booked before expiry was recorded get the default timeout from when they were booked
    const project = appointment.meta?.project
      ? await txRepo.readResource<Project>('Project', appointment.meta.project)
      : undefined;
    const fallback = task.authoredOn
      ? new Date(new Date(task.authoredOn).getTime() + getBookingSettings(project).confirmTimeoutMinutes * 60_000)
      : undefined;
    const expiresAt = getExpiresAt(appointment, fallback);
    if (!expiresAt || expiresAt.getTime() > now.getTime()) {
      return false;
    }

    const replaced = getReplacedReference(appointment);
    // Same changes as Appointment/$cancel, which cannot run here because it needs SERIALIZABLE
    const cancelled = await txRepo.updateResource<Appointment>({
      ...appointment,
      status: 'cancelled',
      cancelationReason: {
        coding: [{ system: BOOKING_SYSTEM, code: EXPIRED_REASON }],
        text: replaced
          ? 'Bác sĩ chưa duyệt kịp, yêu cầu đổi lịch đã tự hủy'
          : 'Bác sĩ chưa xác nhận kịp, lịch hẹn đã tự hủy',
      },
    });
    for (const slot of appointment.slot ?? []) {
      if (slot.reference?.startsWith('Slot/')) {
        await txRepo.deleteResource('Slot', slot.reference.slice('Slot/'.length));
      }
    }
    await closeBookingTasks(txRepo, cancelled, 'cancelled');
    projectId = cancelled.meta?.project;
    await txRepo.createResource<AuditEvent>({
      resourceType: 'AuditEvent',
      meta: { project: projectId },
      type: { system: BOOKING_SYSTEM, code: EXPIRED_REASON, display: 'Booking expired' },
      action: 'U',
      recorded: new Date().toISOString(),
      outcome: '0',
      outcomeDesc: `Pending appointment was not confirmed by ${expiresAt.toISOString()}`,
      agent: [{ who: { display: 'Booking maintenance' }, requestor: false }],
      source: { observer: { display: 'Medplum booking worker' } },
      entity: [{ what: createReference(cancelled) }],
    });

    const patient = getPatient(cancelled);
    if (patient && replaced) {
      const old = await txRepo.readReference<Appointment>({ reference: replaced });
      notice = {
        patient,
        code: 'expired',
        about: cancelled,
        subject: 'Yêu cầu đổi lịch đã hết hạn',
        text:
          `Bác sĩ chưa duyệt kịp yêu cầu đổi lịch sang ${formatClinicTime(cancelled.start)}. ` +
          `Lịch cũ lúc ${formatClinicTime(old.start)} vẫn giữ nguyên.`,
      };
      await createNotice(txRepo, projectId, notice);
    } else if (patient) {
      notice = {
        patient,
        code: 'expired',
        about: cancelled,
        subject: 'Lịch hẹn đã tự hủy',
        text:
          `Lịch hẹn lúc ${formatClinicTime(cancelled.start)} đã tự hủy vì bác sĩ chưa xác nhận kịp. ` +
          'Giờ này đã được nhường lại. Bạn có thể đặt lịch mới trong ứng dụng.',
      };
      await createNotice(txRepo, projectId, notice);
    }
    return true;
  }, transactionOptions('booking.expire'));
  if (expired && notice) {
    await emailNotice(systemRepo, projectId, notice);
  }
  return expired;
}

/**
 * Closes proposals the patient did not answer in time.
 * @param systemRepo - The system repository.
 * @param now - The current time.
 * @returns The number of proposals closed.
 */
async function expireProposals(systemRepo: SystemRepository, now: Date): Promise<number> {
  let count = 0;
  for (const task of await findOpenTasks(systemRepo, CHOOSE_TIME_CODE)) {
    if (!isExpired(task, now)) {
      continue;
    }
    try {
      let notice: Notice | undefined;
      const closed = await systemRepo.withTransaction(async (txRepo) => {
        const current = await txRepo.readResource<Task>('Task', task.id);
        if (current.status !== 'requested' || !isExpired(current, now)) {
          return false;
        }
        await txRepo.updateResource<Task>({
          ...current,
          status: 'cancelled',
          statusReason: { coding: [{ system: BOOKING_SYSTEM, code: EXPIRED_REASON }], text: 'Hết hạn chọn giờ' },
          lastModified: new Date().toISOString(),
        });
        if (current.owner?.reference?.startsWith('Patient/')) {
          notice = {
            patient: current.owner as Reference<Patient>,
            code: 'proposal-expired',
            subject: 'Đề xuất giờ khám đã hết hạn',
            text: 'Bạn chưa chọn giờ bác sĩ đề xuất nên đề xuất đã hết hạn. Bạn có thể đặt lịch mới trong ứng dụng.',
          };
          await createNotice(txRepo, current.meta?.project, notice);
        }
        return true;
      }, transactionOptions('booking.proposal-expire'));
      if (closed) {
        count++;
        if (notice) {
          await emailNotice(systemRepo, task.meta?.project, notice);
        }
      }
    } catch (err) {
      getLogger().error('Could not expire booking proposal', { task: task.id, err });
    }
  }
  return count;
}

/**
 * Reminds patients of booked appointments 24 hours and 2 hours before. Each reminder is sent once:
 * the appointment is tagged when it is sent. An appointment booked late only gets the nearest one.
 * @param systemRepo - The system repository.
 * @param now - The current time.
 * @returns The number of reminders sent.
 */
async function sendReminders(systemRepo: SystemRepository, now: Date): Promise<number> {
  const longest = Math.max(...REMINDERS.map((r) => r.beforeMs));
  const appointments: WithId<Appointment>[] = [];
  await systemRepo.processAllResources<Appointment>(
    {
      resourceType: 'Appointment',
      filters: [
        { code: 'status', operator: Operator.EQUALS, value: 'booked' },
        { code: '_tag', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${PATIENT_BOOKING_TAG}` },
        { code: 'date', operator: Operator.GREATER_THAN, value: now.toISOString() },
        {
          code: 'date',
          operator: Operator.LESS_THAN_OR_EQUALS,
          value: new Date(now.getTime() + longest).toISOString(),
        },
      ],
      count: PAGE_SIZE,
    },
    async (appointment) => {
      appointments.push(appointment);
    }
  );

  let count = 0;
  for (const appointment of appointments) {
    if (!getDueReminder(appointment, now)) {
      continue;
    }
    try {
      let notice: Notice | undefined;
      const sent = await systemRepo.withTransaction(async (txRepo) => {
        const current = await txRepo.readResource<Appointment>('Appointment', appointment.id);
        const reminder = current.status === 'booked' ? getDueReminder(current, now) : undefined;
        const patient = getPatient(current);
        if (!reminder || !patient) {
          return false;
        }
        // A reminder also covers every earlier one, so the 24 hour one is never sent after the 2 hour one
        const covered: string[] = REMINDERS.filter((r) => r.beforeMs >= reminder.beforeMs).map((r) => r.code);
        const tags =
          current.meta?.tag?.filter((t) => !(t.system === BOOKING_SYSTEM && covered.includes(t.code ?? ''))) ?? [];
        const updated = await txRepo.updateResource<Appointment>({
          ...current,
          meta: { ...current.meta, tag: [...tags, ...covered.map((code) => ({ system: BOOKING_SYSTEM, code }))] },
        });
        const doctor = current.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.display;
        notice = {
          patient,
          code: 'reminder',
          about: updated,
          subject: `Nhắc lịch khám lúc ${formatClinicTime(current.start)}`,
          text:
            `Bạn có lịch khám lúc ${formatClinicTime(current.start)}${doctor ? ` với bác sĩ ${doctor}` : ''}. ` +
            'Vui lòng đến sớm 10 phút. Nếu không đến được, hãy hủy lịch trong ứng dụng để nhường giờ cho người khác.',
        };
        await createNotice(txRepo, current.meta?.project, notice);
        return true;
      }, transactionOptions('booking.reminder'));
      if (sent) {
        count++;
        if (notice) {
          await emailNotice(systemRepo, appointment.meta?.project, notice);
        }
      }
    } catch (err) {
      getLogger().error('Could not send appointment reminder', { appointment: appointment.id, err });
    }
  }
  return count;
}

/**
 * Returns the reminder due now: the nearest window the visit is in, if it was not sent yet.
 * @param appointment - A booked appointment.
 * @param now - The current time.
 * @returns The reminder to send, if any.
 */
export function getDueReminder(appointment: Appointment, now: Date): (typeof REMINDERS)[number] | undefined {
  if (!appointment.start) {
    return undefined;
  }
  const left = new Date(appointment.start).getTime() - now.getTime();
  if (left <= 0) {
    return undefined;
  }
  const nearest = [...REMINDERS].sort((a, b) => a.beforeMs - b.beforeMs).find((r) => left <= r.beforeMs);
  return nearest && !hasBookingTag(appointment, nearest.code) ? nearest : undefined;
}

function getPatient(appointment: Appointment): Reference<Patient> | undefined {
  const actor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Patient/'))?.actor;
  return actor ? { reference: getReferenceString(actor) } : undefined;
}
