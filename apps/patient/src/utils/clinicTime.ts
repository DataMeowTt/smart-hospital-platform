// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/** Appointment times are always shown in the clinic's time zone. */
const timeZone = 'Asia/Ho_Chi_Minh';

export function formatClinicTime(date: string | undefined): string {
  return date ? new Date(date).toLocaleTimeString('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit' }) : '';
}

/**
 * Returns the day of the week in the clinic's time zone.
 * @param date - The time.
 * @returns 0 for Monday to 6 for Sunday.
 */
export function getClinicWeekday(date: string): number {
  const weekday = new Date(date).toLocaleDateString('en-US', { timeZone, weekday: 'short' });
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday);
}

/**
 * Formats a day briefly, in the clinic's time zone.
 * @param date - The time.
 * @returns For example "11/12".
 */
export function formatClinicShortDay(date: string): string {
  return new Date(date).toLocaleDateString('vi-VN', { timeZone, day: 'numeric', month: 'numeric' });
}

export function formatClinicDay(date: string | undefined): string {
  return date
    ? new Date(date).toLocaleDateString('vi-VN', {
        timeZone,
        weekday: 'long',
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      })
    : '';
}
