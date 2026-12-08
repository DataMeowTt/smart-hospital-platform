// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { createReference } from '@medplum/core';
import type { Appointment, Task } from '@medplum/fhirtypes';
import { DrAliceSmith, HomerSimpson, MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import { TaskInputNote } from './TaskInputNote';

test('Confirms the appointment from its task', async () => {
  const medplum = new MockClient();
  const appointment = await medplum.createResource<Appointment>({
    resourceType: 'Appointment',
    status: 'pending',
    start: '2030-01-01T03:00:00Z',
    end: '2030-01-01T03:30:00Z',
    reasonCode: [{ text: 'Headache' }],
    participant: [
      { actor: createReference(HomerSimpson), status: 'accepted' },
      { actor: createReference(DrAliceSmith), status: 'needs-action' },
    ],
  });
  const task = await medplum.createResource<Task>({
    resourceType: 'Task',
    status: 'requested',
    intent: 'order',
    focus: createReference(appointment),
  });
  const post = vi.spyOn(medplum, 'post').mockImplementation(async () => {
    await medplum.updateResource<Task>({ ...task, status: 'completed' });
    return {
      resourceType: 'Bundle',
      type: 'transaction-response',
      entry: [{ resource: { ...appointment, status: 'booked' } }],
    };
  });
  const onTaskChange = vi.fn();

  render(
    <MemoryRouter>
      <MedplumProvider medplum={medplum}>
        <MantineProvider>
          <TaskInputNote task={task} onTaskChange={onTaskChange} onDeleteTask={vi.fn()} />
        </MantineProvider>
      </MedplumProvider>
    </MemoryRouter>
  );

  expect(await screen.findByText('Headache')).toBeInTheDocument();
  expect(screen.queryByLabelText('Mark as Completed')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Delete Task')).not.toBeInTheDocument();

  expect(screen.queryByText('Set Up Encounter')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Confirm Appointment' }));

  await waitFor(() => expect(onTaskChange).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' })));
  expect(post).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Confirm Appointment' })).not.toBeInTheDocument();
});
