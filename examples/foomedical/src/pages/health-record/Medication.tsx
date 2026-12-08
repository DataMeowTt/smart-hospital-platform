// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box, Button, Modal, Stack, Text, Title } from '@mantine/core';
import { formatDateTime, formatHumanName, formatTiming } from '@medplum/core';
import type { MedicationRequest } from '@medplum/fhirtypes';
import { ResourceTable, useMedplum } from '@medplum/react';
import { IconPill } from '@tabler/icons-react';
import { useState } from 'react';
import type { JSX } from 'react';
import { useParams } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { PageBanner } from '../../components/PageBanner';

export function Medication(): JSX.Element {
  const medplum = useMedplum();
  const [modalOpen, setModalOpen] = useState(false);
  const { medicationId = '' } = useParams();
  const med: MedicationRequest = medplum.readResource('MedicationRequest', medicationId).read();

  return (
    <Box p="xl">
      <PageBanner
        icon={IconPill}
        title={med.medicationCodeableConcept?.text}
        description="Để mua thêm, hãy liên hệ nhà thuốc của bạn. Nếu nhà thuốc không thể cấp thêm, bạn có thể xin gia hạn đơn."
      >
        <Button variant="white" c="var(--brand-deep)" onClick={() => setModalOpen(true)}>
          Xin gia hạn đơn thuốc
        </Button>
      </PageBanner>
      <InfoSection title="Thông tin thuốc">
        <ResourceTable value={med} ignoreMissingValues />
      </InfoSection>
      <RenewalModal prev={med} opened={modalOpen} setOpened={setModalOpen} />
    </Box>
  );
}

function RenewalModal({
  prev,
  opened,
  setOpened,
}: {
  readonly prev: MedicationRequest;
  readonly opened: boolean;
  readonly setOpened: (o: boolean) => void;
}): JSX.Element {
  const medplum = useMedplum();
  const patient = medplum.getProfile();
  return (
    <Modal
      size="lg"
      opened={opened}
      onClose={() => setOpened(false)}
      title={<Title order={3}>Yêu cầu gia hạn đơn thuốc</Title>}
    >
      <Stack gap="md">
        <KeyValue name="Bệnh nhân" value={formatHumanName(patient?.name?.[0])} />
        <KeyValue name="Kê đơn lần cuối" value={formatDateTime(prev.authoredOn)} />
        <KeyValue name="Trạng thái" value={prev.status} />
        <KeyValue name="Thuốc" value={prev.medicationCodeableConcept?.text} />
        <KeyValue
          name="Cách dùng"
          value={prev.dosageInstruction?.[0]?.timing && formatTiming(prev.dosageInstruction[0].timing)}
        />
        <Button radius="xl" onClick={() => setOpened(false)}>
          Gửi yêu cầu gia hạn
        </Button>
      </Stack>
    </Modal>
  );
}

function KeyValue({ name, value }: { name: string; value: string | undefined }): JSX.Element {
  return (
    <div>
      <Text size="xs" color="gray" tt="uppercase">
        {name}
      </Text>
      <Text size="lg" fw={500}>
        {value}
      </Text>
    </div>
  );
}
