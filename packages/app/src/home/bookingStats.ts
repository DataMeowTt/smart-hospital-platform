// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Appointment, HealthcareService, Schedule, Slot } from '@medplum/fhirtypes';

// Must match packages/server/src/booking/constants.ts
const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';
const EXPIRED_REASON = 'expired';
const SERVICE_REFERENCE_URL = 'https://medplum.com/fhir/service-type-reference';
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export type Period = 'day' | 'week' | 'month';

export interface Range {
  readonly start: Date;
  readonly end: Date;
}

/** Appointment outcomes. Every appointment falls in exactly one. */
export type Outcome = 'approved' | 'pending' | 'cancelled' | 'expired';
export const OUTCOMES: Outcome[] = ['approved', 'pending', 'cancelled', 'expired'];

export interface DoctorLoad {
  readonly schedule: Schedule;
  readonly name: string;
  readonly appointments: number;
  /** Minutes taken by appointments and personal time. */
  readonly busyMinutes: number;
  readonly workMinutes: number;
  /** busyMinutes / workMinutes, from 0 to 1. Undefined when the doctor has no working hours in the range. */
  readonly load: number | undefined;
}

/**
 * Returns today, this week (Monday to Sunday) or this month, in local time.
 * @param period - The period.
 * @param now - The current time.
 * @returns The range, end exclusive.
 */
export function periodRange(period: Period, now = new Date()): Range {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'day') {
    return { start, end: addDays(start, 1) };
  }
  if (period === 'week') {
    const monday = addDays(start, -((start.getDay() + 6) % 7));
    return { start: monday, end: addDays(monday, 7) };
  }
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  return { start: first, end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

export function getOutcome(appointment: Appointment): Outcome {
  switch (appointment.status) {
    case 'booked':
    case 'arrived':
    case 'checked-in':
    case 'fulfilled':
      return 'approved';
    case 'cancelled':
    case 'noshow':
    case 'entered-in-error':
      return appointment.cancelationReason?.coding?.some(
        (c) => c.system === BOOKING_SYSTEM && c.code === EXPIRED_REASON
      )
        ? 'expired'
        : 'cancelled';
    default:
      return 'pending';
  }
}

export function countOutcomes(appointments: Appointment[]): Record<Outcome, number> {
  const counts: Record<Outcome, number> = { approved: 0, pending: 0, cancelled: 0, expired: 0 };
  for (const appointment of appointments) {
    counts[getOutcome(appointment)]++;
  }
  return counts;
}

/**
 * Works out how full each doctor's working hours are in a range.
 * Approved and pending appointments both hold time, as does the doctor's personal time.
 * @param range - The range.
 * @param schedules - The doctors' schedules.
 * @param services - The services the schedules offer, for their working hours.
 * @param appointments - Appointments in the range.
 * @param blocks - Personal time (busy-unavailable slots) in the range.
 * @returns One entry per doctor, fullest first.
 */
export function doctorLoads(
  range: Range,
  schedules: Schedule[],
  services: HealthcareService[],
  appointments: Appointment[],
  blocks: Slot[]
): DoctorLoad[] {
  const serviceById = new Map(services.map((s) => [s.id, s]));
  return schedules
    .filter((s) => s.actor?.[0]?.reference?.startsWith('Practitioner/'))
    .map((schedule) => {
      const doctor = schedule.actor?.[0]?.reference;
      const hours = (schedule.serviceType ?? []).flatMap((type) => {
        const ref = type.extension?.find((e) => e.url === SERVICE_REFERENCE_URL)?.valueReference?.reference;
        return serviceById.get(ref?.split('/')[1])?.availableTime ?? [];
      });
      const work = workIntervals(range, hours);
      const mine = appointments.filter(
        (a) =>
          getOutcome(a) !== 'cancelled' &&
          getOutcome(a) !== 'expired' &&
          a.participant.some((p) => p.actor?.reference === doctor)
      );
      const ownBlocks = blocks.filter((b) => b.schedule.reference === `Schedule/${schedule.id}`);
      const busy = [
        ...mine.map((a) => toInterval(a.start, a.end)),
        ...ownBlocks.map((b) => toInterval(b.start, b.end)),
      ];
      const workMinutes = sum(work);
      const busyMinutes = sum(merge(intersect(merge(busy), work)));
      return {
        schedule,
        name: schedule.actor?.[0]?.display ?? doctor ?? '',
        appointments: mine.length,
        busyMinutes,
        workMinutes,
        load: workMinutes > 0 ? busyMinutes / workMinutes : undefined,
      };
    })
    .sort((a, b) => (b.load ?? -1) - (a.load ?? -1) || a.name.localeCompare(b.name, 'vi'));
}

type Interval = [number, number];

function workIntervals(range: Range, hours: NonNullable<HealthcareService['availableTime']>): Interval[] {
  const result: Interval[] = [];
  for (let day = range.start; day < range.end; day = addDays(day, 1)) {
    for (const time of hours) {
      if (!time.daysOfWeek?.includes(DAYS[day.getDay()] as 'mon')) {
        continue;
      }
      const start = atTime(day, time.allDay ? '00:00:00' : time.availableStartTime);
      const end = time.allDay ? addDays(day, 1).getTime() : atTime(day, time.availableEndTime);
      if (start < end) {
        result.push([start, end]);
      }
    }
  }
  return merge(result);
}

function atTime(day: Date, time = '00:00:00'): number {
  const [h, m, s] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m || 0, s || 0).getTime();
}

function toInterval(start: string | undefined, end: string | undefined): Interval {
  const s = start ? Date.parse(start) : Number.NaN;
  const e = end ? Date.parse(end) : Number.NaN;
  return Number.isNaN(s) || Number.isNaN(e) ? [0, 0] : [s, e];
}

function merge(intervals: Interval[]): Interval[] {
  const sorted = intervals.filter(([s, e]) => s < e).sort((a, b) => a[0] - b[0]);
  const result: Interval[] = [];
  for (const [s, e] of sorted) {
    const last = result.at(-1);
    if (last && s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      result.push([s, e]);
    }
  }
  return result;
}

function intersect(a: Interval[], b: Interval[]): Interval[] {
  const result: Interval[] = [];
  for (const [s1, e1] of a) {
    for (const [s2, e2] of b) {
      const s = Math.max(s1, s2);
      const e = Math.min(e1, e2);
      if (s < e) {
        result.push([s, e]);
      }
    }
  }
  return result;
}

function sum(intervals: Interval[]): number {
  return intervals.reduce((total, [s, e]) => total + (e - s) / 60_000, 0);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
