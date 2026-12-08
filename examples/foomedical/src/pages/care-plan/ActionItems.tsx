// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import { formatDate, getReferenceString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { StatusBadge, useMedplum } from '@medplum/react';
import { IconChecklist } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useNavigate } from 'react-router';
import { InfoButton } from '../../components/InfoButton';
import { InfoList } from '../../components/InfoList';
import { PageBanner } from '../../components/PageBanner';

export function ActionItems(): JSX.Element {
  const navigate = useNavigate();
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  const carePlans = medplum.searchResources('CarePlan', 'subject=' + getReferenceString(patient)).read();

  return (
    <Box p="xl">
      <PageBanner
        icon={IconChecklist}
        title="Việc cần làm"
        description="Các bước bác sĩ đề ra để chăm sóc sức khỏe của bạn."
      />
      <InfoList empty="Chưa có việc nào cần làm">
        {carePlans.map((resource) => (
          <InfoButton
            key={resource.id}
            icon={IconChecklist}
            title={resource.title}
            description={[resource.period?.start, resource.period?.end]
              .filter(Boolean)
              .map((d) => formatDate(d))
              .join(' - ')}
            badge={<StatusBadge status={resource.status} size="lg" />}
            onClick={() => navigate(`./${resource.id}`)?.catch(console.error)}
          />
        ))}
      </InfoList>
    </Box>
  );
}
