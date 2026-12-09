// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Questionnaire, Task } from '@medplum/fhirtypes';

// Must match apps/doctor/src/utils/questionnaire-request.ts
export const QUESTIONNAIRE_REQUEST = 'https://foomedical.example.com/questionnaire|request';

export function getRequestQuestionnaire(task: Task): Questionnaire | undefined {
  const questionnaire = task.contained?.find((r) => r.resourceType === 'Questionnaire');
  return questionnaire;
}
