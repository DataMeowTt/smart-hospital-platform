// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient, WithId } from '@medplum/core';
import { getExtension, resolveId, ServiceTypeReferenceURI } from '@medplum/core';
import type { Appointment, Slot, Task } from '@medplum/fhirtypes';

// Must match packages/server/src/booking/constants.ts
export const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';
const EXPIRES_AT_URL = `${BOOKING_SYSTEM}/expires-at`;
const REPLACES_URL = `${BOOKING_SYSTEM}/replaces`;
const PATIENT_BOOKING_TAG = 'patient-booking';

/** The doctor may propose at most this many other times. */
export const MAX_PROPOSED_TIMES = 3;

/** Below this many minutes left, the confirmation deadline is shown as urgent. */
export const URGENT_MINUTES = 10;

export function isPatientBooking(appointment: Appointment): boolean {
  return !!appointment.meta?.tag?.some((t) => t.system === BOOKING_SYSTEM && t.code === PATIENT_BOOKING_TAG);
}

/**
 * Returns the confirmed visit a patient asked to move, if this appointment is that request.
 * Confirming the request moves the visit: the server cancels the old one.
 * @param appointment - The appointment.
 * @returns The reference string of the visit it replaces.
 */
export function getReplacedReference(appointment: Appointment): string | undefined {
  return appointment.extension?.find((e) => e.url === REPLACES_URL)?.valueReference?.reference;
}

export function isBookingTask(task: Task): boolean {
  return !!task.code?.coding?.some((c) => c.system === BOOKING_SYSTEM);
}

/**
 * Returns when a pending patient booking is cancelled if no doctor confirms it.
 * @param appointment - The appointment.
 * @returns The deadline, or undefined if the appointment is not waiting for a confirmation.
 */
export function getConfirmDeadline(appointment: Appointment): Date | undefined {
  const recorded = appointment.extension?.find((e) => e.url === EXPIRES_AT_URL)?.valueDateTime;
  if (appointment.status !== 'pending' || !recorded) {
    return undefined;
  }
  const deadline = new Date(recorded);
  const start = appointment.start ? new Date(appointment.start) : undefined;
  return start && start < deadline ? start : deadline;
}

/**
 * Returns the whole minutes left until a deadline, never below zero.
 * @param deadline - The deadline.
 * @param now - The current time.
 * @returns The minutes left.
 */
export function getMinutesLeft(deadline: Date, now: Date): number {
  return Math.max(0, Math.ceil((deadline.getTime() - now.getTime()) / 60_000));
}

export function formatMinutesLeft(minutes: number): string {
  if (minutes <= 0) {
    return 'đã quá hạn';
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `còn ${rest} phút`;
  }
  return rest === 0 ? `còn ${hours} giờ` : `còn ${hours} giờ ${rest} phút`;
}

export interface BookingTarget {
  /** Reference string of the doctor's Schedule. */
  readonly schedule: string;
  /** Reference string of the HealthcareService. */
  readonly service: string;
}

/**
 * Finds the schedule and service a patient booked, to search other free times for them.
 * @param medplum - The Medplum client.
 * @param appointment - The appointment.
 * @returns The schedule and service, or undefined if the appointment does not record them.
 */
export async function getBookingTarget(
  medplum: MedplumClient,
  appointment: Appointment
): Promise<BookingTarget | undefined> {
  const service = appointment.serviceType
    ?.map((concept) => getExtension(concept, ServiceTypeReferenceURI)?.valueReference?.reference)
    .find((ref) => ref?.startsWith('HealthcareService/'));
  const slotRef = appointment.slot?.[0];
  if (!service || !slotRef) {
    return undefined;
  }
  const slot = await medplum.readReference<Slot>(slotRef);
  const schedule = slot.schedule?.reference;
  return schedule ? { schedule, service } : undefined;
}

/**
 * Turns down a patient's request to move a visit. The old visit stays booked.
 * @param medplum - The Medplum client.
 * @param appointment - The pending reschedule request.
 * @param reason - Optional explanation, shown to the patient.
 * @returns The cancelled request.
 */
export async function declineReschedule(
  medplum: MedplumClient,
  appointment: WithId<Appointment>,
  reason: string
): Promise<WithId<Appointment>> {
  const updated = await medplum.post<WithId<Appointment>>(`booking/${appointment.id}/decline-reschedule`, { reason });
  announceCancelled(medplum, updated);
  return updated;
}

/**
 * Announces that the server cancelled an appointment and freed its slots, to refresh other views.
 * @param medplum - The Medplum client.
 * @param appointment - The cancelled appointment.
 */
export function announceCancelled(medplum: MedplumClient, appointment: WithId<Appointment>): void {
  medplum.notifyResourceModified({
    resourceType: 'Appointment',
    operation: 'update',
    id: appointment.id,
    resource: appointment,
  });
  appointment.slot?.forEach((slot) => {
    medplum.notifyResourceModified({ resourceType: 'Slot', operation: 'delete', id: resolveId(slot) });
  });
}

/**
 * Cancels a pending patient booking and offers the patient other times instead.
 * @param medplum - The Medplum client.
 * @param appointment - The pending appointment.
 * @param starts - The proposed start times.
 * @param reason - Why the requested time does not work, shown to the patient.
 * @returns The cancelled appointment.
 */
export async function proposeTimes(
  medplum: MedplumClient,
  appointment: WithId<Appointment>,
  starts: string[],
  reason: string
): Promise<WithId<Appointment>> {
  await medplum.post(`booking/${resolveId(appointment)}/propose`, { starts, reason });
  const updated = await medplum.readResource('Appointment', appointment.id, { cache: 'reload' });
  // The proposal is a custom endpoint, so announce the change to refresh other views.
  medplum.notifyResourceModified({
    resourceType: 'Appointment',
    operation: 'update',
    id: updated.id,
    resource: updated,
  });
  updated.slot?.forEach((slot) => {
    medplum.notifyResourceModified({ resourceType: 'Slot', operation: 'delete', id: resolveId(slot) });
  });
  return updated;
}
