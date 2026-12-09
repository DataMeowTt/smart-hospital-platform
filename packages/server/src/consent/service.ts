// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { Operator } from '@medplum/core';
import type { Consent, Patient, Reference } from '@medplum/fhirtypes';
import type { SystemRepository } from '../fhir/repo';
import type { ConsentPurpose } from './constants';
import { CONSENT_PURPOSES, CONSENT_SYSTEM, CONSENT_VERSION, getConsentTerms } from './constants';

export interface ConsentDecision {
  readonly purpose: ConsentPurpose;
  readonly granted: boolean;
  readonly dateTime: string | undefined;
  readonly version: string | undefined;
}

/**
 * Builds the Consent resource that records one choice of a patient.
 * It keeps the version and the exact wording the patient saw, so the choice can be shown later as it was made.
 * @param projectId - The project.
 * @param patient - The patient.
 * @param purpose - What the choice is about.
 * @param granted - Whether the patient agreed.
 * @param now - When the choice was made.
 * @returns The Consent resource.
 */
export function buildConsent(
  projectId: string,
  patient: Reference<Patient>,
  purpose: ConsentPurpose,
  granted: boolean,
  now: Date
): Consent {
  const terms = getConsentTerms(purpose);
  return {
    resourceType: 'Consent',
    meta: { project: projectId },
    status: 'active',
    scope: {
      coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }],
    },
    category: [
      { coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Patient Consent' }] },
      { coding: [{ system: CONSENT_SYSTEM, code: purpose }], text: terms.title },
    ],
    patient,
    performer: [patient],
    dateTime: now.toISOString(),
    // The patient opts in explicitly: no choice means no consent
    policyRule: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'OPTIN' }] },
    sourceAttachment: {
      contentType: 'text/plain; charset=utf-8',
      language: 'vi',
      title: `${terms.title} (phiên bản ${CONSENT_VERSION})`,
      data: Buffer.from(terms.text, 'utf8').toString('base64'),
    },
    provision: {
      type: granted ? 'permit' : 'deny',
      purpose: [
        purpose === 'treatment'
          ? { system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason', code: 'TREAT', display: 'treatment' }
          : { system: CONSENT_SYSTEM, code: purpose },
      ],
    },
  };
}

async function findConsent(
  systemRepo: SystemRepository,
  patientId: string,
  purpose: ConsentPurpose
): Promise<WithId<Consent> | undefined> {
  const found = await systemRepo.searchResources<Consent>({
    resourceType: 'Consent',
    filters: [
      { code: 'patient', operator: Operator.EQUALS, value: `Patient/${patientId}` },
      { code: 'category', operator: Operator.EQUALS, value: `${CONSENT_SYSTEM}|${purpose}` },
      { code: 'status', operator: Operator.EQUALS, value: 'active' },
    ],
    sortRules: [{ code: 'date', descending: true }],
    count: 1,
  });
  return found[0];
}

function toDecision(purpose: ConsentPurpose, consent: Consent | undefined): ConsentDecision {
  const version = consent?.sourceAttachment?.title?.match(/phiên bản ([\d-]+)/)?.[1];
  return {
    purpose,
    granted: consent?.provision?.type === 'permit',
    dateTime: consent?.dateTime,
    version,
  };
}

/**
 * Returns the current choice of a patient for each purpose. A purpose never answered counts as not granted.
 * @param systemRepo - The system repository.
 * @param patientId - The patient.
 * @returns One decision per purpose.
 */
export async function getConsentDecisions(systemRepo: SystemRepository, patientId: string): Promise<ConsentDecision[]> {
  return Promise.all(
    CONSENT_PURPOSES.map(async (purpose) => toDecision(purpose, await findConsent(systemRepo, patientId, purpose)))
  );
}

/**
 * Records the choices of a patient. A changed choice updates the same Consent resource, so its
 * version history shows every choice the patient made over time.
 * @param systemRepo - The system repository.
 * @param projectId - The project.
 * @param patientId - The patient.
 * @param choices - The choices, by purpose.
 * @returns The current decisions.
 */
export async function recordConsent(
  systemRepo: SystemRepository,
  projectId: string,
  patientId: string,
  choices: Partial<Record<ConsentPurpose, boolean>>
): Promise<ConsentDecision[]> {
  const patient: Reference<Patient> = { reference: `Patient/${patientId}` };
  const now = new Date();
  await systemRepo.withTransaction(async (txRepo) => {
    for (const purpose of CONSENT_PURPOSES) {
      const granted = choices[purpose];
      if (granted === undefined) {
        continue;
      }
      const consent = buildConsent(projectId, patient, purpose, granted, now);
      const existing = await findConsent(txRepo, patientId, purpose);
      if (existing) {
        await txRepo.updateResource<Consent>({ ...consent, id: existing.id, meta: existing.meta });
      } else {
        await txRepo.createResource<Consent>(consent);
      }
    }
  }, { resourceTypes: ['Consent'], source: 'consent.record' });
  return getConsentDecisions(systemRepo, patientId);
}
