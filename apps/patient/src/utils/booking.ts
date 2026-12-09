// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient, WithId } from '@medplum/core';
import type { Appointment, Bundle, Communication, Slot, Task } from '@medplum/fhirtypes';

// Must match packages/server/src/booking/constants.ts
export const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';
const EXPIRES_AT_URL = `${BOOKING_SYSTEM}/expires-at`;
const REPLACES_URL = `${BOOKING_SYSTEM}/replaces`;
const PROPOSED_TIME_CODE = 'proposed-time';
export const OTHER_CANCEL_REASON = 'other';
export const CANCEL_REASONS: readonly { readonly value: string; readonly label: string }[] = [
  { value: 'schedule-conflict', label: 'Bận việc, trùng lịch' },
  { value: 'feeling-better', label: 'Đã đỡ, không cần khám' },
  { value: 'other-clinic', label: 'Đã khám ở nơi khác' },
  { value: 'travel-difficulty', label: 'Khó đi lại' },
  { value: 'cost', label: 'Lo ngại chi phí' },
  { value: OTHER_CANCEL_REASON, label: 'Lý do khác' },
];

/** Patients can book this many days ahead. */
export const DAYS_AHEAD = 14;
const DAY_MS = 24 * 3600 * 1000;

export interface BookingSettings {
  readonly confirmTimeoutMinutes: number;
  readonly minLeadMinutes: number;
  /** A confirmed visit can be cancelled or moved only this many hours or more before it. */
  readonly changeMinHours: number;
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  confirmTimeoutMinutes: 60,
  minLeadMinutes: 60,
  changeMinHours: 24,
};

export function getBookingSettings(medplum: MedplumClient): Promise<BookingSettings> {
  return medplum
    .get<Partial<BookingSettings>>('booking/settings')
    .then((settings) => ({ ...DEFAULT_BOOKING_SETTINGS, ...settings }))
    .catch(() => DEFAULT_BOOKING_SETTINGS);
}

/**
 * Finds the times a doctor is free for a service, from the minimum lead time to DAYS_AHEAD days.
 * @param medplum - The Medplum client.
 * @param schedule - Reference string of the doctor's Schedule.
 * @param service - Reference string of the HealthcareService.
 * @param settings - The booking settings.
 * @returns The free start times, earliest first.
 */
export async function findFreeTimes(
  medplum: MedplumClient,
  schedule: string,
  service: string,
  settings: BookingSettings
): Promise<string[]> {
  // Times closer than the minimum lead time cannot be booked
  const from = Date.now() + settings.minLeadMinutes * 60 * 1000;
  const url = medplum.fhirUrl('Appointment', '$find');
  url.searchParams.set('start', new Date(from).toISOString());
  url.searchParams.set('end', new Date(from + DAYS_AHEAD * DAY_MS).toISOString());
  url.searchParams.set('service-type-reference', service);
  url.searchParams.set('schedule', schedule);
  url.searchParams.set('_count', '1000');
  const bundle = await medplum.get<Bundle<Appointment>>(url, { cache: 'reload' });
  return bundle.entry?.map((e) => e.resource?.start as string) ?? [];
}

/**
 * Cancels a visit, or takes back a reschedule request.
 * @param medplum - The Medplum client.
 * @param appointment - The appointment.
 * @param reasonCode - One of CANCEL_REASONS. Not needed to take back a reschedule request.
 * @param note - What the patient wrote.
 * @returns The cancelled appointment.
 */
export function cancelBooking(
  medplum: MedplumClient,
  appointment: Appointment,
  reasonCode?: string,
  note?: string
): Promise<WithId<Appointment>> {
  return medplum.post(`booking/${appointment.id}/cancel`, { reasonCode, note });
}

export function requestReschedule(
  medplum: MedplumClient,
  appointment: Appointment,
  start: string
): Promise<WithId<Appointment>> {
  return medplum.post(`booking/${appointment.id}/reschedule`, { start });
}

