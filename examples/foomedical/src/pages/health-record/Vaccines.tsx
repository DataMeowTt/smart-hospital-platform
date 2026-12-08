// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Box, Button, Title } from '@mantine/core';
import { formatDate, getReferenceString } from '@medplum/core';
import type { Immunization, Patient } from '@medplum/fhirtypes';
import { StatusBadge, useMedplum } from '@medplum/react';
import { IconCalendar, IconVaccine } from '@tabler/icons-react';
import type { JSX } from 'react';
import { Link, useNavigate } from 'react-router';
import { InfoButton } from '../../components/InfoButton';
import { InfoList } from '../../components/InfoList';
import { PageBanner } from '../../components/PageBanner';

export function Vaccines(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const patient = medplum.getProfile() as Patient;
  const vaccines = medplum.searchResources('Immunization', 'patient=' + getReferenceString(patient)).read();
  const today = new Date().toISOString();
  const isUpcoming = (v: Immunization): boolean => !!v.occurrenceDateTime && v.occurrenceDateTime > today;

  const renderVaccine = (vaccine: Immunization): JSX.Element => (
    <InfoButton
      key={vaccine.id}
      icon={isUpcoming(vaccine) ? IconCalendar : IconVaccine}
      title={vaccine.vaccineCode?.text}
      description={[formatDate(vaccine.occurrenceDateTime), vaccine.location?.display].filter(Boolean).join(', ')}
      badge={
        isUpcoming(vaccine) && vaccine.status === 'not-done' ? (
          <Badge size="lg" color="yellow.4" c="var(--brand-deep)">
            sắp tiêm
          </Badge>
        ) : (
          <StatusBadge status={vaccine.status} size="lg" />
        )
      }
      onClick={() => navigate(`./${vaccine.id}`)?.catch(console.error)}
    />
  );

  return (
    <Box p="xl">
      <PageBanner icon={IconVaccine} title="Tiêm chủng" description="Bạn thấy thiếu mũi tiêm nào?">
        <Button component={Link} to="/Communication" variant="white" c="var(--brand-deep)">
          Nhắn đội ngũ y tế
        </Button>
      </PageBanner>
      <Title order={2} mb="md">
        Mũi tiêm sắp tới
      </Title>
      <InfoList empty="Chưa có mũi tiêm nào sắp tới">{vaccines.filter(isUpcoming).map(renderVaccine)}</InfoList>
      <Title order={2} mb="md">
        Mũi đã tiêm
      </Title>
      <InfoList empty="Chưa có mũi tiêm nào">{vaccines.filter((v) => !isUpcoming(v)).map(renderVaccine)}</InfoList>
    </Box>
  );
}
