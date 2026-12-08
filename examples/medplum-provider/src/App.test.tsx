// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, test } from 'vitest';
import { App } from './App';

const HOME_TITLE = 'Quản lý khám chữa bệnh ở cùng một nơi';

async function setup(path: string): Promise<void> {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <MedplumProvider medplum={new MockClient()}>
          <MantineProvider>
            <App />
          </MantineProvider>
        </MedplumProvider>
      </MemoryRouter>
    );
  });
}

describe('App', () => {
  test('Shows the home page at the root path', async () => {
    await setup('/');
    expect(await screen.findByText(HOME_TITLE)).toBeInTheDocument();
  });

  test('Logo returns to the home page', async () => {
    await setup('/Calendar/Schedule');
    expect(screen.queryByText(HOME_TITLE)).not.toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Home' })));
    expect(await screen.findByText(HOME_TITLE)).toBeInTheDocument();
  });
});
