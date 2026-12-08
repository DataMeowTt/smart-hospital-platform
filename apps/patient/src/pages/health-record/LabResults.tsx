// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import { formatDate, getReferenceString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconTestPipe } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useNavigate } from 'react-router';
import { InfoButton } from '../../components/InfoButton';
import { InfoList } from '../../components/InfoList';
import { PageBanner } from '../../components/PageBanner';

export function LabResults(): JSX.Element {
  const navigate = useNavigate();
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  const reports = medplum
    .searchResources('DiagnosticReport', `subject=${getReferenceString(patient)}&_sort=-date`)
    .read();

  return (
    <Box p="xl">
      <PageBanner
        icon={IconTestPipe}
        title="Kết quả xét nghiệm"
        description="Chọn một kết quả để xem từng chỉ số và khoảng tham chiếu."
      />
      <InfoList empty="Chưa có kết quả xét nghiệm nào">
        {reports.map((report) => (
          <InfoButton
            key={report.id}
            icon={IconTestPipe}
            title={report.code?.text}
            description={formatDate(report.effectiveDateTime ?? report.issued ?? report.meta?.lastUpdated)}
            onClick={() => navigate(`./${report.id}`)?.catch(console.error)}
          />
        ))}
      </InfoList>
    </Box>
  );
}
