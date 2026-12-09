// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient, WithId } from '@medplum/core';
import type { Appointment, Communication, Task } from '@medplum/fhirtypes';

// Must match packages/server/src/booking/constants.ts
export const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';
const EXPIRES_AT_URL = `${BOOKING_SYSTEM}/expires-at`;
const PROPOSED_TIME_CODE = 'proposed-time';

export interface BookingSettings {
  readonly confirmTimeoutMinutes: number;
  readonly minLeadMinutes: number;
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = { confirmTimeoutMinutes: 60, minLeadMinutes: 60 };

export function getBookingSettings(medplum: MedplumClient): Promise<BookingSettings> {
  return medplum.get<BookingSettings>('booking/settings').catch(() => DEFAULT_BOOKING_SETTINGS);
}

/**
 * Returns the times the doctor proposed that the patient can still choose.
 * @param medplum - The Medplum client.
 * @returns The open proposals.
 */
export function getProposals(medplum: MedplumClient): Promise<WithId<Task>[]> {
  return medplum.get<WithId<Task>[]>('booking/proposals', { cache: 'reload' });
}

export function acceptProposal(medplum: MedplumClient, task: Task, start: string): Promise<WithId<Appointment>> {
  return medplum.post(`booking/proposals/${task.id}/accept`, { start });
}

export function declineProposal(medplum: MedplumClient, task: Task): Promise<WithId<Task>> {
  return medplum.post(`booking/proposals/${task.id}/decline`, {});
}

/**
 * Returns the booking notices of the signed-in patient: reminders, expired bookings and proposals.
 * @param medplum - The Medplum client.
 * @returns The notices, newest first.
 */
export function getNotices(medplum: MedplumClient): Promise<Communication[]> {
  return medplum.get<Communication[]>('booking/notifications', { cache: 'reload' });
}

export function getProposedTimes(task: Task): string[] {
  return (task.input ?? [])
    .filter((i) => i.type.coding?.some((c) => c.system === BOOKING_SYSTEM && c.code === PROPOSED_TIME_CODE))
    .flatMap((i) => (i.valueDateTime ? [i.valueDateTime] : []));
}

/**
 * Returns when a pending appointment is cancelled if no doctor confirms it.
 * @param appointment - The appointment.
 * @returns The time, if the appointment is pending.
 */
export function getExpiresAt(appointment: Appointment): Date | undefined {
  const recorded = appointment.extension?.find((e) => e.url === EXPIRES_AT_URL)?.valueDateTime;
  if (appointment.status !== 'pending' || !recorded) {
    return undefined;
  }
  const expiresAt = new Date(recorded);
  const start = appointment.start ? new Date(appointment.start) : undefined;
  return start && start < expiresAt ? start : expiresAt;
}

/**
 * Explains why the booking flow cancelled an appointment.
 * @param appointment - The appointment.
 * @returns The explanation, or undefined.
 */
export function getCancelReason(appointment: Appointment): string | undefined {
  if (appointment.status !== 'cancelled') {
    return undefined;
  }
  switch (appointment.cancelationReason?.coding?.find((c) => c.system === BOOKING_SYSTEM)?.code) {
    case 'expired':
      return 'Tự hủy: bác sĩ chưa xác nhận kịp';
    case 'rescheduled':
      return 'Bác sĩ đề xuất giờ khác';
    case 'patient-cancelled':
      return 'Bạn đã hủy';
    default:
      return appointment.cancelationReason?.text;
  }
}

/**
 * Formats the time left before a deadline.
 * @param ms - Milliseconds left.
 * @returns For example "còn 42 phút" or "còn 1 giờ 5 phút".
 */
export function formatTimeLeft(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  if (minutes < 60) {
    return `còn ${minutes} phút`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `còn ${hours} giờ ${rest} phút` : `còn ${hours} giờ`;
}

/**
 * Returns the doctor and service of an appointment, to book the same visit again.
 * @param appointment - The appointment.
 * @returns The query string for the booking page.
 */
export function getRebookQuery(appointment: Appointment): string {
  const params = new URLSearchParams();
  const doctor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.reference;
  const service = appointment.serviceType
    ?.flatMap((c) => c.extension ?? [])
    .find((e) => e.valueReference?.reference?.startsWith('HealthcareService/'))?.valueReference?.reference;
  if (doctor) {
    params.set('doctor', doctor);
  }
  if (service) {
    params.set('service', service.split('/')[1]);
  }
  return params.toString();
}
