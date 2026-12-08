// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Box, Button, Group, Modal, NumberInput, Stack, Table } from '@mantine/core';
import { createReference, formatDate, formatDateTime, formatObservationValue, getReferenceString } from '@medplum/core';
import type { Observation, ObservationComponent, Patient } from '@medplum/fhirtypes';
import { Form, useMedplum } from '@medplum/react';
import { IconAlertCircle, IconHeartbeat } from '@tabler/icons-react';
import type { ChartData, ChartDataset } from 'chart.js';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { useParams } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { LineChart } from '../../components/LineChart';
import { PageBanner } from '../../components/PageBanner';
import { measurementsMeta } from './Measurement.data';

export function Measurement(): JSX.Element | null {
  const { measurementId } = useParams();
  const { code, title, recordName, description, chartDatasets } = measurementsMeta[measurementId as string];
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  const [modalOpen, setModalOpen] = useState(false);
  const [chartData, setChartData] = useState<ChartData<'line', number[]>>();

  const observations = medplum
    .searchResources('Observation', `code=${code}&patient=${getReferenceString(patient)}&_sort=-date`)
    .read();

  useEffect(() => {
    if (observations) {
      const labels: string[] = [];
      const datasets: ChartDataset<'line', number[]>[] = chartDatasets.map((item) => ({ ...item, data: [] }));
      for (const obs of [...observations].reverse()) {
        labels.push(formatDate(obs.effectiveDateTime));
        if (chartDatasets.length === 1) {
          datasets[0].data.push(obs.valueQuantity?.value as number);
        } else {
          for (let i = 0; i < chartDatasets.length; i++) {
            datasets[i].data.push((obs.component as ObservationComponent[])[i].valueQuantity?.value as number);
          }
        }
      }
      setChartData({ labels, datasets });
    }
  }, [chartDatasets, observations]);

  function addObservation(formData: Record<string, string>): void {
    console.log(formData);

    const obs: Observation = {
      resourceType: 'Observation',
      status: 'preliminary',
      subject: createReference(patient),
      effectiveDateTime: new Date().toISOString(),
      code: {
        coding: [
          {
            code,
            display: recordName,
            system: 'http://loinc.org',
          },
        ],
        text: recordName,
      },
    };

    if (chartDatasets.length === 1) {
      obs.valueQuantity = {
        value: Number.parseFloat(formData[chartDatasets[0].label]),
        system: 'http://unitsofmeasure.org',
        unit: chartDatasets[0].unit,
        code: chartDatasets[0].unit,
      };
    } else {
      obs.component = chartDatasets.map((item) => ({
        code: {
          coding: [
            {
              code: item.code,
              display: `${item.recordName} Blood Pressure`,
              system: 'http://loinc.org',
            },
          ],
          text: item.recordName,
        },
        valueQuantity: {
          value: Number.parseFloat(formData[item.label]),
          system: 'http://unitsofmeasure.org',
          unit: item.unit,
          code: item.unit,
        },
      }));
    }

    medplum
      .createResource(obs)
      .then(() => setModalOpen(false))
      .catch(console.error);
  }

  return (
    <Box p="xl">
      <PageBanner icon={IconHeartbeat} title={title}>
        <Button variant="white" c="var(--brand-deep)" onClick={() => setModalOpen(true)}>
          Thêm lần đo
        </Button>
      </PageBanner>
      <InfoSection>{chartData && <LineChart chartData={chartData} />}</InfoSection>
      <Box my="xl">
        <Alert icon={<IconAlertCircle size={16} />} title="Chỉ số này là gì?" color="teal" radius={32} p="xl">
          {description}
        </Alert>
      </Box>
      {observations.length > 0 && (
        <Table verticalSpacing="md" fz="1rem">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Ngày</Table.Th>
              <Table.Th>Kết quả</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {observations.map((obs) => (
              <Table.Tr key={obs.id}>
                <Table.Td>{formatDateTime(obs.effectiveDateTime as string)}</Table.Td>
                <Table.Td>{formatObservationValue(obs)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <Modal size="lg" opened={modalOpen} onClose={() => setModalOpen(false)} title={title}>
        <Form onSubmit={addObservation}>
          <Stack gap="md">
            <Group grow wrap="nowrap">
              {chartDatasets.map((component) => (
                <NumberInput key={component.label} label={component.label} name={component.label} />
              ))}
            </Group>
            <Group justify="flex-end">
              <Button type="submit" radius="xl">
                Thêm
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Box>
  );
}
