// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { badRequest, deepEquals, OperationOutcomeError } from '@medplum/core';
import type { Coding, Communication, Patient, Project, Resource, Task } from '@medplum/fhirtypes';
import type { Repository, SystemRepository } from '../fhir/repo';

/**
 * Each patient has one primary doctor (`Patient.generalPractitioner`) and only chats with that doctor.
 *
 * The server tags every patient chat `Communication`:
 *   - CHAT_TAG: on all patient chats, so access policies can tell them apart from faxes, notes, etc.
 *   - the primary doctor's id: only while that doctor is the primary doctor. Chats without it are archived.
 */
export const PRIMARY_DOCTOR_SYSTEM = 'https://foomedical.example.com/primary-doctor';
export const PRIMARY_DOCTOR_SETTING = 'primaryDoctorRules';
export const CHAT_TAG = 'chat';
export const CHANGE_REQUEST_CODE = 'change-request';

export function hasPrimaryDoctorRules(project: Project | undefined): boolean {
  return !!project?.setting?.some((s) => s.name === PRIMARY_DOCTOR_SETTING && s.valueBoolean);
}

export function isChangeRequest(resource: Resource | undefined): resource is Task {
  return (
    resource?.resourceType === 'Task' &&
    !!resource.code?.coding?.some((c) => c.system === PRIMARY_DOCTOR_SYSTEM && c.code === CHANGE_REQUEST_CODE)
  );
}

export function isChat(communication: Communication): boolean {
  return getChatTags(communication).some((t) => t.code === CHAT_TAG);
}

export function getChatDoctorId(communication: Communication): string | undefined {
  return getChatTags(communication).find((t) => t.code !== CHAT_TAG)?.code;
}

export function setChatTags(communication: Communication, codes: string[]): void {
  const tag = [
    ...(communication.meta?.tag?.filter((t) => t.system !== PRIMARY_DOCTOR_SYSTEM) ?? []),
    ...codes.map((code) => ({ system: PRIMARY_DOCTOR_SYSTEM, code })),
  ];
  communication.meta ??= {};
  communication.meta.tag = tag.length > 0 ? tag : undefined;
}

/**
 * Checks a write against the primary doctor rules, and sets the chat tags on `updated`.
 * @param repo - The repository of the user who is writing.
 * @param existing - The current version, if there is one.
 * @param updated - The version about to be stored, or undefined for a delete.
 */
export async function applyPrimaryDoctorRules(
  repo: Repository,
  existing: Resource | undefined,
  updated: Resource | undefined
): Promise<void> {
  if (repo.isSuperAdmin() || !hasPrimaryDoctorRules(repo.currentProject())) {
    return;
  }

  if (isChangeRequest(existing) || isChangeRequest(updated)) {
    throw ruleError('Không thể sửa trực tiếp yêu cầu đổi bác sĩ chính');
  }

  if (updated?.resourceType === 'Patient') {
    if (getDoctorReferences(existing as Patient | undefined) !== getDoctorReferences(updated)) {
      throw ruleError('Không thể sửa trực tiếp bác sĩ chính của bệnh nhân');
    }
  } else if (updated?.resourceType === 'Communication') {
    await applyChatRules(repo, existing as Communication | undefined, updated);
  } else if (existing?.resourceType === 'Communication' && isChat(existing)) {
    throw ruleError('Không thể xóa tin nhắn với bệnh nhân');
  }
}

