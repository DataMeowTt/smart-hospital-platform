// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import type { WithId } from '@medplum/core';
import { ServiceTypeReferenceURI } from '@medplum/core';
import type { Appointment, Bundle, Schedule, Slot, Task } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  BOOKING_SYSTEM,
  formatMinutesLeft,
  getConfirmDeadline,
  getMinutesLeft,
  isBookingTask,
} from '../../utils/booking';
import { showErrorNotification } from '../../utils/notifications';
import { TaskListItem } from '../tasks/TaskListItem';
import { AppointmentDetails } from './AppointmentDetails';

vi.mock('../../utils/notifications');
vi.mock('../../utils/encounter', () => ({ createEncounter: vi.fn() }));

const MINUTE = 60_000;

describe('Patient booking (doctor side)', () => {
  let medplum: MockClient;
  let schedule: WithId<Schedule>;
  let slot: WithId<Slot>;

  beforeEach(async () => {
    vi.clearAllMocks();
    medplum = new MockClient();
    schedule = await medplum.createResource<Schedule>({
      resourceType: 'Schedule',
      actor: [{ reference: 'Practitioner/123' }],
    });
    slot = await medplum.createResource<Slot>({
      resourceType: 'Slot',
      schedule: { reference: `Schedule/${schedule.id}` },
      status: 'busy-tentative',
      start: inHours(5),
      end: inHours(5.5),
    });
  });

  function inHours(hours: number): string {
    return new Date(Date.now() + hours * 60 * MINUTE).toISOString();
  }

  async function createBooking(overrides?: Partial<Appointment>): Promise<WithId<Appointment>> {
    return medplum.createResource<Appointment>({
      resourceType: 'Appointment',
      meta: { tag: [{ system: BOOKING_SYSTEM, code: 'patient-booking' }] },
      status: 'pending',
      start: inHours(5),
      end: inHours(5.5),
      slot: [{ reference: `Slot/${slot.id}` }],
      serviceType: [
        {
          text: 'Khám tổng quát',
          extension: [{ url: ServiceTypeReferenceURI, valueReference: { reference: 'HealthcareService/svc-1' } }],
        },
      ],
      extension: [
        { url: `${BOOKING_SYSTEM}/expires-at`, valueDateTime: new Date(Date.now() + 45 * MINUTE).toISOString() },
      ],
      participant: [
        { actor: { reference: 'Patient/123', display: 'Homer Simpson' }, status: 'needs-action' },
        { actor: { reference: 'Practitioner/123', display: 'Dr. Alice' }, status: 'needs-action' },
      ],
      ...overrides,
    });
  }

  function Wrapper({ children }: { children: React.ReactNode }): JSX.Element {
    return (
      <MemoryRouter>
        <MedplumProvider medplum={medplum}>
          <MantineProvider>
            <Notifications />
            {children}
          </MantineProvider>
        </MedplumProvider>
      </MemoryRouter>
    );
  }

  async function setup(appointment: WithId<Appointment>, onChange = vi.fn()): Promise<void> {
    await act(async () => {
      render(<AppointmentDetails appointment={appointment} onChange={onChange} hideEncounterForm />, {
        wrapper: Wrapper,
      });
    });
  }

  test('pending patient booking shows the auto-cancel deadline and the propose button', async () => {
    await setup(await createBooking());

    expect(screen.getByText('Bệnh nhân đang chờ xác nhận')).toBeInTheDocument();
    expect(screen.getByText(/còn 45 phút/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đề xuất giờ khác' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Appointment' })).toBeInTheDocument();
  });

  test('booked appointments and appointments not booked by a patient have neither', async () => {
    await setup(await createBooking({ status: 'booked' }));
    expect(screen.queryByText('Bệnh nhân đang chờ xác nhận')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đề xuất giờ khác' })).not.toBeInTheDocument();
  });

  test('pending appointment without the patient booking tag cannot be re-proposed', async () => {
    await setup(await createBooking({ meta: {} }));
    expect(screen.queryByRole('button', { name: 'Đề xuất giờ khác' })).not.toBeInTheDocument();
  });

  test('doctor proposes up to three free times with a reason', async () => {
    const user = userEvent.setup();
    const appointment = await createBooking();
    const free = [inHours(24), inHours(25), inHours(26), inHours(48)];
    const originalGet = medplum.get.bind(medplum);
    const getSpy = vi.spyOn(medplum, 'get').mockImplementation(((url: URL | string, options?: RequestInit) => {
      if (url.toString().includes('$find')) {
        const bundle: Bundle<Appointment> = {
          resourceType: 'Bundle',
          type: 'searchset',
          entry: free.map((start) => ({
            resource: { resourceType: 'Appointment', status: 'proposed', start, participant: [] },
          })),
        };
        return Promise.resolve(bundle);
      }
      return originalGet(url, options);
    }) as typeof medplum.get);
    const postSpy = vi.spyOn(medplum, 'post').mockImplementation((async (url: URL | string) => {
      if (url.toString().includes('/propose')) {
        await medplum.updateResource({ ...appointment, status: 'cancelled' });
        return { resourceType: 'Task', status: 'requested', intent: 'proposal' } satisfies Task;
      }
      throw new Error(`Unexpected POST ${url.toString()}`);
    }) as typeof medplum.post);
    const onChange = vi.fn();

    await setup(appointment, onChange);
    await user.click(screen.getByRole('button', { name: 'Đề xuất giờ khác' }));

    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(4));
    const findUrl = getSpy.mock.calls.map(([url]) => url.toString()).find((url) => url.includes('$find')) ?? '';
    expect(findUrl).toContain(`schedule=Schedule%2F${schedule.id}`);
    expect(findUrl).toContain('service-type-reference=HealthcareService%2Fsvc-1');

    const submit = screen.getByRole('button', { name: 'Gửi đề xuất' });
    const chips = screen.getAllByRole('checkbox');
    await user.click(chips[0]);
    await user.click(chips[1]);
    await user.click(chips[2]);
    expect(screen.getByText('Đã chọn 3/3 giờ')).toBeInTheDocument();
    // A fourth time cannot be picked
    expect(chips[3]).toBeDisabled();
    // The reason is required
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/Lý do/), 'Bác sĩ có ca mổ đột xuất');
    await user.click(submit);

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(postSpy).toHaveBeenCalledWith(`booking/${appointment.id}/propose`, {
      starts: free.slice(0, 3),
      reason: 'Bác sĩ có ca mổ đột xuất',
    });
    expect(onChange.mock.calls[0][0]).toMatchObject({ id: appointment.id, status: 'cancelled' });
    expect(showErrorNotification).not.toHaveBeenCalled();
  });

  test('a rejected proposal shows the server error and keeps the modal open', async () => {
    const user = userEvent.setup();
    const appointment = await createBooking();
    const originalGet = medplum.get.bind(medplum);
    vi.spyOn(medplum, 'get').mockImplementation(((url: URL | string, options?: RequestInit) =>
      url.toString().includes('$find')
        ? Promise.resolve({
            resourceType: 'Bundle',
            type: 'searchset',
            entry: [
              { resource: { resourceType: 'Appointment', status: 'proposed', start: inHours(30), participant: [] } },
            ],
          })
        : originalGet(url, options)) as typeof medplum.get);
    vi.spyOn(medplum, 'post').mockRejectedValue(new Error('Lịch hẹn không còn chờ xác nhận'));
    const onChange = vi.fn();

    await setup(appointment, onChange);
    await user.click(screen.getByRole('button', { name: 'Đề xuất giờ khác' }));
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1));
    await user.click(screen.getByRole('checkbox'));
    await user.type(screen.getByLabelText(/Lý do/), 'Trùng lịch');
    await user.click(screen.getByRole('button', { name: 'Gửi đề xuất' }));

    await waitFor(() => expect(showErrorNotification).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Gửi đề xuất' })).toBeInTheDocument();
  });

  test('booking confirmation tasks show the due time, other tasks only the date', async () => {
    const due = '2030-01-15T10:30:00Z';
    const base: Task = {
      resourceType: 'Task',
      status: 'requested',
      intent: 'order',
      restriction: { period: { end: due } },
    };
    const booking: Task = {
      ...base,
      id: 't1',
      code: { text: 'Xác nhận lịch', coding: [{ system: BOOKING_SYSTEM, code: 'confirm-appointment' }] },
    };
    const other: Task = { ...base, id: 't2', code: { text: 'Gọi lại' } };
    expect(isBookingTask(booking)).toBe(true);
    expect(isBookingTask(other)).toBe(false);

    render(
      <>
        <TaskListItem task={booking} getTaskUri={() => '/Task/t1'} />
        <TaskListItem task={other} getTaskUri={() => '/Task/t2'} />
      </>,
      { wrapper: Wrapper }
    );
    const dueTexts = screen.getAllByText(/^Due /).map((el) => el.textContent ?? '');
    expect(dueTexts).toHaveLength(2);
    // formatDateTime includes the time of day, formatDate does not
    expect(dueTexts[0].length).toBeGreaterThan(dueTexts[1].length);
  });
});

