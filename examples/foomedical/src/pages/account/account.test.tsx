// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { forbidden, OperationOutcomeError } from '@medplum/core';
import type { Patient, Practitioner } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { Suspense } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import type { PrimaryDoctorStatus } from '../../utils/primaryDoctor';
import { MembershipAndBilling } from './MembershipAndBilling';
import { Profile } from './Profile';
import { Provider } from './Provider';

describe('Account pages', () => {
  let medplum: MockClient;
  let patient: Patient & { id: string };
  let status: PrimaryDoctorStatus;

  beforeEach(async () => {
    medplum = new MockClient({ cacheTime: 60000 });
    patient = await medplum.createResource<Patient>({
      resourceType: 'Patient',
      name: [{ given: ['Test'], family: 'Patient' }],
      gender: 'male',
      birthDate: '2000-01-01',
    });
    const practitioner = await medplum.createResource<Practitioner>({
      resourceType: 'Practitioner',
      name: [{ given: ['Bob'], family: 'Jones' }],
    });
    // MockClient does not index the Practitioner "active" search parameter
    vi.spyOn(medplum, 'searchResources').mockResolvedValue(Object.assign([practitioner], { bundle: {} }) as never);
    status = {};
    const get = medplum.get.bind(medplum);
    vi.spyOn(medplum, 'get').mockImplementation(((url: string, options?: object) =>
      url === 'primary-doctor' ? Promise.resolve(status) : get(url, options)) as never);
    // Stays stale for the whole test, like the real client
    medplum.setProfile(patient);
  });

  async function setup(page: JSX.Element): Promise<void> {
    cleanup();
    await act(async () => {
      render(
        <MemoryRouter>
          <MedplumProvider medplum={medplum}>
            <MantineProvider>
              <Notifications />
              <Suspense fallback="Loading">{page}</Suspense>
            </MantineProvider>
          </MedplumProvider>
        </MemoryRouter>
      );
    });
  }

  async function saveProfile(): Promise<void> {
    const update = vi.spyOn(medplum, 'updateResource');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lưu' }))[0]);
    await vi.waitFor(() => expect(update).toHaveBeenCalled());
    await act(async () => {
      await update.mock.results[0].value;
    });
    update.mockRestore();
  }

  function readPatient(): Promise<Patient> {
    return medplum.readResource('Patient', patient.id, { cache: 'reload' });
  }

  test('Saves profile without an address', async () => {
    await setup(<Profile />);
    fireEvent.change(await screen.findByLabelText('Tên'), { target: { value: 'Updated' } });
    await saveProfile();
    const saved = await readPatient();
    expect(saved.name?.[0].given).toEqual(['Updated']);
    expect(saved.address).toBeUndefined();
  });

  test('Profile saves keep existing data', async () => {
    await setup(<Profile />);
    fireEvent.change(await screen.findByPlaceholderText('Thành phố'), { target: { value: 'Hanoi' } });
    await saveProfile();
    await setup(<Profile />);
    await saveProfile();
    expect((await readPatient()).address?.[0].city).toBe('Hanoi');
  });

  test('Chooses a provider, then requests a change with a reason', async () => {
    const post = vi.spyOn(medplum, 'post').mockResolvedValue({});
    await setup(<Provider />);
    status = { doctor: { reference: 'Practitioner/old', display: 'Alice Smith' } };
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn Bob Jones' }));
    expect(await screen.findByText('Bác sĩ của tôi')).toBeInTheDocument();
    expect(post).toHaveBeenLastCalledWith('primary-doctor/choose', { doctorId: expect.any(String) });

    fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu đổi bác sĩ chính' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn Bob Jones' }));
    expect(screen.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: 'Gần nhà' } });
    status = { ...status, request: { resourceType: 'Task', status: 'requested', intent: 'order' } };
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));
    expect(await screen.findByText('Đang chờ quản trị viên duyệt')).toBeInTheDocument();
    expect(post).toHaveBeenLastCalledWith('primary-doctor/requests', {
      doctorId: expect.any(String),
      reason: 'Gần nhà',
    });
    expect(screen.getByRole('button', { name: 'Yêu cầu đổi bác sĩ chính' })).toBeDisabled();
  });

  test('Pages through providers and searches names without accents', async () => {
    const names = [...Array.from({ length: 11 }, (_, i) => `Bác sĩ ${i + 1}`), 'Đặng Quốc Bảo'];
    const practitioners = names.map((text, i) => ({ resourceType: 'Practitioner', id: `${i}`, name: [{ text }] }));
    vi.spyOn(medplum, 'searchResources').mockResolvedValue(practitioners as never);
    await setup(<Provider />);
    expect(await screen.findAllByText('Chọn')).toHaveLength(10);

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(screen.getAllByText('Chọn')).toHaveLength(2);

    // Searching from page 2 covers all pages and returns to page 1
    const search = screen.getByLabelText('Tìm bác sĩ theo tên');
    fireEvent.change(search, { target: { value: 'bac si 1' } });
    expect(screen.getAllByText('Chọn')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Trang sau' })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'dang quoc' } });
    expect(screen.getByRole('button', { name: 'Chọn Đặng Quốc Bảo' })).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'xyz' } });
    expect(screen.getByText('Không tìm thấy bác sĩ phù hợp.')).toBeInTheDocument();
  });

  test('Shows an error when providers cannot be read', async () => {
    vi.spyOn(medplum, 'searchResources').mockRejectedValue(new OperationOutcomeError(forbidden));
    await setup(<Provider />);
    expect(await screen.findByText('Không tải được danh sách bác sĩ')).toBeInTheDocument();
  });

  test('Shows membership prices for the selected billing cycle', async () => {
    vi.spyOn(medplum, 'searchResources').mockReturnValue({ read: () => [] } as never);
    await setup(<MembershipAndBilling />);
    expect(screen.getByText('199.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Chưa có thông tin bảo hiểm')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Theo năm (miễn phí 2 tháng)'));
    expect(screen.getByText('Tiết kiệm 398.000 ₫')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Chọn gói Plus' }));
    expect(await screen.findByText('1.990.000 ₫ / năm')).toBeInTheDocument();
    expect(screen.getByText(/bạn chưa bị tính phí/)).toBeInTheDocument();
  });
});
