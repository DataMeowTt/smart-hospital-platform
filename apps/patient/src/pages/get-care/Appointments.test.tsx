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
  extras: { proposals?: Task[]; notices?: Communication[]; waitlist?: Task[] } = {}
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
    if (url.toString().includes('booking/waitlist')) {
      return extras.waitlist ?? [];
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
  // A pending booking has no doctor's time to move yet: it can only be cancelled
  expect(screen.queryByRole('button', { name: 'Đổi lịch' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Hủy lịch' }));
  const dialog = within(await screen.findByRole('dialog'));
  const confirm = dialog.getByRole('button', { name: 'Hủy lịch' });
  expect(confirm).toBeDisabled();
  fireEvent.click(dialog.getByLabelText('Lý do khác'));
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText(/Lý do của bạn/), { target: { value: 'Con bị ốm' } });
  fireEvent.click(confirm);
  expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith(expect.stringMatching(/^booking\/.+\/cancel$/), {
    reasonCode: 'other',
    note: 'Con bị ốm',
  });
});

test('A confirmed visit close to its time can no longer be changed here', async () => {
  await setup((patient) => [
    appointment(patient, { status: 'booked', start: new Date(Date.now() + 10 * HOUR).toISOString() }),
  ]);
  expect(await screen.findByText(/Đã quá hạn đổi hoặc hủy \(trước giờ khám 24 giờ\)/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Hủy lịch' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Đổi lịch' })).not.toBeInTheDocument();
});

test('Asks the doctor to move a confirmed visit', async () => {
  const start = new Date(Date.now() + 48 * HOUR);
  start.setUTCMinutes(0, 0, 0);
  const newTime = new Date(start.getTime() + HOUR).toISOString();
  const { medplum } = await setup((patient) => [
    appointment(patient, { status: 'booked', start: start.toISOString(), slot: [{ reference: 'Slot/slot-1' }] }),
  ]);
  vi.spyOn(medplum, 'readReference').mockResolvedValue({
    resourceType: 'Slot',
    schedule: { reference: 'Schedule/sch-1' },
  } as never);
  const get = medplum.get;
  vi.mocked(get).mockImplementation((async (url: string | URL) => {
    const text = url.toString();
    if (text.includes('$find')) {
      const found = [start.toISOString(), newTime].map((s) => ({
        resource: { resourceType: 'Appointment', status: 'proposed', participant: [], start: s },
      }));
      return { resourceType: 'Bundle', type: 'searchset', entry: found };
    }
    return text.includes('booking/') ? [] : Promise.reject(new Error(text));
  }) as never);
  const post = vi.spyOn(medplum, 'post').mockResolvedValue({});

  fireEvent.click(await screen.findByRole('button', { name: 'Đổi lịch' }));
  const dialog = within(await screen.findByRole('dialog'));
  // The current time is not offered again
  const times = await dialog.findAllByRole('button', { name: /^\d{2}:\d{2}$/ });
  expect(times).toHaveLength(1);
  fireEvent.click(times[0]);
  fireEvent.click(dialog.getByRole('button', { name: 'Gửi yêu cầu đổi lịch' }));
  await vi.waitFor(() => expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/reschedule$/), { start: newTime }));
  const url = new URL(vi.mocked(get).mock.calls.find((c) => c[0].toString().includes('$find'))?.[0] as URL);
  expect(url.searchParams.get('schedule')).toBe('Schedule/sch-1');
});

test('Shows an open reschedule request on the visit, and takes it back', async () => {
  const { medplum } = await setup((patient) => [
    appointment(patient, { id: 'visit-1', status: 'booked', start: new Date(Date.now() + 48 * HOUR).toISOString() }),
    appointment(patient, {
      id: 'request-1',
      start: new Date(Date.now() + 72 * HOUR).toISOString(),
      extension: [{ url: `${BOOKING_SYSTEM}/replaces`, valueReference: { reference: 'Appointment/visit-1' } }],
    }),
  ]);
  const post = vi.spyOn(medplum, 'post').mockResolvedValue({});

  expect(await screen.findByText(/Đang chờ bác sĩ duyệt đổi sang/)).toBeInTheDocument();
  // The request is shown on the visit, not as a visit of its own
  expect(screen.queryByText('Chờ xác nhận')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Đổi lịch' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hủy lịch' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Rút yêu cầu đổi lịch' }));
  await vi.waitFor(() => expect(post).toHaveBeenCalledWith('booking/request-1/cancel', {}));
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

test('Shows times the patient waits for, and leaves the waiting list', async () => {
  const entry: Task = {
    resourceType: 'Task',
    id: 'wait-1',
    status: 'requested',
    intent: 'order',
    description: 'Chờ giờ 10:00, Thứ Sáu, 11/12/2026 với bác sĩ Phạm Thị Bích Ngọc',
  };
  const { medplum } = await setup(() => [], { waitlist: [entry] });
  const post = vi.spyOn(medplum, 'post').mockResolvedValue({});

  expect(await screen.findByText('Đang chờ chỗ trống')).toBeInTheDocument();
  expect(screen.getByText(entry.description as string)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Rút đăng ký' }));
  await vi.waitFor(() => expect(post).toHaveBeenCalledWith('booking/waitlist/wait-1/cancel', {}));
});
