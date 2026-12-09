// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { badRequest, forbidden, isString, OperationOutcomeError } from '@medplum/core';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { getAuthenticatedContext } from '../context';
import { authenticateRequest } from '../oauth/middleware';
import type { ActivityKind } from './activity';
import { readActivityLog } from './activity';
import { buildReferralReport } from './referrals';
import { buildVisitReport, visitReportSheets } from './visits';
import { writeXlsx } from './xlsx';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS: ActivityKind[] = ['approve', 'cancel', 'edit', 'create', 'other'];
const MAX_LIMIT = 200;

export const reportsRouter = Router();
reportsRouter.use(authenticateRequest);

// Reports are for the admins of the project
reportsRouter.use((_req, _res, next) => {
  const { repo } = getAuthenticatedContext();
  if (!repo.isSuperAdmin() && !repo.isProjectAdmin()) {
    throw new OperationOutcomeError(forbidden);
  }
  next();
});

function dateParam(value: unknown): string | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (!isString(value) || !DATE.test(value)) {
    throw new OperationOutcomeError(badRequest('Ngày phải có dạng YYYY-MM-DD'));
  }
  return value;
}

// Visits by doctor, by service and by month, with the no-show rate
reportsRouter.get('/visits', async (req: Request, res: Response) => {
  const { repo } = getAuthenticatedContext();
  const report = await buildVisitReport(repo, dateParam(req.query.from), dateParam(req.query.to));
  res.json({ ...report, rows: undefined });
});

// The same report as an Excel workbook
reportsRouter.get('/visits.xlsx', async (req: Request, res: Response) => {
  const { repo } = getAuthenticatedContext();
  const from = dateParam(req.query.from);
  const to = dateParam(req.query.to);
  const file = await writeXlsx(visitReportSheets(await buildVisitReport(repo, from, to)));
  const name = `bao-cao-luot-kham${from ? '-tu-' + from : ''}${to ? '-den-' + to : ''}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(file);
});

// Who referred patients to whom, how patients answered, and which doctors patients chose most
reportsRouter.get('/referrals', async (_req: Request, res: Response) => {
  const { repo } = getAuthenticatedContext();
  res.json(await buildReferralReport(repo));
});

// Who approved, cancelled or edited what, and when, told in Vietnamese
reportsRouter.get('/activity', async (req: Request, res: Response) => {
  const { repo, project } = getAuthenticatedContext();
  const { before, kind } = req.query;
  const limit = Math.min(Number(req.query.limit) || 50, MAX_LIMIT);
  if (before !== undefined && (!isString(before) || Number.isNaN(Date.parse(before)))) {
    throw new OperationOutcomeError(badRequest('before phải là thời điểm ISO'));
  }
  if (kind !== undefined && !KINDS.includes(kind as ActivityKind)) {
    throw new OperationOutcomeError(badRequest('kind không hợp lệ'));
  }
  const projectId = repo.isSuperAdmin() ? undefined : project.id;
  res.json(
    await readActivityLog(repo, projectId, {
      before: before,
      limit,
      kind: kind as ActivityKind | undefined,
    })
  );
});
