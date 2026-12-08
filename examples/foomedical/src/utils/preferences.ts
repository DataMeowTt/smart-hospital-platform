// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

export type TextSize = 'normal' | 'large';

const TEXT_SIZE_KEY = 'foomedical-text-size';
const MANTINE_COLOR_SCHEME_KEY = 'mantine-color-scheme-value';

export function getTextSize(): TextSize {
  return localStorage.getItem(TEXT_SIZE_KEY) === 'large' ? 'large' : 'normal';
}

export function setTextSize(size: TextSize): void {
  localStorage.setItem(TEXT_SIZE_KEY, size);
  applyTextSize();
}

export function applyTextSize(): void {
  document.documentElement.style.fontSize = getTextSize() === 'large' ? '112.5%' : '';
}

/**
 * Signing out clears all of localStorage. Call this before signing out, and the returned function after.
 * @returns A function that restores the display preferences.
 */
export function keepPreferences(): () => void {
  const saved = [TEXT_SIZE_KEY, MANTINE_COLOR_SCHEME_KEY].map((key) => [key, localStorage.getItem(key)] as const);
  return () => {
    for (const [key, value] of saved) {
      if (value) {
        localStorage.setItem(key, value);
      }
    }
  };
}
