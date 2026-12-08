// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { getResourceTypes, Operator, projectAdminResourceTypes, protectedResourceTypes } from '@medplum/core';
import type {
  AccessPolicy,
  AccessPolicyResource,
  Communication,
  Patient,
  Practitioner,
  Project,
} from '@medplum/fhirtypes';
import { PRACTITIONER_READONLY_RESOURCE_TYPES } from '../fhir/operations/projectinit';
import type { SystemRepository } from '../fhir/repo';
import {
  CHANGE_REQUEST_CODE,
  CHAT_TAG,
  hasPrimaryDoctorRules,
  isChat,
  PRIMARY_DOCTOR_SETTING,
  PRIMARY_DOCTOR_SYSTEM,
} from './rules';
import { archiveChat, startChat } from './service';

/**
 * Builds the doctor access policy. Access policies are additive, so this cannot use a `*` entry:
 * it would also grant access to other doctors' chats.
 * @returns The access policy entries.
 */
export function buildDoctorAccessPolicy(): AccessPolicyResource[] {
  const restricted: AccessPolicyResource[] = [
    // Chats with their own patients
    { resourceType: 'Communication', criteria: `Communication?_tag=${PRIMARY_DOCTOR_SYSTEM}|%profile.id` },
    // Everything that is not a patient chat, such as faxes and notes
    { resourceType: 'Communication', criteria: `Communication?_tag:not=${PRIMARY_DOCTOR_SYSTEM}|${CHAT_TAG}` },
    { resourceType: 'Task', criteria: `Task?code:not=${PRIMARY_DOCTOR_SYSTEM}|${CHANGE_REQUEST_CODE}` },
    // Each of these could be used to get around the rules above
    { resourceType: 'AccessPolicy', readonly: true },
    { resourceType: 'Bot', readonly: true },
    { resourceType: 'ClientApplication', readonly: true, hiddenFields: ['secret', 'retiringSecret'] },
    { resourceType: 'Subscription', criteria: 'Subscription?type=websocket' },
  ];
  const excluded = new Set<string>([
    ...restricted.map((r) => r.resourceType),
    ...projectAdminResourceTypes,
    ...protectedResourceTypes,
  ]);
  return [
    ...restricted,
    ...getResourceTypes()
      .filter((resourceType) => !excluded.has(resourceType))
      .map((resourceType) =>
        PRACTITIONER_READONLY_RESOURCE_TYPES.includes(resourceType)
          ? { resourceType, readonly: true }
          : { resourceType }
      ),
  ];
}

/**
 * Turns on the primary doctor rules for a project. Existing patient chats are archived, and each
 * patient who has a primary doctor gets a new chat with that doctor.
 * @param systemRepo - The system repository.
 * @param projectId - The project id.
 */
export async function setupPrimaryDoctorRules(systemRepo: SystemRepository, projectId: string): Promise<void> {
  const project = await systemRepo.readResource<Project>('Project', projectId);
  if (hasPrimaryDoctorRules(project)) {
    throw new Error('Primary doctor rules are already on');
  }

  const doctorPolicy = project.defaultAccessPolicies?.find((p) => p.profileType === 'Practitioner')?.accessPolicy;
  if (!doctorPolicy) {
    throw new Error('Project has no default Practitioner access policy');
  }

  await systemRepo.withTransaction(
    async (txRepo) => {
      const projectFilter = { code: '_project', operator: Operator.EQUALS, value: projectId };
      const chats: Parameters<typeof archiveChat>[1][] = [];
      await txRepo.processAllResources<Communication>(
        { resourceType: 'Communication', filters: [projectFilter] },
        async (c) => {
          const participants = [c.sender, ...(c.recipient ?? [])];
          if (!isChat(c) && participants.some((p) => p?.reference?.startsWith('Patient/'))) {
            chats.push(c);
          }
        }
      );
      for (const chat of chats) {
        await archiveChat(txRepo, chat);
      }

      const patients: Parameters<typeof startChat>[1][] = [];
      await txRepo.processAllResources<Patient>(
        { resourceType: 'Patient', filters: [projectFilter] },
        async (patient) => {
          patients.push(patient);
        }
      );
      for (const patient of patients) {
        const [resourceType, doctorId] = patient.generalPractitioner?.[0]?.reference?.split('/') ?? [];
        if (resourceType === 'Practitioner') {
          await startChat(txRepo, patient, await txRepo.readResource<Practitioner>('Practitioner', doctorId));
        }
      }

      await txRepo.updateResource<AccessPolicy>({
        ...(await txRepo.readReference<AccessPolicy>(doctorPolicy)),
        resource: buildDoctorAccessPolicy(),
      });
      await txRepo.updateResource<Project>({
        ...project,
        setting: [...(project.setting ?? []), { name: PRIMARY_DOCTOR_SETTING, valueBoolean: true }],
      });
    },
    {
      resourceTypes: ['Project', 'AccessPolicy', 'Communication', 'Patient', 'Practitioner'],
      source: 'setupPrimaryDoctorRules',
    }
  );
}
