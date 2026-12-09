// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX, ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Privacy } from '../pages/account/Privacy';
import { RegisterPage } from '../pages/RegisterPage';
import type { ConsentChoices, ConsentStatus, ConsentTermsResponse } from '../utils/consent';
import { ConsentGate } from './ConsentGate';

const TERMS: ConsentTermsResponse = {
  version: '2026-12-09',
  terms: [
    { purpose: 'treatment', title: 'Đồng ý khám chữa bệnh', text: 'Nội dung khám chữa bệnh', required: true },
    { purpose: 'ai-assistant', title: 'Đồng ý trợ lý AI', text: 'Nội dung trợ lý AI', required: false },
  ],
};

function statusOf(choices: ConsentChoices): ConsentStatus {
  return {
    version: TERMS.version,
    decisions: TERMS.terms.map((t) => ({ purpose: t.purpose, granted: !!choices[t.purpose] })),
  };
}

describe('Consent', () => {
  let medplum: MockClient;
  let stored: ConsentChoices;
  let post: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    medplum = new MockClient();
    stored = {};
    vi.spyOn(medplum, 'getProfile').mockReturnValue({ resourceType: 'Patient', id: 'p1' });
    const originalGet = medplum.get.bind(medplum);
    vi.spyOn(medplum, 'get').mockImplementation(((url: string | URL, options?: RequestInit) => {
      const path = url.toString();
      if (path.endsWith('consent/terms')) {
        return Promise.resolve(TERMS);
      }
      if (path.endsWith('consent')) {
        return Promise.resolve(statusOf(stored));
      }
      return originalGet(url, options);
    }) as typeof medplum.get);
    post = vi.fn(async (_url: string, body: { version: string; choices: ConsentChoices }) => {
      stored = { ...stored, ...body.choices };
      return statusOf(stored);
    });
    vi.spyOn(medplum, 'post').mockImplementation(post as unknown as typeof medplum.post);
  });

  function Wrapper({ children }: { children: ReactNode }): JSX.Element {
    return (
      <MemoryRouter>
        <MedplumProvider medplum={medplum}>
          <MantineProvider>{children}</MantineProvider>
        </MedplumProvider>
      </MemoryRouter>
    );
  }

  async function renderGate(): Promise<void> {
    await act(async () => {
      render(
        <ConsentGate>
          <div>Ứng dụng</div>
        </ConsentGate>,
        { wrapper: Wrapper }
      );
    });
  }

  test('A patient who has not agreed must agree to treatment before using the app', async () => {
    const user = userEvent.setup();
    await renderGate();

    expect(await screen.findByText('Đồng ý xử lý dữ liệu')).toBeInTheDocument();
    expect(screen.queryByText('Ứng dụng')).not.toBeInTheDocument();
    const submit = screen.getByRole('button', { name: 'Xác nhận và tiếp tục' });
    // The AI assistant alone is not enough
    await user.click(screen.getByRole('checkbox', { name: /Đồng ý trợ lý AI/ }));
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /Đồng ý khám chữa bệnh/ }));
    await user.click(submit);

    expect(await screen.findByText('Ứng dụng')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('consent', {
      version: TERMS.version,
      choices: { treatment: true, 'ai-assistant': true },
    });
  });

  test('A patient who already agreed goes straight to the app', async () => {
    stored = { treatment: true };
    await renderGate();
    expect(await screen.findByText('Ứng dụng')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  test('Staff accounts are not asked', async () => {
    vi.mocked(medplum.getProfile).mockReturnValue({ resourceType: 'Practitioner', id: 'd1' } as never);
    await renderGate();
    expect(screen.getByText('Ứng dụng')).toBeInTheDocument();
  });

  test('Sign-up asks for consent first, then records it once the account exists', async () => {
    const user = userEvent.setup();
    await act(async () => {
      render(<RegisterPage />, { wrapper: Wrapper });
    });

    expect(await screen.findByText('Bước 1/2')).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Tiếp tục tạo tài khoản' });
    expect(next).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Đồng ý khám chữa bệnh/ }));
    await user.click(next);
    expect(await screen.findByText('Bước 2/2')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    // After the account is created and signed in, the gate records the choices from sign-up
    await renderGate();
    expect(await screen.findByText('Ứng dụng')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('consent', {
      version: TERMS.version,
      choices: { treatment: true, 'ai-assistant': false },
    });
    expect(sessionStorage.getItem('pendingConsent')).toBeNull();
  });

  test('The patient turns the AI assistant on and off in account settings', async () => {
    const user = userEvent.setup();
    stored = { treatment: true };
    await act(async () => {
      render(<Privacy />, { wrapper: Wrapper });
    });

    const toggle = await screen.findByRole('switch', { name: 'Đồng ý trợ lý AI' });
    expect(toggle).not.toBeChecked();
    // Treatment consent cannot be switched off from the app
    expect(screen.queryByRole('switch', { name: 'Đồng ý khám chữa bệnh' })).not.toBeInTheDocument();

    await user.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    expect(post).toHaveBeenLastCalledWith('consent', { version: TERMS.version, choices: { 'ai-assistant': true } });

    await user.click(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(post).toHaveBeenLastCalledWith('consent', { version: TERMS.version, choices: { 'ai-assistant': false } });
  });
});
