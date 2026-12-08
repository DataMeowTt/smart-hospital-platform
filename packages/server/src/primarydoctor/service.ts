// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import { createReference, Operator } from '@medplum/core';
import type { Communication, Patient, Practitioner, Reference, Task } from '@medplum/fhirtypes';
import type { SystemRepository } from '../fhir/repo';
import { CHANGE_REQUEST_CODE, CHAT_TAG, isChangeRequest, PRIMARY_DOCTOR_SYSTEM, ruleError, setChatTags } from './rules';

const PAGE_SIZE = 1000;

const transactionOptions = {
  serializable: true,
  resourceTypes: ['Patient', 'Practitioner', 'Task', 'Communication'],
  source: 'primaryDoctor',
} as const;

export interface PrimaryDoctorStatus {
  readonly doctor?: Reference;
  /** The most recent change request, whatever its status. */
  readonly request?: WithId<Task>;
}

export async function getPrimaryDoctorStatus(
  systemRepo: SystemRepository,
  patientId: string
): Promise<PrimaryDoctorStatus> {
  const patient = await systemRepo.readResource<Patient>('Patient', patientId);
  return { doctor: patient.generalPractitioner?.[0], request: await findLatestRequest(systemRepo, patient) };
}

export async function choosePrimaryDoctor(
  systemRepo: SystemRepository,
  patientId: string,
  doctorId: string
): Promise<void> {
  await systemRepo.withTransaction(async (txRepo) => {
    const patient = await txRepo.readResource<Patient>('Patient', patientId);
    if (patient.generalPractitioner?.length) {
      throw ruleError('Bạn đã có bác sĩ chính. Hãy gửi yêu cầu nếu muốn đổi.');
    }
    await setPrimaryDoctor(txRepo, patient, await readDoctor(txRepo, patient, doctorId));
  }, transactionOptions);
}

export async function requestPrimaryDoctorChange(
  systemRepo: SystemRepository,
  patientId: string,
  doctorId: string,
  reason: string
): Promise<WithId<Task>> {
  return systemRepo.withTransaction(async (txRepo) => {
    const patient = await txRepo.readResource<Patient>('Patient', patientId);
    const currentDoctor = patient.generalPractitioner?.[0];
    if (!currentDoctor) {
      throw ruleError('Bạn chưa có bác sĩ chính');
    }
    const doctor = await readDoctor(txRepo, patient, doctorId);
    if (currentDoctor.reference === `Practitioner/${doctor.id}`) {
      throw ruleError('Đây đang là bác sĩ chính của bạn');
    }
    if ((await findLatestRequest(txRepo, patient))?.status === 'requested') {
      throw ruleError('Bạn đang có một yêu cầu chờ duyệt');
    }
    return txRepo.createResource<Task>({
      resourceType: 'Task',
      meta: { project: patient.meta?.project },
      status: 'requested',
      intent: 'order',
      code: {
        coding: [{ system: PRIMARY_DOCTOR_SYSTEM, code: CHANGE_REQUEST_CODE }],
        text: 'Yêu cầu đổi bác sĩ chính',
      },
      for: createReference(patient),
      requester: createReference(patient),
      focus: createReference(doctor),
      input: [{ type: { text: 'Bác sĩ hiện tại' }, valueReference: currentDoctor }],
      reasonCode: { text: reason },
      authoredOn: new Date().toISOString(),
    });
  }, transactionOptions);
}

/**
 * Accepts or denies a change request.
 * @param systemRepo - The system repository.
 * @param requestId - The change request Task id.
 * @param accept - True to accept, false to deny.
 * @param admin - The admin who decided.
 * @param projectId - If set, the request must belong to this project.
 * @returns The updated change request.
 */
