// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import type { Immunization } from '@medplum/fhirtypes';
import { ResourceTable, useMedplum } from '@medplum/react';
import { IconVaccine } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useParams } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { PageBanner } from '../../components/PageBanner';

export function Vaccine(): JSX.Element {
  const medplum = useMedplum();
  const { vaccineId = '' } = useParams();
  const vaccine: Immunization = medplum.readResource('Immunization', vaccineId).read();

  return (
    <Box p="xl">
      <PageBanner icon={IconVaccine} title={vaccine.vaccineCode?.text} />
      <InfoSection title="Thông tin vắc xin">
        <ResourceTable value={vaccine} ignoreMissingValues />
      </InfoSection>
    </Box>
  );
}
