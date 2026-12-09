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

async function setup(
  path: string,
  primaryDoctor: string | null = 'Practitioner/doc-1'
): Promise<{ medplum: MockClient; find: ReturnType<typeof vi.fn> }> {
  const medplum = new MockClient();
  vi.spyOn(medplum, 'searchResources').mockImplementation((async (type: string) =>
    type === 'HealthcareService' ? [service] : schedules) as never);
  const time = new Date(Date.now() + 26 * HOUR);
  time.setUTCMinutes(0, 0, 0);
  // Doctor Hai is also free an hour later
  const find = vi.fn(async (url: string): Promise<Bundle> => ({
    resourceType: 'Bundle',
    type: 'searchset',
    entry: [time, ...(url.includes('sch-2') ? [new Date(time.getTime() + HOUR)] : [])].map((t) => ({
      resource: { resourceType: 'Appointment', status: 'proposed', participant: [], start: t.toISOString() },
    })),
  }));
  vi.spyOn(medplum, 'get').mockImplementation((async (url: string | URL) => {
    const text = url.toString();
    if (text === 'primary-doctor') {
      return { doctor: primaryDoctor ? { reference: primaryDoctor } : undefined };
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

  fireEvent.click((await screen.findAllByRole('button', { name: /^\d{2}:\d{2}$/ }))[0]);
  expect(await screen.findByText(/Nếu bác sĩ chưa xác nhận trong 45 phút/)).toBeInTheDocument();
});

test('Without a primary doctor, picks the day and time first, then a doctor free then', async () => {
  const { medplum, find } = await setup('/get-care', null);
  const post = vi.spyOn(medplum, 'post').mockResolvedValue({});
  expect(await screen.findByText(/rồi chọn một bác sĩ còn trống giờ đó/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Bác sĩ')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Tư vấn/ }));

  // Every doctor's free times, put together by day
  await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(2));
  expect(find.mock.calls.map((c) => new URL(c[0]).searchParams.get('schedule')).sort()).toStrictEqual([
    'Schedule/sch-1',
    'Schedule/sch-2',
  ]);
  const freeDay = await screen.findByRole('button', { name: /: 2 giờ trống$/ });
  expect(freeDay).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('button', { name: /hết giờ trống$/ }).every((b) => b.hasAttribute('disabled'))).toBe(true);

  // Two doctors are free at the first time: the patient chooses one
  fireEvent.click(screen.getByRole('button', { name: /· 2 bác sĩ/ }));
  expect(screen.queryByText(/Nếu bác sĩ chưa xác nhận/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Bác sĩ Hai' }));
  expect(await screen.findByText(/Nếu bác sĩ chưa xác nhận trong 45 phút/)).toBeInTheDocument();

  // Only one doctor is free at the second time: chosen at once
  fireEvent.click(screen.getByRole('button', { name: /· 1 bác sĩ/ }));
  expect(screen.getByText('Bác sĩ Hai', { selector: 'b' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Lý do khám'), { target: { value: 'Ho' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));
  await vi.waitFor(() =>
    expect(post).toHaveBeenCalledWith('booking', expect.objectContaining({ scheduleId: 'sch-2', reason: 'Ho' }))
  );
});
