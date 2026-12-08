// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import type { Appointment, Patient } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Appointments } from './Appointments';

test('Shows and cancels an upcoming appointment', async () => {
  const medplum = new MockClient();
  const patient = await medplum.createResource<Patient>({ resourceType: 'Patient' });
  medplum.setProfile(patient);
  const appointment = await medplum.createResource<Appointment>({
    resourceType: 'Appointment',
    status: 'pending',
    start: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    reasonCode: [{ text: 'Đau đầu' }],
    participant: [{ actor: { reference: `Patient/${patient.id}` }, status: 'accepted' }],
  });
  // MockClient does not index the Appointment "patient" search parameter
  vi.spyOn(medplum, 'searchResources').mockImplementation((async () => [
    await medplum.readResource('Appointment', appointment.id),
  ]) as never);
  const post = vi.spyOn(medplum, 'post').mockImplementation(async () => {
    return medplum.updateResource({ ...appointment, status: 'cancelled' });
  });

  render(
    <MemoryRouter>
      <MedplumProvider medplum={medplum}>
        <MantineProvider>
          <Appointments />
        </MantineProvider>
      </MedplumProvider>
    </MemoryRouter>
  );

  expect(await screen.findByText('Chờ xác nhận')).toBeInTheDocument();
  expect(screen.getByText('Lý do: Đau đầu')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Hủy lịch' }));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hủy lịch' }));
  expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith(`booking/${appointment.id}/cancel`, {});
});
