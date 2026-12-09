// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Appointment, Project, Resource } from '@medplum/fhirtypes';

/** Code system for everything the patient booking flow adds to FHIR resources. */
export const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';

/** Task for a doctor: confirm a pending appointment. */
export const CONFIRM_CODE = 'confirm-appointment';
/** Task for a patient: choose one of the times a doctor proposed. */
export const CHOOSE_TIME_CODE = 'choose-time';
/** Task input holding one proposed start time. */
export const PROPOSED_TIME_CODE = 'proposed-time';

/** Tag on appointments created through the patient booking flow. */
export const PATIENT_BOOKING_TAG = 'patient-booking';
/** Extension on a pending appointment: when it is cancelled if no doctor has confirmed it. */
export const EXPIRES_AT_URL = `${BOOKING_SYSTEM}/expires-at`;
/**
 * Extension on a reschedule request: the booked appointment it replaces. The request is a pending
 * appointment at the new time; when a doctor confirms it, the old appointment is cancelled.
 */
export const REPLACES_URL = `${BOOKING_SYSTEM}/replaces`;

/** Appointment.cancelationReason codes. */
export const EXPIRED_REASON = 'expired';
export const RESCHEDULED_REASON = 'rescheduled';
export const PATIENT_CANCELLED_REASON = 'patient-cancelled';
export const PATIENT_RESCHEDULED_REASON = 'patient-rescheduled';
export const RESCHEDULE_DECLINED_REASON = 'reschedule-declined';
export const RESCHEDULE_WITHDRAWN_REASON = 'reschedule-withdrawn';

/** Why a patient cancelled, as a second Appointment.cancelationReason coding, for the clinic's statistics. */
export const CANCEL_REASON_SYSTEM = `${BOOKING_SYSTEM}/cancel-reason`;
export const OTHER_CANCEL_REASON = 'other';
export const CANCEL_REASONS: Readonly<Record<string, string>> = {
  'schedule-conflict': 'Bận việc, trùng lịch',
  'feeling-better': 'Đã đỡ, không cần khám',
  'other-clinic': 'Đã khám ở nơi khác',
  'travel-difficulty': 'Khó đi lại',
  cost: 'Lo ngại chi phí',
  [OTHER_CANCEL_REASON]: 'Lý do khác',
};

/** Communication.category codes for notices sent to patients. */
export type BookingNotice =
  'reminder' | 'expired' | 'proposal' | 'proposal-expired' | 'rescheduled' | 'reschedule-declined' | 'waitlist';

/** Appointment tags that mark a reminder as sent. */
export const REMINDERS = [
  { code: 'reminder-2h', beforeMs: 2 * 3600_000, label: '2 giờ' },
  { code: 'reminder-24h', beforeMs: 24 * 3600_000, label: '24 giờ' },
] as const;

const CONFIRM_TIMEOUT_SETTING = 'bookingConfirmTimeoutMinutes';
const MIN_LEAD_SETTING = 'bookingMinLeadMinutes';
const DEFAULT_CONFIRM_TIMEOUT_MINUTES = 60;
const CHANGE_MIN_HOURS_SETTING = 'bookingChangeMinHours';
const DEFAULT_MIN_LEAD_MINUTES = 60;
const DEFAULT_CHANGE_MIN_HOURS = 24;

export interface BookingSettings {
  /** How long a doctor has to confirm a pending appointment, or a patient to choose a proposed time. */
  readonly confirmTimeoutMinutes: number;
  /** How far ahead of the visit a patient must book. */
  readonly minLeadMinutes: number;
  /** A patient can cancel or move a confirmed visit only this many hours or more before it. */
  readonly changeMinHours: number;
}

/**
 * Reads the booking settings of a project. Missing or out-of-range values fall back to the defaults.
 * @param project - The project.
 * @returns The booking settings.
 */