describe('booking utils', () => {
  test('getConfirmDeadline is never after the visit and only for pending bookings', () => {
    const appointment: Appointment = {
      resourceType: 'Appointment',
      status: 'pending',
      start: '2030-01-01T09:30:00Z',
      participant: [],
      extension: [{ url: `${BOOKING_SYSTEM}/expires-at`, valueDateTime: '2030-01-01T10:00:00Z' }],
    };
    expect(getConfirmDeadline(appointment)?.toISOString()).toBe('2030-01-01T09:30:00.000Z');
    expect(getConfirmDeadline({ ...appointment, start: '2030-01-02T00:00:00Z' })?.toISOString()).toBe(
      '2030-01-01T10:00:00.000Z'
    );
    expect(getConfirmDeadline({ ...appointment, status: 'booked' })).toBeUndefined();
    expect(getConfirmDeadline({ ...appointment, extension: undefined })).toBeUndefined();
  });

  test('minutes left', () => {
    const now = new Date('2030-01-01T10:00:00Z');
    expect(getMinutesLeft(new Date('2030-01-01T10:00:30Z'), now)).toBe(1);
    expect(getMinutesLeft(new Date('2030-01-01T09:00:00Z'), now)).toBe(0);
    expect(formatMinutesLeft(0)).toBe('đã quá hạn');
    expect(formatMinutesLeft(9)).toBe('còn 9 phút');
    expect(formatMinutesLeft(60)).toBe('còn 1 giờ');
    expect(formatMinutesLeft(95)).toBe('còn 1 giờ 35 phút');
  });
});
