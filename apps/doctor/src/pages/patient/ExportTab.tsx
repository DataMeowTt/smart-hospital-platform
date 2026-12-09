// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Button, Group, List, Text, Title } from '@mantine/core';
import { Document, useMedplum } from '@medplum/react';
import { IconDownload, IconPrinter } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { showErrorNotification } from '../../utils/notifications';
import type { PatientSummary } from '../../utils/patient-summary-pdf';
import { downloadPatientSummary, loadPatientSummary, printPatientSummary } from '../../utils/patient-summary-pdf';

export function ExportTab(): JSX.Element {
  const medplum = useMedplum();
  const { patientId } = useParams() as { patientId: string };
  const [busy, setBusy] = useState<'download' | 'print'>();

  function run(kind: 'download' | 'print', action: (summary: PatientSummary) => Promise<void>): void {
    setBusy(kind);
    loadPatientSummary(medplum, patientId)
      .then(action)
      .catch(showErrorNotification)
      .finally(() => setBusy(undefined));
  }

  return (
    <Document maw={600}>
      <Title order={3}>Phiếu tóm tắt bệnh nhân</Title>
      <Text c="dimmed" mt="xs">
        Tạo một phiếu PDF khổ A4 từ dữ liệu mới nhất của bệnh nhân, gồm:
      </Text>
      <List mt="sm" spacing={4}>
        <List.Item>Thông tin cá nhân và bác sĩ chính</List.Item>
        <List.Item>Dị ứng, bệnh và vấn đề sức khỏe</List.Item>
        <List.Item>Thuốc đang dùng</List.Item>
        <List.Item>Chỉ số sức khỏe gần nhất và kết quả xét nghiệm gần đây</List.Item>
        <List.Item>Lịch hẹn sắp tới và chỗ ký của bác sĩ lập phiếu</List.Item>
      </List>
      <Group mt="xl">
        <Button
          leftSection={<IconDownload size={16} />}
          loading={busy === 'download'}
          disabled={!!busy}
          onClick={() => run('download', downloadPatientSummary)}
        >
          Tải phiếu PDF
        </Button>
        <Button
          variant="default"
          leftSection={<IconPrinter size={16} />}
          loading={busy === 'print'}
          disabled={!!busy}
          onClick={() => run('print', printPatientSummary)}
        >
          In phiếu
        </Button>
      </Group>
    </Document>
  );
}
