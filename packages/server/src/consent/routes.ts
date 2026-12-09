// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { forbidden, OperationOutcomeError } from '@medplum/core';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { getAuthenticatedContext } from '../context';
import type { SystemRepository } from '../fhir/repo';
import { authenticateRequest } from '../oauth/middleware';
import { ruleError } from '../primarydoctor/rules';
import type { ConsentPurpose } from './constants';
import { CONSENT_TERMS, CONSENT_VERSION, getConsentTerms, isConsentPurpose } from './constants';
import { getConsentDecisions, recordConsent } from './service';

export const consentRouter = Router();

// The wording a patient is asked to agree to. Public, since it is shown on the sign-up page.
consentRouter.get('/terms', (_req: Request, res: Response) => {
  res.json({ version: CONSENT_VERSION, terms: CONSENT_TERMS });
});

consentRouter.use(authenticateRequest);

// The signed-in patient's current choices.
consentRouter.get('/', async (_req: Request, res: Response) => {
  const { systemRepo, patientId } = requirePatient();
  res.json({ version: CONSENT_VERSION, decisions: await getConsentDecisions(systemRepo, patientId) });
});

// Records the signed-in patient's choices: { version, choices: { treatment: true, 'ai-assistant': false } }.
consentRouter.post('/', async (req: Request, res: Response) => {
  const { systemRepo, projectId, patientId } = requirePatient();
  if (req.body?.version !== CONSENT_VERSION) {
    // The patient saw older wording; they must read the current one before agreeing.
    throw ruleError('Nội dung điều khoản vừa được cập nhật, vui lòng đọc lại và xác nhận');
  }
  const raw = req.body.choices;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw ruleError('Vui lòng chọn đồng ý hoặc không đồng ý');
  }
  const choices: Partial<Record<ConsentPurpose, boolean>> = {};
  for (const [purpose, granted] of Object.entries(raw)) {
    if (!isConsentPurpose(purpose) || typeof granted !== 'boolean') {
      throw ruleError('Lựa chọn đồng ý không hợp lệ');
    }
    choices[purpose] = granted;
  }
  if (Object.keys(choices).length === 0) {
    throw ruleError('Vui lòng chọn đồng ý hoặc không đồng ý');
  }

  const current = await getConsentDecisions(systemRepo, patientId);
  const treatment = choices.treatment ?? current.find((d) => d.purpose === 'treatment')?.granted;
  if (choices.treatment === false && current.find((d) => d.purpose === 'treatment')?.granted) {
    throw ruleError(
      'Để rút lại đồng ý xử lý dữ liệu khám chữa bệnh, vui lòng liên hệ cơ sở y tế để được hướng dẫn về hồ sơ đang điều trị'
    );
  }
  if (!treatment) {
    throw ruleError(`Bạn cần chọn "${getConsentTerms('treatment').title}" để sử dụng dịch vụ`);
  }

  res.json({ version: CONSENT_VERSION, decisions: await recordConsent(systemRepo, projectId, patientId, choices) });
});

function requirePatient(): { systemRepo: SystemRepository; projectId: string; patientId: string } {
  const { repo, project } = getAuthenticatedContext();
  const [resourceType, patientId] = repo.getAuthor().reference?.split('/') ?? [];
  if (resourceType !== 'Patient') {
    throw new OperationOutcomeError(forbidden);
  }
  return { systemRepo: repo.getSystemRepo(), projectId: project.id, patientId };
}
