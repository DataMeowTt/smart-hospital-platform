// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

// Must match scripts/terminology/load-icd10-vn.mjs

/** ICD-10 as used in Vietnam (Bộ Y tế, Quyết định 4469/QĐ-BYT): WHO ICD-10 codes with Vietnamese names. */
export const ICD10_SYSTEM = 'http://hl7.org/fhir/sid/icd-10';

/** The diagnoses a clinician can record, with the Ministry's Vietnamese names. */
export const ICD10_VN_VALUESET = 'https://foomedical.example.com/fhir/ValueSet/icd10-vn';
