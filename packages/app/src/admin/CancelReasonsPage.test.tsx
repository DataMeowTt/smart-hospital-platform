// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import type { Appointment } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { act, render, screen } from '../test-utils/render';
import { CancelReasonsPage } from './CancelReasonsPage';

const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';

function cancelled(code: string, reason?: { code: string; display: string }, text?: string): Appointment {
  return {
    resourceType: 'Appointment',
    status: 'cancelled',
    participant: [],
    cancelationReason: {
      coding: [
        { system: BOOKING_SYSTEM, code },
        ...(reason ? [{ system: `${BOOKING_SYSTEM}/cancel-reason`, ...reason }] : []),
      ],
      text: text ?? reason?.display,
    },
  };
}

test('Counts why patients cancelled', async () => {
  const medplum = new MockClient();
  const busy = { code: 'schedule-conflict', display: 'Bận việc, trùng lịch' };
  const other = { code: 'other', display: 'Lý do khác' };
  const search = vi
    .spyOn(medplum, 'searchResources')
    .mockResolvedValue([
      cancelled('patient-cancelled', busy),
      cancelled('patient-cancelled', busy),
      cancelled('patient-cancelled', other, 'Lý do khác: Con bị ốm'),
      cancelled('patient-cancelled'),
      cancelled('expired'),
      cancelled('reschedule-withdrawn'),
    ] as never);

  await act(async () => {
    render(
      <MedplumProvider medplum={medplum}>
        <MemoryRouter>
          <MantineProvider>
            <CancelReasonsPage />
          </MantineProvider>
        </MemoryRouter>
      </MedplumProvider>
    );
  });

  expect(await screen.findByText('Bệnh nhân tự hủy: 4 lịch')).toBeInTheDocument();
  const busyRow = screen.getByText('Bận việc, trùng lịch').closest('tr') as HTMLElement;
  expect(within(busyRow).getByText('2')).toBeInTheDocument();
  expect(within(busyRow).getByText('50%')).toBeInTheDocument();
  expect(screen.getByText(/Không ghi lý do/)).toBeInTheDocument();
  expect(screen.getByText('Lý do khác: Con bị ốm')).toBeInTheDocument();
  expect(screen.getByText(/Tự hủy vì bác sĩ chưa xác nhận kịp/)).toHaveTextContent(': 1');
  // Taking back a reschedule request is not a cancelled visit
  expect(screen.queryByText(/rút/)).not.toBeInTheDocument();
  expect(search.mock.calls[0][1]).toContain('status=cancelled');
});
