// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '../AppRoutes';
import { act, fireEvent, render, screen } from '../test-utils/render';
import { PersonalTimeModal } from './PersonalTimeModal';

describe('DoctorSchedulePage', () => {
  test('shows the chosen doctor with approved visits and blocked time', async () => {
    const medplum = new MockClient();
    const start = new Date();
    start.setHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 3600_000);
    const [first, second] = await Promise.all(
      ['Bác sĩ Một', 'Bác sĩ Hai'].map((display, i) =>
        medplum.createResource({
          resourceType: 'Schedule',
          active: true,
          actor: [{ reference: `Practitioner/doc-${i}`, display }],
        })
      )
    );
    await medplum.createResource({
      resourceType: 'Appointment',
      status: 'booked',
      start: start.toISOString(),
      end: end.toISOString(),
      participant: [
        { actor: { reference: 'Practitioner/doc-0' }, status: 'accepted' },
        { actor: { reference: 'Patient/p1', display: 'Bệnh nhân A' }, status: 'accepted' },
      ],
    });
    await medplum.createResource({
      resourceType: 'Slot',
      schedule: { reference: `Schedule/${first.id}` },
      status: 'busy-unavailable',
      start: end.toISOString(),
      end: new Date(end.getTime() + 3600_000).toISOString(),
      comment: 'Họp khoa',
    });

    await act(async () => {
      render(
        <MedplumProvider medplum={medplum}>
          <MemoryRouter initialEntries={[`/Schedule?doctor=${second.id}`]}>
            <MantineProvider>
              <AppRoutes />
            </MantineProvider>
          </MemoryRouter>
        </MedplumProvider>
      );
    });

    expect(await screen.findByRole('heading', { name: 'Bác sĩ Hai' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Bác sĩ Một'));
    });

    expect(await screen.findByRole('heading', { name: 'Bác sĩ Một' })).toBeInTheDocument();
    expect(await screen.findByText('1 lịch hẹn đã duyệt')).toBeInTheDocument();
    expect(await screen.findByText('1 khung bận')).toBeInTheDocument();
  });

  test('adds leave for next week', async () => {
    const medplum = new MockClient();
    const schedule = await medplum.createResource({
      resourceType: 'Schedule',
      active: true,
      actor: [{ reference: 'Practitioner/doc-0', display: 'Bác sĩ Một' }],
    });

    await act(async () => {
      render(
        <MedplumProvider medplum={medplum}>
          <MemoryRouter initialEntries={['/Schedule']}>
            <MantineProvider>
              <Notifications />
              <AppRoutes />
            </MantineProvider>
          </MemoryRouter>
        </MedplumProvider>
      );
    });

    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Nghỉ phép nhiều ngày' }));
    });
    expect(screen.getByRole('textbox', { name: 'Lý do' })).toHaveValue('Nghỉ phép');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    });
    expect(await screen.findByText('Đã thêm lịch riêng')).toBeInTheDocument();

    const [leave] = await medplum.searchResources(
      'Slot',
      { schedule: `Schedule/${schedule.id}` },
      { cache: 'no-cache' }
    );
    expect(leave).toMatchObject({ status: 'busy-unavailable', comment: 'Nghỉ phép' });
    const start = new Date(leave.start);
    const end = new Date(leave.end);
    expect(start.getDay()).toBe(1);
    expect(start.getHours()).toBe(0);
    expect(end.getDay()).toBe(6);
    expect(end.getHours()).toBe(0);
  });
});

describe('PersonalTimeModal', () => {
  test('refuses time in the past', async () => {
    const medplum = new MockClient();
    const schedule = await medplum.createResource({
      resourceType: 'Schedule',
      actor: [{ reference: 'Practitioner/doc-0', display: 'Bác sĩ Một' }],
    });
    const yesterday = new Date(Date.now() - 24 * 3600_000);
    await act(async () => {
      render(
        <MedplumProvider medplum={medplum}>
          <MantineProvider>
            <PersonalTimeModal
              schedule={schedule}
              draft={{ start: yesterday, end: new Date(yesterday.getTime() + 3600_000), reason: 'Họp khoa' }}
              onClose={() => undefined}
              onSaved={() => undefined}
            />
          </MantineProvider>
        </MedplumProvider>
      );
    });
    expect(screen.getByText('Không thêm lịch riêng vào thời gian đã qua')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
  });
});
