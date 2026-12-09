// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { createReference } from '@medplum/core';
import type { Patient, Practitioner, Questionnaire, QuestionnaireItem, Task } from '@medplum/fhirtypes';

// Must match apps/patient/src/utils/questionnaireRequest.ts
export const QUESTIONNAIRE_REQUEST_SYSTEM = 'https://foomedical.example.com/questionnaire';
export const QUESTIONNAIRE_REQUEST_CODE = 'request';

export type QuestionType = 'string' | 'text' | 'boolean' | 'choice' | 'integer' | 'date';

export interface DraftQuestion {
  text: string;
  type: QuestionType;
  required: boolean;
  options: string[];
}

export const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: 'string', label: 'Trả lời ngắn' },
  { value: 'text', label: 'Đoạn văn' },
  { value: 'boolean', label: 'Có / Không' },
  { value: 'choice', label: 'Chọn một đáp án' },
  { value: 'integer', label: 'Số' },
  { value: 'date', label: 'Ngày' },
];

/**
 * Builds the Task that sends a questionnaire to a patient.
 * The questionnaire travels inside the Task, so the patient needs no access to Questionnaire resources.
 * @param title - The questionnaire title.
 * @param questions - The questions written by the doctor.
 * @param patient - The patient who answers.
 * @param doctor - The doctor who sends it.
 * @returns The Task to create.
 */
export function buildQuestionnaireRequest(
  title: string,
  questions: DraftQuestion[],
  patient: Patient,
  doctor: Practitioner
): Task {
  const questionnaire: Questionnaire = {
    resourceType: 'Questionnaire',
    id: 'questionnaire',
    status: 'active',
    title,
    item: questions.map((q, index): QuestionnaireItem => ({
      linkId: `q${index + 1}`,
      text: q.text.trim(),
      type: q.type,
      required: q.required || undefined,
      answerOption: q.type === 'choice' ? q.options.map((valueString) => ({ valueString })) : undefined,
    })),
  };
  return {
    resourceType: 'Task',
    status: 'requested',
    intent: 'order',
    code: { coding: [{ system: QUESTIONNAIRE_REQUEST_SYSTEM, code: QUESTIONNAIRE_REQUEST_CODE }], text: 'Phiếu hỏi' },
    description: title,
    for: createReference(patient),
    owner: createReference(patient),
    requester: createReference(doctor),
    authoredOn: new Date().toISOString(),
    contained: [questionnaire],
    input: [{ type: { text: 'Phiếu hỏi' }, valueReference: { reference: '#questionnaire', display: title } }],
  };
}

export function getQuestionError(question: DraftQuestion): string | undefined {
  if (!question.text.trim()) {
    return 'Nhập nội dung câu hỏi';
  }
  if (question.type === 'choice' && question.options.length < 2) {
    return 'Cần ít nhất 2 đáp án';
  }
  return undefined;
}
