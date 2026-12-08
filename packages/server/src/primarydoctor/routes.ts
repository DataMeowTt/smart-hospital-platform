// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { allOk, badRequest, forbidden, isString, OperationOutcomeError } from '@medplum/core';
import type { Request, Response } from 'express';
import { Router } from 'express';
import type { AuthenticatedRequestContext } from '../context';
import { getAuthenticatedContext } from '../context';
import { sendOutcome } from '../fhir/outcomes';
import { authenticateRequest } from '../oauth/middleware';
import { hasPrimaryDoctorRules, ruleError } from './rules';
import {
  choosePrimaryDoctor,
  decidePrimaryDoctorChange,
  getPrimaryDoctorStatus,
  requestPrimaryDoctorChange,
} from './service';

const MAX_REASON_LENGTH = 1000;

export const primaryDoctorRouter = Router();
primaryDoctorRouter.use(authenticateRequest);

primaryDoctorRouter.get('/', async (_req: Request, res: Response) => {
  const { ctx, patientId } = requirePatient();
  res.json(await getPrimaryDoctorStatus(ctx.repo.getSystemRepo(), patientId));
});

primaryDoctorRouter.post('/choose', async (req: Request, res: Response) => {
  const { ctx, patientId } = requirePatient();
  await choosePrimaryDoctor(ctx.repo.getSystemRepo(), patientId, getDoctorId(req));
  sendOutcome(res, allOk);
});

primaryDoctorRouter.post('/requests', async (req: Request, res: Response) => {
  const { ctx, patientId } = requirePatient();
  const reason = isString(req.body.reason) ? req.body.reason.trim() : '';
  if (!reason || reason.length > MAX_REASON_LENGTH) {
    throw ruleError(`Vui lòng nhập lý do, tối đa ${MAX_REASON_LENGTH} ký tự`);
  }
  res.json(await requestPrimaryDoctorChange(ctx.repo.getSystemRepo(), patientId, getDoctorId(req), reason));
});

primaryDoctorRouter.post('/requests/:id/decide', async (req: Request, res: Response) => {
  const { repo, project } = getAuthenticatedContext();
  if (!repo.isSuperAdmin() && !repo.isProjectAdmin()) {
    throw new OperationOutcomeError(forbidden);
  }
  if (typeof req.body.accept !== 'boolean') {
    throw new OperationOutcomeError(badRequest('Missing accept'));
  }
  const projectId = repo.isSuperAdmin() ? undefined : project.id;
  res.json(
    await decidePrimaryDoctorChange(
      repo.getSystemRepo(),
      req.params.id as string,
      req.body.accept,
      repo.getAuthor(),
      projectId
    )
  );
});

function requirePatient(): { ctx: AuthenticatedRequestContext; patientId: string } {
  const ctx = getAuthenticatedContext();
  const [resourceType, patientId] = ctx.repo.getAuthor().reference?.split('/') ?? [];
  if (resourceType !== 'Patient' || !hasPrimaryDoctorRules(ctx.project)) {
    throw new OperationOutcomeError(forbidden);
  }
  return { ctx, patientId };
}

function getDoctorId(req: Request): string {
  if (!isString(req.body.doctorId)) {
    throw ruleError('Vui lòng chọn bác sĩ');
  }
  return req.body.doctorId;
}
