// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { vi } from 'vitest';
import { translateLibraryText, translateText } from './libraryText';

describe('libraryText', () => {
  test('Translates exact matches only', () => {
    expect(translateText(' Continue ')).toBe(' Tiếp tục ');
    expect(translateText('Privacy Policy')).toBe('Chính sách bảo mật');
    expect(translateText('December 2026')).toBe('Tháng 12, 2026');
    expect(translateText('Add Group: Dị ứng')).toBe('Thêm: Dị ứng');
    expect(translateText('Continue taking this medication')).toBe('Continue taking this medication');
    expect(translateText('May')).toBe('May');
    expect(translateText('constructor')).toBe('constructor');
  });

  test('Translates existing, added and changed content', async () => {
    const root = document.createElement('div');
    root.innerHTML = '<button aria-label="Send message">Submit</button>';
    const stop = translateLibraryText(root);
    const button = root.firstElementChild as HTMLButtonElement;
    expect(button).toHaveTextContent('Gửi');
    expect(button).toHaveAttribute('aria-label', 'Gửi tin nhắn');

    (button.firstChild as Text).data = 'Next';
    root.append('Save');
    await vi.waitFor(() => expect(root).toHaveTextContent('TiếpLưu'));
    stop();
  });
});
