// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { App } from '../App';
import { keepPreferences } from '../utils/preferences';

describe('SettingsPage', () => {
  let medplum: MockClient;

  beforeEach(async () => {
    localStorage.clear();
    medplum = new MockClient();
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/account/membership-and-billing']}>
          <MedplumProvider medplum={medplum}>
            <MantineProvider>
              <App />
            </MantineProvider>
          </MedplumProvider>
        </MemoryRouter>
      );
    });
    const menuButton = document.querySelector('header [aria-haspopup="menu"]') as HTMLElement;
    await act(async () => fireEvent.click(menuButton));
    await act(async () => fireEvent.click(await screen.findByText('Cài đặt')));
    expect(await screen.findByRole('heading', { name: 'Cài đặt' })).toBeInTheDocument();
  });

  test('Changes theme and text size, and keeps them after sign out', async () => {
    fireEvent.click(screen.getByLabelText('Tối'));
    fireEvent.click(screen.getByLabelText('Lớn'));
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark');
    expect(document.documentElement.style.fontSize).toBe('112.5%');

    const before = { ...localStorage };
    const restorePreferences = keepPreferences();
    localStorage.clear();
    restorePreferences();
    expect(localStorage.getItem('mantine-color-scheme-value')).toBe('dark');
    expect(localStorage.getItem('foomedical-text-size')).toBe(before['foomedical-text-size']);
  });

  test('Changes password only when the new passwords match', async () => {
    const post = vi.spyOn(medplum, 'post').mockResolvedValue({});
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    fireEvent.change(await screen.findByLabelText(/Mật khẩu hiện tại/), { target: { value: 'old' } });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/), { target: { value: 'different' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' })));
    expect(screen.getByText('Mật khẩu mới không khớp')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/), { target: { value: 'new-password' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' })));
    expect(post).toHaveBeenCalledWith('auth/changepassword', { oldPassword: 'old', newPassword: 'new-password' });
  });
});
