// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { act, renderHook } from '@testing-library/react';
import { useEarliestBookable } from './useEarliestBookable';

describe('useEarliestBookable', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('moves forward while the page stays open', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T03:00:00Z'));
    const { result } = renderHook(() => useEarliestBookable(60));
    expect(result.current).toBe(new Date('2026-12-09T04:00:00Z').getTime());

    act(() => {
      vi.advanceTimersByTime(10 * 60_000);
    });
    expect(result.current).toBe(new Date('2026-12-09T04:10:00Z').getTime());
  });
});