/**
 * Returns the visit a reschedule request would replace.
 * @param appointment - The appointment.
 * @returns The reference string, if the appointment is a reschedule request.
 */
export function getReplacedReference(appointment: Appointment): string | undefined {
  return appointment.extension?.find((e) => e.url === REPLACES_URL)?.valueReference?.reference;
}

/**
 * Returns whether the patient can still cancel or move a visit themselves. A confirmed visit must
 * be at least `changeMinHours` away; a pending one can always be cancelled.
 * @param appointment - The appointment.
 * @param settings - The booking settings.
 * @param now - The current time.
 * @returns True if the patient can change it.
 */
export function canChange(appointment: Appointment, settings: BookingSettings, now: number): boolean {
  if (appointment.status === 'pending') {
    return true;
  }
  const start = new Date(appointment.start as string).getTime();
  return appointment.status === 'booked' && start - now >= settings.changeMinHours * 3600 * 1000;
}

export interface BookingTarget {
  /** Reference string of the doctor's Schedule. */
  readonly schedule: string;
  /** Reference string of the HealthcareService. */
  readonly service: string;
}

/**
 * Finds the doctor's schedule and the service of a visit, to look for other free times.
 * @param medplum - The Medplum client.
 * @param appointment - The appointment.
 * @returns The schedule and service, or undefined if the appointment does not record them.
 */
export async function getBookingTarget(
  medplum: MedplumClient,
  appointment: Appointment
): Promise<BookingTarget | undefined> {
  const service = getServiceReference(appointment);
  const slotRef = appointment.slot?.[0];
  if (!service || !slotRef) {
    return undefined;
  }
  const slot = await medplum.readReference<Slot>(slotRef);
  const schedule = slot.schedule?.reference;
  return schedule ? { schedule, service } : undefined;
}

function getServiceReference(appointment: Appointment): string | undefined {
  return appointment.serviceType
    ?.flatMap((c) => c.extension ?? [])
    .find((e) => e.valueReference?.reference?.startsWith('HealthcareService/'))?.valueReference?.reference;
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
/**
 * Lists times other patients have taken with a doctor, which the patient can wait for.
 * @param medplum - The Medplum client.
 * @param scheduleId - The doctor's schedule.
 * @returns The start times, earliest first.
 */
export function getTakenTimes(medplum: MedplumClient, scheduleId: string): Promise<string[]> {
  return medplum.get<string[]>(`booking/taken?scheduleId=${encodeURIComponent(scheduleId)}`, { cache: 'reload' });
}

export function getWaitlist(medplum: MedplumClient): Promise<WithId<Task>[]> {
  return medplum.get<WithId<Task>[]>('booking/waitlist', { cache: 'reload' });
}

export function joinWaitlist(
  medplum: MedplumClient,
  input: { scheduleId: string; serviceId: string; start: string; reason: string }
): Promise<WithId<Task>> {
  return medplum.post('booking/waitlist', input);
}

export function leaveWaitlist(medplum: MedplumClient, task: Task): Promise<WithId<Task>> {
  return medplum.post(`booking/waitlist/${task.id}/cancel`, {});
}

export function answerReferral(medplum: MedplumClient, task: Task, accept: boolean): Promise<unknown> {
  return medplum.post(`booking/waitlist/${task.id}/referral/${accept ? 'accept' : 'decline'}`, {});
}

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
      return appointment.cancelationReason?.text ? `Bạn đã hủy: ${appointment.cancelationReason.text}` : 'Bạn đã hủy';
    case 'patient-rescheduled':
      return appointment.cancelationReason?.text ?? 'Đã đổi sang giờ khác';
    case 'reschedule-declined':
      return appointment.cancelationReason?.text ?? 'Bác sĩ từ chối đổi lịch';
    case 'reschedule-withdrawn':
      return 'Bạn đã rút yêu cầu đổi lịch';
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
  const service = getServiceReference(appointment);
  if (doctor) {
    params.set('doctor', doctor);
  }
  if (service) {
    params.set('service', service.split('/')[1]);
  }
  return params.toString();
}
