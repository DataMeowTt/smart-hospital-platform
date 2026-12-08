// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import type { DiagnosticReport } from '@medplum/fhirtypes';
import { DiagnosticReportDisplay, useMedplum } from '@medplum/react';
import { IconTestPipe } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useParams } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { PageBanner } from '../../components/PageBanner';

export function LabResult(): JSX.Element {
  const medplum = useMedplum();
  const { resultId = '' } = useParams();
  const resource: DiagnosticReport = medplum.readResource('DiagnosticReport', resultId).read();

  return (
    <Box p="xl">
      <PageBanner icon={IconTestPipe} title={resource.code?.text} />
      <InfoSection>
        <Box style={{ overflowX: 'auto' }}>
          <DiagnosticReportDisplay value={resource} />
        </Box>
      </InfoSection>
    </Box>
  );
}
