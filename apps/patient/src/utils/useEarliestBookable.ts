// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';

/**
 * Returns the earliest start time a patient can still book, kept current while the page stays open,
 * so free times that have passed, or are now too close, drop out of the list.
 * @param minLeadMinutes - How far ahead of the visit a patient must book.
 * @returns The earliest bookable start, in milliseconds since the epoch.
 */
export function useEarliestBookable(minLeadMinutes: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now + (minLeadMinutes ?? 0) * 60_000;
}