export function getBookingSettings(project: Project | undefined): BookingSettings {
  return {
    confirmTimeoutMinutes: readMinutes(project, CONFIRM_TIMEOUT_SETTING, DEFAULT_CONFIRM_TIMEOUT_MINUTES, 1, 1440),
    minLeadMinutes: readMinutes(project, MIN_LEAD_SETTING, DEFAULT_MIN_LEAD_MINUTES, 0, 7 * 1440),
    changeMinHours: readMinutes(project, CHANGE_MIN_HOURS_SETTING, DEFAULT_CHANGE_MIN_HOURS, 0, 30 * 24),
  };
}

function readMinutes(project: Project | undefined, name: string, fallback: number, min: number, max: number): number {
  const setting = project?.setting?.find((s) => s.name === name);
  const value = setting?.valueInteger ?? setting?.valueDecimal ?? Number(setting?.valueString ?? Number.NaN);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

/**
 * Returns the booked appointment a reschedule request would replace.
 * @param appointment - The appointment.
 * @returns The reference string, if the appointment is a reschedule request.
 */
export function getReplacedReference(appointment: Appointment | undefined): string | undefined {
  return appointment?.extension?.find((e) => e.url === REPLACES_URL)?.valueReference?.reference;
}

export function hasBookingTag(resource: Resource | undefined, code: string): boolean {
  return !!resource?.meta?.tag?.some((t) => t.system === BOOKING_SYSTEM && t.code === code);
}

/**
 * Returns when a pending appointment expires.
 * @param appointment - The pending appointment.
 * @param fallback - Used for appointments booked before expiry was recorded.
 * @returns The expiry time, never later than the start of the visit.
 */
export function getExpiresAt(appointment: Appointment, fallback?: Date): Date | undefined {
  const recorded = appointment.extension?.find((e) => e.url === EXPIRES_AT_URL)?.valueDateTime;
  const expiresAt = recorded ? new Date(recorded) : fallback;
  const start = appointment.start ? new Date(appointment.start) : undefined;
  if (!expiresAt) {
    return start;
  }
  return start && start < expiresAt ? start : expiresAt;
}

/**
 * Formats a time the way the clinic shows it to patients.
 * @param instant - The time.
 * @returns For example "10:00, Thứ Sáu, 11/12/2026".
 */
export function formatClinicTime(instant: string | undefined): string {
  if (!instant) {
    return '';
  }
  const date = new Date(instant);
  const timeZone = 'Asia/Ho_Chi_Minh';
  const time = date.toLocaleTimeString('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit' });
  const day = date.toLocaleDateString('vi-VN', {
    timeZone,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${time}, ${day}`;
}

/**
 * Explains why a booking can no longer be confirmed, when the booking flow cancelled it.
 * @param appointment - The appointment.
 * @returns The message, or undefined if the booking flow did not cancel it.
 */
export function getBookingCancelMessage(appointment: Appointment): string | undefined {
  const reason = appointment.cancelationReason?.coding?.find((c) => c.system === BOOKING_SYSTEM)?.code;
  if (appointment.status !== 'cancelled' || !reason) {
    return undefined;
  }
  switch (reason) {
    case EXPIRED_REASON:
      return 'Lịch hẹn đã tự hủy vì quá hạn xác nhận. Giờ này đã được nhường lại cho người khác.';
    case RESCHEDULED_REASON:
      return 'Lịch hẹn này đã được đề xuất sang giờ khác.';
    case PATIENT_CANCELLED_REASON:
      return 'Bệnh nhân đã hủy lịch hẹn này.';
    case PATIENT_RESCHEDULED_REASON:
      return 'Lịch hẹn này đã được đổi sang giờ khác.';
    case RESCHEDULE_DECLINED_REASON:
      return 'Yêu cầu đổi lịch này đã bị từ chối.';
    case RESCHEDULE_WITHDRAWN_REASON:
      return 'Bệnh nhân đã rút yêu cầu đổi lịch này.';
    default:
      return undefined;
  }
}
