// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { AccessPolicyResource } from '@medplum/fhirtypes';

/**
 * Patients see doctors' free time, and book and cancel through the booking routes.
 * They cannot write these resources directly: it would let them change other people's bookings,
 * or confirm their own.
 */
export const PATIENT_BOOKING_POLICY: AccessPolicyResource[] = [
  { resourceType: 'Appointment', criteria: 'Appointment?_compartment=%patient', readonly: true },
  { resourceType: 'HealthcareService', readonly: true },
  { resourceType: 'Schedule', readonly: true },
  { resourceType: 'Slot', readonly: true, hiddenFields: ['comment'] },
];