export async function decidePrimaryDoctorChange(
  systemRepo: SystemRepository,
  requestId: string,
  accept: boolean,
  admin: Reference,
  projectId: string | undefined
): Promise<WithId<Task>> {
  return systemRepo.withTransaction(async (txRepo) => {
    const request = await txRepo.readResource<Task>('Task', requestId);
    if (!isChangeRequest(request) || (projectId && request.meta?.project !== projectId)) {
      throw ruleError('Không tìm thấy yêu cầu đổi bác sĩ chính');
    }
    if (request.status !== 'requested') {
      throw ruleError('Yêu cầu này đã được xử lý');
    }
    if (accept) {
      const patient = await txRepo.readReference<Patient>(request.for as Reference<Patient>);
      const doctorId = request.focus?.reference?.split('/')[1] as string;
      await setPrimaryDoctor(txRepo, patient, await readDoctor(txRepo, patient, doctorId));
    }
    return txRepo.updateResource<Task>({
      ...request,
      status: accept ? 'completed' : 'rejected',
      owner: admin as Task['owner'],
      lastModified: new Date().toISOString(),
    });
  }, transactionOptions);
}

/**
 * Sets the primary doctor, archives the chats with the previous one and starts a chat with the new one.
 * @param txRepo - The system repository, in a transaction.
 * @param patient - The patient.
 * @param doctor - The new primary doctor.
 */
async function setPrimaryDoctor(
  txRepo: SystemRepository,
  patient: WithId<Patient>,
  doctor: WithId<Practitioner>
): Promise<void> {
  await archiveChats(txRepo, patient);
  await txRepo.updateResource<Patient>({ ...patient, generalPractitioner: [createReference(doctor)] });
  await startChat(txRepo, patient, doctor);
}

async function archiveChats(txRepo: SystemRepository, patient: WithId<Patient>): Promise<void> {
  const doctorId = patient.generalPractitioner?.[0]?.reference?.split('/')[1];
  if (!doctorId) {
    return;
  }
  let chats: WithId<Communication>[];
  do {
    // Archiving removes the tag, so each search returns the next page
    chats = await txRepo.searchResources<Communication>({
      resourceType: 'Communication',
      filters: [
        { code: '_tag', operator: Operator.EQUALS, value: `${PRIMARY_DOCTOR_SYSTEM}|${doctorId}` },
        { code: 'subject', operator: Operator.EQUALS, value: `Patient/${patient.id}` },
      ],
      count: PAGE_SIZE,
    });
    for (const chat of chats) {
      await archiveChat(txRepo, chat);
    }
  } while (chats.length === PAGE_SIZE);
}

export async function archiveChat(repo: SystemRepository, chat: WithId<Communication>): Promise<void> {
  const archived = { ...chat, meta: { ...chat.meta } };
  setChatTags(archived, [CHAT_TAG]);
  if (!archived.partOf) {
    archived.status = 'completed';
  }
  await repo.updateResource<Communication>(archived);
}

export async function startChat(
  repo: SystemRepository,
  patient: WithId<Patient>,
  doctor: WithId<Practitioner>
): Promise<WithId<Communication>> {
  const chat: Communication = {
    resourceType: 'Communication',
    meta: { project: patient.meta?.project },
    status: 'in-progress',
    subject: createReference(patient),
    sender: createReference(patient),
    recipient: [createReference(patient), createReference(doctor)],
    topic: { text: 'Trao đổi với bác sĩ chính' },
    sent: new Date().toISOString(),
  };
  setChatTags(chat, [CHAT_TAG, doctor.id]);
  return repo.createResource<Communication>(chat);
}

async function readDoctor(repo: SystemRepository, patient: Patient, doctorId: string): Promise<WithId<Practitioner>> {
  const doctor = await repo.readResource<Practitioner>('Practitioner', doctorId);
  if (doctor.meta?.project !== patient.meta?.project || doctor.active === false) {
    throw ruleError('Không thể chọn bác sĩ này');
  }
  return doctor;
}

async function findLatestRequest(repo: SystemRepository, patient: WithId<Patient>): Promise<WithId<Task> | undefined> {
  return repo.searchOne<Task>({
    resourceType: 'Task',
    filters: [
      { code: 'code', operator: Operator.EQUALS, value: `${PRIMARY_DOCTOR_SYSTEM}|${CHANGE_REQUEST_CODE}` },
      { code: 'patient', operator: Operator.EQUALS, value: `Patient/${patient.id}` },
    ],
    sortRules: [{ code: 'authored-on', descending: true }],
  });
}
