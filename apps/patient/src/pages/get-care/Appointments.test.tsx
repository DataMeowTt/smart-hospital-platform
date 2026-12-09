// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import type { WithId } from '@medplum/core';
import { ServiceTypeReferenceURI } from '@medplum/core';
import type { Appointment, Communication, Patient, Task } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { BOOKING_SYSTEM } from '../../utils/booking';
import { Appointments } from './Appointments';

const HOUR = 3600 * 1000;

interface Setup {
  medplum: MockClient;
  patient: WithId<Patient>;
}

async function setup(
  appointments: (patient: WithId<Patient>) => Appointment[],
  extras: { proposals?: Task[]; notices?: Communication[] } = {}
): Promise<Setup> {
  const medplum = new MockClient();
  const patient = await medplum.createResource<Patient>({ resourceType: 'Patient' });
  medplum.setProfile(patient);
  const created = await Promise.all(appointments(patient).map((a) => medplum.createResource(a)));
  // MockClient does not index the Appointment "patient" search parameter
  vi.spyOn(medplum, 'searchResources').mockImplementation((async () =>
    Promise.all(created.map((a) => medplum.readResource('Appointment', a.id)))) as never);
  const get = medplum.get.bind(medplum);
  vi.spyOn(medplum, 'get').mockImplementation((async (url: string | URL, options?: object) => {
    if (url.toString().includes('booking/proposals')) {
      return extras.proposals ?? [];
    }
    if (url.toString().includes('booking/notifications')) {
      return extras.notices ?? [];
    }
    return get(url, options);
  }) as never);

  render(
    <MemoryRouter>
      <MedplumProvider medplum={medplum}>
        <MantineProvider>
          <Appointments />
        </MantineProvider>
      </MedplumProvider>
    </MemoryRouter>
  );
  return { medplum, patient };
}

function appointment(patient: Patient, changes: Partial<Appointment>): Appointment {
  return {
    resourceType: 'Appointment',
    status: 'pending',
    start: new Date(Date.now() + 24 * HOUR).toISOString(),
    reasonCode: [{ text: 'Đau đầu' }],
    participant: [
      { actor: { reference: `Patient/${patient.id}` }, status: 'accepted' },
      { actor: { reference: 'Practitioner/doc-1', display: 'Phạm Thị Bích Ngọc' }, status: 'needs-action' },
    ],
    serviceType: [
      {
        text: 'Tư vấn sức khỏe',
        extension: [
          { url: ServiceTypeReferenceURI, valueReference: { reference: 'HealthcareService/svc-1', display: 'Tư vấn' } },
        ],
      },
    ],
    ...changes,
  };
}

test('Shows and cancels an upcoming appointment', async () => {
  const { medplum } = await setup((patient) => [appointment(patient, {})]);
  const post = vi.spyOn(medplum, 'post').mockImplementation(async (url) => {
    const id = url.toString().split('/')[1];
    return medplum.updateResource({ ...(await medplum.readResource('Appointment', id)), status: 'cancelled' });
  });

  expect(await screen.findByText('Chờ xác nhận')).toBeInTheDocument();
  expect(screen.getByText('Lý do: Đau đầu')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Hủy lịch' }));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hủy lịch' }));
  expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith(expect.stringMatching(/^booking\/.+\/cancel$/), {});
});

test('Shows how long the doctor has to confirm', async () => {
  const expiresAt = new Date(Date.now() + 42 * 60 * 1000).toISOString();
  await setup((patient) => [
    appointment(patient, { extension: [{ url: `${BOOKING_SYSTEM}/expires-at`, valueDateTime: expiresAt }] }),
  ]);
  expect(await screen.findByText(/còn 42 phút/)).toBeInTheDocument();
  expect(screen.getByText(/nếu không lịch sẽ tự hủy/)).toBeInTheDocument();
});

test('Explains an expired booking and offers to book again', async () => {
  await setup((patient) => [
    appointment(patient, {
      status: 'cancelled',
      cancelationReason: { coding: [{ system: BOOKING_SYSTEM, code: 'expired' }] },
    }),
  ]);
  expect(await screen.findByText('Tự hủy: bác sĩ chưa xác nhận kịp')).toBeInTheDocument();
  const rebook = screen.getByRole('link', { name: 'Đặt lại' });
  expect(rebook.getAttribute('href')).toBe('/get-care?doctor=Practitioner%2Fdoc-1&service=svc-1');
});

test('Chooses or declines a time the doctor proposed', async () => {
  const t1 = new Date(Date.now() + 26 * HOUR).toISOString();
  const t2 = new Date(Date.now() + 50 * HOUR).toISOString();
  const proposal: Task = {
    resourceType: 'Task',
    id: 'proposal-1',
    status: 'requested',
    intent: 'proposal',
    reasonCode: { text: 'Bác sĩ bận họp' },
    restriction: { period: { end: new Date(Date.now() + 30 * 60 * 1000).toISOString() } },
    input: [t1, t2].map((start) => ({
      type: { coding: [{ system: BOOKING_SYSTEM, code: 'proposed-time' }] },
      valueDateTime: start,
    })),
  };
  const notice: Communication = {
    resourceType: 'Communication',
    id: 'notice-1',
    status: 'completed',
    category: [{ coding: [{ system: BOOKING_SYSTEM, code: 'proposal' }], text: 'Bác sĩ đề xuất giờ khám khác' }],
    payload: [{ contentString: 'Vui lòng chọn giờ trong ứng dụng.' }],
  };
  const { medplum } = await setup(() => [], { proposals: [proposal], notices: [notice] });
  const post = vi.spyOn(medplum, 'post').mockResolvedValue({});

  expect(await screen.findByText('Chọn một giờ khám mới')).toBeInTheDocument();
  expect(screen.getByText('Lý do: Bác sĩ bận họp')).toBeInTheDocument();
  expect(screen.getByText('còn 30 phút')).toBeInTheDocument();
  expect(screen.getByText('Vui lòng chọn giờ trong ứng dụng.')).toBeInTheDocument();

  const buttons = screen.getAllByRole('button').filter((b) => /\d{2}:\d{2}/.test(b.textContent ?? ''));
  expect(buttons).toHaveLength(2);
  fireEvent.click(buttons[0]);
  await vi.waitFor(() => expect(post).toHaveBeenCalledWith('booking/proposals/proposal-1/accept', { start: t1 }));

  fireEvent.click(await screen.findByRole('button', { name: 'Không chọn giờ nào' }));
  await vi.waitFor(() => expect(post).toHaveBeenCalledWith('booking/proposals/proposal-1/decline', {}));
});

test('Hides an expired proposal', async () => {
  const proposal: Task = {
    resourceType: 'Task',
    id: 'proposal-2',
    status: 'requested',
    intent: 'proposal',
    restriction: { period: { end: new Date(Date.now() - 1000).toISOString() } },
  };
  await setup(() => [], { proposals: [proposal] });
  expect(await screen.findByText('Bạn chưa có lịch hẹn nào sắp tới.')).toBeInTheDocument();
  expect(screen.queryByText('Chọn một giờ khám mới')).not.toBeInTheDocument();
});
