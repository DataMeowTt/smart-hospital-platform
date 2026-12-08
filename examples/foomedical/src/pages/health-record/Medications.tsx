// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import { getReferenceString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { StatusBadge, useMedplum } from '@medplum/react';
import { IconPill } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useNavigate } from 'react-router';
import { InfoButton } from '../../components/InfoButton';
import { InfoList } from '../../components/InfoList';
import { PageBanner } from '../../components/PageBanner';

export function Medications(): JSX.Element {
  const navigate = useNavigate();
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  const medications = medplum.searchResources('MedicationRequest', 'patient=' + getReferenceString(patient)).read();

  return (
    <Box p="xl">
      <PageBanner icon={IconPill} title="Đơn thuốc" description="Chọn một thuốc để xem cách dùng hoặc xin gia hạn." />
      <InfoList empty="Chưa có đơn thuốc nào">
        {medications.map((med) => (
          <InfoButton
            key={med.id}
            icon={IconPill}
            title={med.medicationCodeableConcept?.text}
            description={med.requester?.display}
            badge={med.status && <StatusBadge status={med.status} size="lg" />}
            onClick={() => navigate(`./${med.id}`)?.catch(console.error)}
          />
        ))}
      </InfoList>
    </Box>
  );
}
