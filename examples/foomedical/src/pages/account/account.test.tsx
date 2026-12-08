// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { forbidden, OperationOutcomeError } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { Suspense } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Profile } from './Profile';
import { Provider } from './Provider';

describe('Account pages', () => {
  let medplum: MockClient;
  let patient: Patient & { id: string };

  beforeEach(async () => {
    medplum = new MockClient({ cacheTime: 60000 });
    patient = await medplum.createResource<Patient>({
      resourceType: 'Patient',
      name: [{ given: ['Test'], family: 'Patient' }],
      gender: 'male',
      birthDate: '2000-01-01',
    });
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
    fireEvent.click((await screen.findAllByRole('button', { name: 'Save' }))[0]);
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
    fireEvent.change(await screen.findByLabelText('First Name'), { target: { value: 'Updated' } });
    await saveProfile();
    const saved = await readPatient();
    expect(saved.name?.[0].given).toEqual(['Updated']);
    expect(saved.address).toBeUndefined();
  });

  test('Chooses and changes provider, and profile saves keep existing data', async () => {
    await setup(<Profile />);
    fireEvent.change(await screen.findByPlaceholderText('City'), { target: { value: 'Hanoi' } });
    await saveProfile();

    await setup(<Provider />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose Alice Smith' }));
    expect(await screen.findByText('My Provider')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Choose a Primary Care Provider' }));
    expect(await screen.findByRole('button', { name: 'Choose Alice Smith' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('My Provider')).toBeInTheDocument();

    await setup(<Profile />);
    await saveProfile();
    const saved = await readPatient();
    expect(saved.address?.[0].city).toBe('Hanoi');
    expect(saved.generalPractitioner).toMatchObject([{ display: 'Alice Smith' }]);
  });

  test('Shows an error when providers cannot be read', async () => {
    vi.spyOn(medplum, 'searchResources').mockRejectedValue(new OperationOutcomeError(forbidden));
    await setup(<Provider />);
    expect(await screen.findByText('Unable to load providers')).toBeInTheDocument();
  });
});
