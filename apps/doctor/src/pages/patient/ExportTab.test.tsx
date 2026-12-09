// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { HomerSimpson, MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as pdf from '../../utils/patient-summary-pdf';
import { buildPatientSummaryPdf, loadPatientSummary } from '../../utils/patient-summary-pdf';
import { ExportTab } from './ExportTab';

describe('ExportTab', () => {
  let medplum: MockClient;

  beforeEach(() => {
    medplum = new MockClient();
    vi.restoreAllMocks();
  });

  function setup(): void {
    render(
      <MemoryRouter initialEntries={[`/Patient/${HomerSimpson.id}/export`]}>
        <MedplumProvider medplum={medplum}>
          <MantineProvider>
            <Notifications />
            <Routes>
              <Route path="/Patient/:patientId/export" element={<ExportTab />} />
            </Routes>
          </MantineProvider>
        </MedplumProvider>
      </MemoryRouter>
    );
  }

  test('Downloads the summary of the open patient', async () => {
    const download = vi.spyOn(pdf, 'downloadPatientSummary').mockResolvedValue();
    setup();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Tải phiếu PDF/ })));
    await waitFor(() => expect(download).toHaveBeenCalled());
    expect(download.mock.calls[0][0].patient.id).toBe(HomerSimpson.id);
  });

  test('Prints the summary', async () => {
    const print = vi.spyOn(pdf, 'printPatientSummary').mockResolvedValue();
    setup();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /In phiếu/ })));
    await waitFor(() => expect(print).toHaveBeenCalled());
  });

  test('Builds a document with the patient name and every section', async () => {
    const summary = await loadPatientSummary(medplum, HomerSimpson.id as string);
    const text = JSON.stringify(buildPatientSummaryPdf(summary).content);
    expect(text).toContain('PHIẾU TÓM TẮT BỆNH NHÂN');
    expect(text).toContain('Homer');
    for (const title of ['Dị ứng', 'Thuốc đang dùng', 'Chỉ số sức khỏe gần nhất', 'Lịch hẹn sắp tới']) {
      expect(text).toContain(title);
    }
  });
});
