// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, getReferenceString, Operator } from '@medplum/core';
import type { Appointment, Practitioner, Reference, Task } from '@medplum/fhirtypes';
import type { Repository, SystemRepository } from '../fhir/repo';
import { BOOKING_SYSTEM, CONFIRM_CODE, formatClinicTime, getExpiresAt, getReplacedReference } from './constants';

const CLOSED_STATUSES = ['completed', 'cancelled', 'rejected', 'failed'];

/**
 * Gives each doctor of a pending appointment a task to confirm it, due when the appointment expires.
 * @param systemRepo - The repository, inside the transaction that creates the appointment.
 * @param appointment - The pending appointment.
 */
export async function createBookingTasks(
  systemRepo: SystemRepository,
  appointment: WithId<Appointment>
): Promise<void> {
  const actors = appointment.participant.map((p) => p.actor);
  const patient = actors.find((a) => a?.reference?.startsWith('Patient/'));
  const due = getExpiresAt(appointment)?.toISOString() ?? appointment.start;
  const replaced = getReplacedReference(appointment);
  // A reschedule request uses the same task, so it expires and closes like any pending booking
  const replacedStart = replaced
    ? (await systemRepo.readReference<Appointment>({ reference: replaced })).start
    : undefined;
  for (const doctor of actors.filter((a) => a?.reference?.startsWith('Practitioner/'))) {
    await systemRepo.createResource<Task>({
      resourceType: 'Task',
      meta: { project: appointment.meta?.project },
      status: 'requested',
      intent: 'order',
      priority: 'routine',
      code: {
        coding: [{ system: BOOKING_SYSTEM, code: CONFIRM_CODE }],
        text: replaced ? 'Duyệt yêu cầu đổi lịch' : 'Xác nhận lịch hẹn',
      },
      description: replaced
        ? `Bệnh nhân xin đổi lịch từ ${formatClinicTime(replacedStart)} sang ${formatClinicTime(appointment.start)}. ` +
          'Yêu cầu tự hủy nếu chưa được duyệt trước hạn; lịch cũ vẫn giữ nguyên.'
        : 'Lịch hẹn tự hủy nếu chưa được xác nhận trước hạn.',
      focus: createReference(appointment),
      for: patient,
      requester: patient as Task['requester'],
      owner: doctor as Reference<Practitioner>,
      authoredOn: new Date().toISOString(),
      restriction: { period: { end: due } },
    });
  }
}

/**
 * Closes the tasks of an appointment that was confirmed or cancelled.
 * @param repo - The repository, inside the transaction that updates the appointment.
 * @param appointment - The appointment.
 * @param status - The final status of the tasks.
 */
export async function closeBookingTasks(
  repo: Repository,
  appointment: WithId<Appointment>,
  status: 'completed' | 'cancelled'
): Promise<void> {
  // The person confirming or cancelling may not have access to tasks
  const systemRepo = repo.getSystemRepo();
  const tasks = await systemRepo.searchResources<Task>({
    resourceType: 'Task',
    filters: [
      { code: 'focus', operator: Operator.EQUALS, value: getReferenceString(appointment) },
      { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${CONFIRM_CODE}` },
    ],
  });
  for (const task of tasks) {
    if (!CLOSED_STATUSES.includes(task.status)) {
      await systemRepo.updateResource<Task>({
        ...task,
        status,
        ...(status === 'cancelled' && appointment.cancelationReason && { statusReason: appointment.cancelationReason }),
        lastModified: new Date().toISOString(),
      });
    }
  }
}
