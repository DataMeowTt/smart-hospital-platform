// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient } from '@medplum/core';

// Must match packages/server/src/consent/constants.ts
export type ConsentPurpose = 'treatment' | 'ai-assistant';

export interface ConsentTerms {
  readonly purpose: ConsentPurpose;
  readonly title: string;
  readonly text: string;
  readonly required: boolean;
}

export interface ConsentTermsResponse {
  readonly version: string;
  readonly terms: ConsentTerms[];
}

export interface ConsentDecision {
  readonly purpose: ConsentPurpose;
  readonly granted: boolean;
  readonly dateTime?: string;
  readonly version?: string;
}

export interface ConsentStatus {
  readonly version: string;
  readonly decisions: ConsentDecision[];
}

export type ConsentChoices = Partial<Record<ConsentPurpose, boolean>>;

/** Choices made on the sign-up page, kept until the new account can record them. */
const PENDING_KEY = 'pendingConsent';

export function getConsentTerms(medplum: MedplumClient): Promise<ConsentTermsResponse> {
  return medplum.get<ConsentTermsResponse>('consent/terms');
}

export function getConsentStatus(medplum: MedplumClient): Promise<ConsentStatus> {
  return medplum.get<ConsentStatus>('consent', { cache: 'reload' });
}

export function saveConsent(medplum: MedplumClient, version: string, choices: ConsentChoices): Promise<ConsentStatus> {
  return medplum.post<ConsentStatus>('consent', { version, choices });
}

export function isGranted(status: ConsentStatus | undefined, purpose: ConsentPurpose): boolean {
  return !!status?.decisions.some((d) => d.purpose === purpose && d.granted);
}

export function setPendingConsent(version: string, choices: ConsentChoices): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ version, choices }));
}

/**
 * Records the choices made on the sign-up page, if any, once the patient is signed in.
 * @param medplum - The Medplum client, signed in as the patient.
 * @returns The patient's consent status.
 */
export async function loadConsentStatus(medplum: MedplumClient): Promise<ConsentStatus> {
  const pending = sessionStorage.getItem(PENDING_KEY);
  if (pending) {
    sessionStorage.removeItem(PENDING_KEY);
    try {
      const { version, choices } = JSON.parse(pending) as { version: string; choices: ConsentChoices };
      return await saveConsent(medplum, version, choices);
    } catch (err) {
      // Wording changed or the request failed: the patient is asked again
      console.error(err);
    }
  }
  return getConsentStatus(medplum);
}
