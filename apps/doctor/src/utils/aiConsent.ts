// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient } from '@medplum/core';
import { formatHumanName } from '@medplum/core';
import type { Consent, Patient } from '@medplum/fhirtypes';

// Must match packages/server/src/consent/constants.ts
export const CONSENT_SYSTEM = 'https://foomedical.example.com/consent';
export const AI_ASSISTANT_PURPOSE = 'ai-assistant';

/**
 * Returns the patients who have not agreed to the AI assistant using their records.
 * Patients opt in explicitly: no answer counts as no.
 * @param medplum - The Medplum client.
 * @param patients - Patient references, such as Patient/123.
 * @returns The references of the patients without consent.
 */
export async function getPatientsWithoutAiConsent(medplum: MedplumClient, patients: string[]): Promise<string[]> {
  const unique = [...new Set(patients)];
  if (unique.length === 0) {
    return [];
  }
  const consents = await medplum.searchResources(
    'Consent',
    {
      patient: unique.join(','),
      category: `${CONSENT_SYSTEM}|${AI_ASSISTANT_PURPOSE}`,
      status: 'active',
      _sort: '-date',
      _count: String(unique.length * 5),
    },
    { cache: 'no-cache' }
  );
  // Newest first: the first record found for a patient is their current choice
  const latest = new Map<string, Consent>();
  for (const consent of consents) {
    const patient = consent.patient?.reference;
    if (patient && !latest.has(patient)) {
      latest.set(patient, consent);
    }
  }
  return unique.filter((patient) => latest.get(patient)?.provision?.type !== 'permit');
}

/**
 * Stops patient records from reaching the AI assistant unless each patient agreed to it.
 * @param medplum - The Medplum client.
 * @param patients - Patient references, such as Patient/123.
 */
export async function assertAiConsent(medplum: MedplumClient, patients: string[]): Promise<void> {
  const missing = await getPatientsWithoutAiConsent(medplum, patients);
  if (missing.length === 0) {
    return;
  }
  const names = await Promise.all(
    missing.map(async (reference) => {
      try {
        const patient = await medplum.readReference<Patient>({ reference });
        return formatHumanName(patient.name?.[0]) || reference;
      } catch {
        return reference;
      }
    })
  );
  throw new Error(
    `${names.join(', ')} chưa đồng ý cho dùng trợ lý AI với hồ sơ của mình. ` +
      'Vui lòng xem hồ sơ trực tiếp, không qua trợ lý AI.'
  );
}