async function applyChatRules(
  repo: Repository,
  existing: Communication | undefined,
  updated: Communication
): Promise<void> {
  if (existing && isChat(existing)) {
    checkChatUpdate(repo, existing, updated);
    setChatTags(
      updated,
      getChatTags(existing).map((t) => t.code as string)
    );
    return;
  }

  const systemRepo = repo.getSystemRepo();
  const author = repo.getAuthor().reference as string;
  const thread = await findChatThread(systemRepo, updated);
  if (!thread && !isPatientSide(author) && !getParticipants(updated).some(isPatientSide)) {
    setChatTags(updated, []);
    return;
  }

  if (existing) {
    throw ruleError('Không thể chuyển nội dung này thành tin nhắn với bệnh nhân');
  }

  const patientReference = author.startsWith('Patient/') ? author : updated.subject?.reference;
  if (!patientReference?.startsWith('Patient/')) {
    throw ruleError('Tin nhắn phải có bệnh nhân');
  }
  const patient = await systemRepo.readReference<Patient>({ reference: patientReference });
  const doctorReference = patient.generalPractitioner?.[0]?.reference;
  if (patient.meta?.project !== repo.currentProject()?.id || !doctorReference) {
    throw ruleError('Bệnh nhân chưa có bác sĩ chính');
  }

  const allowed = [patientReference, doctorReference];
  const recipients = updated.recipient?.map((r) => r.reference) ?? [];
  if (
    !allowed.includes(author) ||
    updated.sender?.reference !== author ||
    updated.subject?.reference !== patientReference ||
    !getParticipants(updated).every((p) => allowed.includes(p)) ||
    !allowed.every((p) => p === author || recipients.includes(p))
  ) {
    throw ruleError('Chỉ bệnh nhân và bác sĩ chính của họ mới nhắn tin được cho nhau');
  }

  const doctorId = doctorReference.split('/')[1];
  if (updated.partOf?.length) {
    if (updated.partOf.length > 1 || thread?.subject?.reference !== patientReference) {
      throw ruleError('Đoạn hội thoại không hợp lệ');
    }
    if (getChatDoctorId(thread) !== doctorId) {
      throw ruleError('Đoạn hội thoại này đã khóa');
    }
  }
  setChatTags(updated, [CHAT_TAG, doctorId]);
}

/**
 * Sent messages cannot be changed, except for their delivery state.
 * @param repo - The repository of the user who is writing.
 * @param existing - The current version.
 * @param updated - The new version.
 */
function checkChatUpdate(repo: Repository, existing: Communication, updated: Communication): void {
  if (!getParticipants(existing).includes(repo.getAuthor().reference as string)) {
    throw ruleError('Chỉ người trong đoạn hội thoại mới cập nhật được tin nhắn');
  }
  const archived = !getChatDoctorId(existing);
  if (archived && !existing.partOf) {
    throw ruleError('Đoạn hội thoại này đã khóa');
  }
  const withoutState = (c: Communication): Partial<Communication> => ({
    ...c,
    meta: undefined,
    status: undefined,
    received: undefined,
    // The chat updates `sent` on the thread each time a message is sent
    ...(!existing.partOf && { sent: undefined, topic: undefined }),
  });
  if (!deepEquals(withoutState(existing), withoutState(updated))) {
    throw ruleError('Không thể sửa tin nhắn đã gửi');
  }
}

async function findChatThread(
  systemRepo: SystemRepository,
  communication: Communication
): Promise<Communication | undefined> {
  for (const parent of communication.partOf ?? []) {
    if (parent.reference?.startsWith('Communication/')) {
      const thread = await systemRepo.readReference<Communication>({ reference: parent.reference });
      if (isChat(thread)) {
        return thread;
      }
    }
  }
  return undefined;
}

function getChatTags(communication: Communication): Coding[] {
  return communication.meta?.tag?.filter((t) => t.system === PRIMARY_DOCTOR_SYSTEM) ?? [];
}

function getParticipants(communication: Communication): string[] {
  return [communication.sender, ...(communication.recipient ?? [])].flatMap((r) => r?.reference ?? []);
}

function isPatientSide(reference: string): boolean {
  return reference.startsWith('Patient/') || reference.startsWith('RelatedPerson/');
}

function getDoctorReferences(patient: Patient | undefined): string {
  return JSON.stringify(patient?.generalPractitioner?.map((r) => r.reference ?? r) ?? []);
}

export function ruleError(message: string): OperationOutcomeError {
  return new OperationOutcomeError(badRequest(message));
}
