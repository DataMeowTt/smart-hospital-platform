// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient } from '@medplum/core';
import type { Communication, Practitioner, Reference, Task } from '@medplum/fhirtypes';

// Must match packages/server/src/primarydoctor/rules.ts
const PRIMARY_DOCTOR_SYSTEM = 'https://foomedical.example.com/primary-doctor';

export const CHAT_SEARCH = `_tag=${PRIMARY_DOCTOR_SYSTEM}|chat&part-of:missing=true&_sort=-sent&_count=100`;

export interface PrimaryDoctorStatus {
  readonly doctor?: Reference<Practitioner>;
  /** The most recent change request, whatever its status. */
  readonly request?: Task;
}

export function getPrimaryDoctorStatus(medplum: MedplumClient): Promise<PrimaryDoctorStatus> {
  return medplum.get('primary-doctor', { cache: 'reload' });
}

/**
 * Returns true if the chat is with the current primary doctor. Other chats are read-only.
 * @param chat - The chat thread.
 * @returns True if messages can be sent.
 */
export function isActiveChat(chat: Communication): boolean {
  return !!chat.meta?.tag?.some((t) => t.system === PRIMARY_DOCTOR_SYSTEM && t.code !== 'chat');
}
