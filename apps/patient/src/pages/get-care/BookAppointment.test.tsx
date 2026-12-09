// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import type * as MedplumCore from '@medplum/core';
import type { Bundle, HealthcareService, Schedule } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { BookAppointment } from './BookAppointment';

const HOUR = 3600 * 1000;

const service: HealthcareService & { id: string } = { resourceType: 'HealthcareService', id: 'svc-1', name: 'Tư vấn' };
const schedules: (Schedule & { id: string })[] = [
  {
    resourceType: 'Schedule',
    id: 'sch-1',
    actor: [{ reference: 'Practitioner/doc-1', display: 'Bác sĩ Một' }],
    serviceType: [{ coding: [{ code: 'svc-1' }], extension: [] }],
  },
  {
    resourceType: 'Schedule',
    id: 'sch-2',
    actor: [{ reference: 'Practitioner/doc-2', display: 'Bác sĩ Hai' }],
    serviceType: [{ coding: [{ code: 'svc-1' }], extension: [] }],
  },
];

async function setup(path: string): Promise<{ medplum: MockClient; find: ReturnType<typeof vi.fn> }> {
  const medplum = new MockClient();
  vi.spyOn(medplum, 'searchResources').mockImplementation((async (type: string) =>
    type === 'HealthcareService' ? [service] : schedules) as never);
  const time = new Date(Date.now() + 26 * HOUR);
  time.setUTCMinutes(0, 0, 0);
  const find = vi.fn(async (_url: string): Promise<Bundle> => ({
    resourceType: 'Bundle',
    type: 'searchset',
    entry: [
      { resource: { resourceType: 'Appointment', status: 'proposed', participant: [], start: time.toISOString() } },
    ],
  }));
  vi.spyOn(medplum, 'get').mockImplementation((async (url: string | URL) => {
    const text = url.toString();
    if (text === 'primary-doctor') {
      return { doctor: { reference: 'Practitioner/doc-1' } };
    }
    if (text === 'booking/settings') {
      return { confirmTimeoutMinutes: 45, minLeadMinutes: 120 };
    }
    if (text.includes('$find')) {
      return find(text);
    }
    throw new Error(`Unexpected GET ${text}`);
  }) as never);

  render(
    <MemoryRouter initialEntries={[path]}>
      <MedplumProvider medplum={medplum}>
        <MantineProvider>
          <BookAppointment />
        </MantineProvider>
      </MedplumProvider>
    </MemoryRouter>
  );
  return { medplum, find };
}

vi.mock('@medplum/core', async (importOriginal) => {
  const actual = await importOriginal<typeof MedplumCore>();
  // The fixture schedules offer every service
  return { ...actual, serviceTypeIncludesService: () => true };
});

test('Only offers times after the minimum lead time', async () => {
  const before = Date.now();
  const { find } = await setup('/get-care');
  expect(await screen.findByText(/trước giờ khám ít nhất 120 phút/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Tư vấn/ }));
  await vi.waitFor(() => expect(find).toHaveBeenCalled());
  const url = new URL(find.mock.calls[0][0]);
  expect(new Date(url.searchParams.get('start') as string).getTime()).toBeGreaterThanOrEqual(before + 2 * HOUR);
  expect(url.searchParams.get('schedule')).toBe('Schedule/sch-1');
});

test('Books the same doctor and service again', async () => {
  const { find } = await setup('/get-care?doctor=Practitioner%2Fdoc-2&service=svc-1');
  await vi.waitFor(() => expect(find).toHaveBeenCalled());
  const url = new URL(find.mock.calls[0][0]);
  expect(url.searchParams.get('schedule')).toBe('Schedule/sch-2');
  expect(url.searchParams.get('service-type-reference')).toBe('HealthcareService/svc-1');

  fireEvent.click(await screen.findByRole('button', { name: /^\d{2}:\d{2}$/ }));
  expect(await screen.findByText(/Nếu bác sĩ chưa xác nhận trong 45 phút/)).toBeInTheDocument();
});
