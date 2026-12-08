// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient } from '@medplum/core';
import type { Coding } from '@medplum/fhirtypes';

// Must match packages/server/src/primarydoctor/rules.ts
const PRIMARY_DOCTOR_SYSTEM = 'https://foomedical.example.com/primary-doctor';
const PRIMARY_DOCTOR_SETTING = 'primaryDoctorRules';

export const NOT_PATIENT_CHAT = { '_tag:not': `${PRIMARY_DOCTOR_SYSTEM}|chat` };

/**
 * Returns the tag that the server puts on chats between the signed-in doctor and their own patients.
 * The server already hides other doctors' chats from doctors, but not from project admins.
 * @param medplum - The Medplum client.
 * @returns The tag, or undefined if the project does not use primary doctors.
 */
export function getPrimaryDoctorTag(medplum: MedplumClient): Coding | undefined {
  const enabled = medplum.getProject()?.setting?.some((s) => s.name === PRIMARY_DOCTOR_SETTING && s.valueBoolean);
  const code = medplum.getProfile()?.id;
  return enabled && code ? { system: PRIMARY_DOCTOR_SYSTEM, code } : undefined;
}
