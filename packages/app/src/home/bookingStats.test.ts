// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Appointment, HealthcareService, Schedule, Slot } from '@medplum/fhirtypes';
import { countOutcomes, doctorLoads, periodRange } from './bookingStats';

const at = (day: number, hour: number): string => new Date(2026, 11, day, hour).toISOString();

function appointment(status: Appointment['status'], start: string, end: string, reason?: string): Appointment {
  return {
    resourceType: 'Appointment',
    status,
    start,
    end,
    participant: [{ actor: { reference: 'Practitioner/d1' }, status: 'accepted' }],
    cancelationReason: reason
      ? { coding: [{ system: 'https://foomedical.example.com/booking', code: reason }] }
      : undefined,
  };
}

describe('bookingStats', () => {
  test('periodRange', () => {
    // Wednesday 9 December 2026
    const now = new Date(2026, 11, 9, 15);
    expect(periodRange('day', now)).toEqual({ start: new Date(2026, 11, 9), end: new Date(2026, 11, 10) });
    expect(periodRange('week', now)).toEqual({ start: new Date(2026, 11, 7), end: new Date(2026, 11, 14) });
    expect(periodRange('month', now)).toEqual({ start: new Date(2026, 11, 1), end: new Date(2027, 0, 1) });
  });

  test('countOutcomes', () => {
    expect(
      countOutcomes([
        appointment('booked', at(9, 9), at(9, 10)),
        appointment('fulfilled', at(9, 9), at(9, 10)),
        appointment('pending', at(9, 9), at(9, 10)),
        appointment('cancelled', at(9, 9), at(9, 10), 'expired'),
        appointment('cancelled', at(9, 9), at(9, 10), 'patient-cancelled'),
      ])
    ).toEqual({ approved: 2, pending: 1, cancelled: 1, expired: 1 });
  });

  test('doctorLoads counts busy time inside working hours once', () => {
    const service: HealthcareService = {
      resourceType: 'HealthcareService',
      id: 's1',
      availableTime: [{ daysOfWeek: ['wed'], availableStartTime: '08:00:00', availableEndTime: '12:00:00' }],
    };
    const schedule: Schedule = {
      resourceType: 'Schedule',
      id: 'sch1',
      actor: [{ reference: 'Practitioner/d1', display: 'Bác sĩ A' }],
      serviceType: [
        {
          extension: [
            {
              url: 'https://medplum.com/fhir/service-type-reference',
              valueReference: { reference: 'HealthcareService/s1' },
            },
          ],
        },
      ],
    };
    const block: Slot = {
      resourceType: 'Slot',
      schedule: { reference: 'Schedule/sch1' },
      status: 'busy-unavailable',
      start: at(9, 9),
      end: at(9, 11),
    };
    const [load] = doctorLoads(
      periodRange('day', new Date(2026, 11, 9)),
      [schedule],
      [service],
      [
        appointment('booked', at(9, 10), at(9, 12)), // overlaps the block for an hour
        appointment('cancelled', at(9, 8), at(9, 9)), // does not hold time
        appointment('booked', at(9, 12), at(9, 13)), // outside working hours
      ],
      [block]
    );
    expect(load.appointments).toBe(2);
    expect(load.workMinutes).toBe(240);
    expect(load.busyMinutes).toBe(180);
    expect(load.load).toBe(0.75);
  });
});
