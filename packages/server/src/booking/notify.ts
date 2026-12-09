// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, Operator } from '@medplum/core';
import type {
  Appointment,
  Communication,
  Patient,
  Project,
  ProjectMembership,
  Reference,
  User,
} from '@medplum/fhirtypes';
import { sendEmail } from '../email/email';
import type { Repository, SystemRepository } from '../fhir/repo';
import { getLogger } from '../logger';
import type { BookingNotice } from './constants';
import { BOOKING_SYSTEM } from './constants';

export interface Notice {
  readonly patient: Reference<Patient>;
  readonly code: BookingNotice;
  readonly subject: string;
  readonly text: string;
  readonly about?: WithId<Appointment>;
}

/**
 * Stores a notice for a patient. Patients read their notices through `GET /booking/notifications`.
 * @param repo - A system repository, inside the transaction that caused the notice.
 * @param projectId - The project.
 * @param notice - The notice.
 * @returns The stored notice.
 */
export async function createNotice(
  repo: SystemRepository,
  projectId: string | undefined,
  notice: Notice
): Promise<WithId<Communication>> {
  return repo.createResource<Communication>({
    resourceType: 'Communication',
    meta: { project: projectId },
    status: 'completed',
    category: [{ coding: [{ system: BOOKING_SYSTEM, code: notice.code }], text: notice.subject }],
    subject: notice.patient,
    recipient: [notice.patient],
    about: notice.about ? [createReference(notice.about)] : undefined,
    sent: new Date().toISOString(),
    payload: [{ contentString: notice.text }],
  });
}

/**
 * Emails a notice to the patient, if the project sends email. Never throws: the notice is already
 * stored, so a failed email must not undo the change that caused it.
 * @param repo - A system repository.
 * @param projectId - The project.
 * @param notice - The notice.
 */
export async function emailNotice(
  repo: SystemRepository,
  projectId: string | undefined,
  notice: Notice
): Promise<void> {
  try {
    if (!projectId) {
      return;
    }
    const project = await repo.readResource<Project>('Project', projectId);
    if (!project.features?.includes('email')) {
      return;
    }
    const to = await getPatientEmail(repo, notice.patient);
    if (to) {
      await sendEmail(repo, { to, subject: notice.subject, text: notice.text }, project);
    }
  } catch (err) {
    getLogger().warn('Could not email booking notice', { code: notice.code, err });
  }
}

async function getPatientEmail(repo: Repository, patient: Reference<Patient>): Promise<string | undefined> {
  if (!patient.reference) {
    return undefined;
  }
  const resource = await repo.readReference(patient);
  const telecom = resource.telecom?.find((t) => t.system === 'email' && t.value)?.value;
  if (telecom) {
    return telecom;
  }
  const membership = await repo.searchOne<ProjectMembership>({
    resourceType: 'ProjectMembership',
    filters: [{ code: 'profile', operator: Operator.EQUALS, value: patient.reference }],
  });
  if (membership?.user?.reference?.startsWith('User/')) {
    const user = await repo.readReference<User>(membership.user as Reference<User>);
    return user.email;
  }
  return undefined;
}
