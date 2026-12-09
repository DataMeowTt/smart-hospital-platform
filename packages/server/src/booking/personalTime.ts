// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Resource } from '@medplum/fhirtypes';
import type { Repository } from '../fhir/repo';
import { ruleError } from '../primarydoctor/rules';

/** The clinic is in Asia/Ho_Chi_Minh, which has no daylight saving time. */
const CLINIC_UTC_OFFSET = '+07:00';
/**
 * Buffer slots that $book adds around a visit belong to the visit, not to personal time. Buffers a
 * caller sends to $book carry no reason at all.
 */
const BUFFER_COMMENTS = new Set(['buffer before appointment', 'buffer after appointment']);
export const PAST_PERSONAL_TIME_MESSAGE = 'Không thêm lịch riêng vào thời gian đã qua';

/**
 * Stops staff from blocking time that has passed. A doctor's personal time is a busy-unavailable
 * Slot with a reason in its comment. It may start today, so leave can cover the whole of today, and time already under way may
 * keep its start; time that has ended cannot be added or changed. Deleting is always allowed.
 * The booking flow writes its own slots as the system, which is not checked.
 * @param repo - The repository doing the write.
 * @param existing - The resource before the write, if any.
 * @param updated - The resource after the write.
 * @param now - The current time.
 */
export function applyPersonalTimeRules(
  repo: Repository,
  existing: Resource | undefined,
  updated: Resource,
  now = new Date()
): void {
  if (
    repo.isSuperAdmin() ||
    updated.resourceType !== 'Slot' ||
    updated.status !== 'busy-unavailable' ||
    !updated.comment?.trim() ||
    BUFFER_COMMENTS.has(updated.comment)
  ) {
    return;
  }
  const before = existing?.resourceType === 'Slot' ? existing : undefined;
  if (before?.status === 'busy-unavailable' && before.start === updated.start && before.end === updated.end) {
    // Only the reason or other details changed
    return;
  }
  const start = Date.parse(updated.start);
  const end = Date.parse(updated.end);
  const keptStart = before?.start !== undefined && Date.parse(before.start) === start;
  if (!(end > now.getTime()) || (!keptStart && !(start >= startOfClinicDay(now)))) {
    throw ruleError(PAST_PERSONAL_TIME_MESSAGE);
  }
}

function startOfClinicDay(now: Date): number {
  // en-CA formats dates as YYYY-MM-DD
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
  return Date.parse(`${day}T00:00:00${CLINIC_UTC_OFFSET}`);
}
