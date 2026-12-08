// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/** Appointment times are always shown in the clinic's time zone. */
const timeZone = 'Asia/Ho_Chi_Minh';

export function formatClinicTime(date: string | undefined): string {
  return date ? new Date(date).toLocaleTimeString('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit' }) : '';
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
