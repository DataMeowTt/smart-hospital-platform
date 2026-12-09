// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Button, Group, SimpleGrid, Stack, Table, Tabs, Text, TextInput, Title } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { Document, Loading, useMedplum } from '@medplum/react';
import { IconFileSpreadsheet } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';

export const VISIT_REPORT_PATH = '/admin/visit-report';

interface Counts {
  fulfilled: number;
  noshow: number;
  cancelled: number;
  unmarked: number;
  noshowRate: number;
}

interface Report {
  total: Counts;
  byDoctor: ({ doctor: string } & Counts)[];
  byService: ({ service: string } & Counts)[];
  byMonth: ({ month: string } & Counts)[];
}

const percent = (rate: number): string => `${(rate * 100).toFixed(1)}%`;

function CountsTable({ label, rows }: { label: string; rows: ({ name: string } & Counts)[] }): JSX.Element {
  return (
    <Table striped highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{label}</Table.Th>
          <Table.Th ta="right">Đã khám</Table.Th>
          <Table.Th ta="right">Không đến</Table.Th>
          <Table.Th ta="right">Đã hủy</Table.Th>
          <Table.Th ta="right">Chưa ghi nhận</Table.Th>
          <Table.Th ta="right">Tỉ lệ không đến</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={r.name}>
            <Table.Td>{r.name}</Table.Td>
            <Table.Td ta="right">{r.fulfilled}</Table.Td>
            <Table.Td ta="right">{r.noshow}</Table.Td>
            <Table.Td ta="right">{r.cancelled}</Table.Td>
            <Table.Td ta="right">{r.unmarked}</Table.Td>
            <Table.Td ta="right" fw={600} c={r.noshowRate >= 0.2 ? 'red' : undefined}>
              {percent(r.noshowRate)}
            </Table.Td>
          </Table.Tr>
        ))}
        {rows.length === 0 && (
          <Table.Tr>
            <Table.Td colSpan={6}>
              <Text c="dimmed">Không có lượt hẹn nào trong khoảng này.</Text>
            </Table.Td>
          </Table.Tr>
        )}
      </Table.Tbody>
    </Table>
  );
}

function Stat({ label, value, color }: { label: string; value: string | number; color?: string }): JSX.Element {
  return (
    <Stack gap={0}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="xl" fw={700} c={color}>
        {value}
      </Text>
    </Stack>
  );
}

/**
 * Visits by doctor, by service and by month, with the no-show rate, and an Excel export.
 * @returns The page.
 */
export function VisitReportPage(): JSX.Element {
  const medplum = useMedplum();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState<unknown>();
  const [downloading, setDownloading] = useState(false);

  const query = new URLSearchParams({ ...(from && { from }), ...(to && { to }) }).toString();

  useEffect(() => {
    let active = true;
    setError(undefined);
    medplum
      .get<Report>(`reports/visits?${query}`, {
        cache: 'reload',
      })
      .then((r) => active && setReport(r))
      .catch((err) => active && setError(err));
    return () => {
      active = false;
    };
  }, [medplum, query]);

  async function download(): Promise<void> {
    setDownloading(true);
    try {
      const blob = await medplum.download(`reports/visits.xlsx?${query}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-luot-kham${from ? '-tu-' + from : ''}${to ? '-den-' + to : ''}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err);
    } finally {
      setDownloading(false);
    }
  }

  const t = report?.total;
  return (
    <Document>
      <Stack gap="lg">
        <Group justify="space-between" align="end">
          <div>
            <Title order={2}>Báo cáo lượt khám</Title>
            <Text c="dimmed" size="sm">
              Các lịch hẹn đã qua, theo bác sĩ, dịch vụ và tháng. Tỉ lệ không đến = Không đến / (Đã khám + Không
              đến).
            </Text>
          </div>
          <Group align="end">
            <TextInput type="date" label="Từ ngày" value={from} onChange={(e) => setFrom(e.currentTarget.value)} />
            <TextInput type="date" label="Đến ngày" value={to} onChange={(e) => setTo(e.currentTarget.value)} />
            <Button leftSection={<IconFileSpreadsheet size={16} />} color="green" loading={downloading} onClick={download}>
              Xuất Excel
            </Button>
          </Group>
        </Group>

        {!!error && <Text c="red">{normalizeErrorString(error)}</Text>}
        {!report && !error && <Loading />}
        {report && t && (
          <>
            <SimpleGrid cols={{ base: 2, md: 5 }}>
              <Stat label="Đã khám" value={t.fulfilled} />
              <Stat label="Không đến" value={t.noshow} color="red" />
              <Stat label="Đã hủy" value={t.cancelled} />
              <Stat label="Chưa ghi nhận" value={t.unmarked} />
              <Stat label="Tỉ lệ không đến" value={percent(t.noshowRate)} color="red" />
            </SimpleGrid>
            <Tabs defaultValue="doctor">
              <Tabs.List>
                <Tabs.Tab value="doctor">Theo bác sĩ</Tabs.Tab>
                <Tabs.Tab value="service">Theo dịch vụ</Tabs.Tab>
                <Tabs.Tab value="month">Theo tháng</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="doctor" pt="md">
                <CountsTable label="Bác sĩ" rows={report.byDoctor.map((r) => ({ ...r, name: r.doctor }))} />
              </Tabs.Panel>
              <Tabs.Panel value="service" pt="md">
                <CountsTable label="Dịch vụ" rows={report.byService.map((r) => ({ ...r, name: r.service }))} />
              </Tabs.Panel>
              <Tabs.Panel value="month" pt="md">
                <CountsTable
                  label="Tháng"
                  rows={report.byMonth.map((r) => ({ ...r, name: `${r.month.slice(5)}/${r.month.slice(0, 4)}` }))}
                />
              </Tabs.Panel>
            </Tabs>
          </>
        )}
      </Stack>
    </Document>
  );
}
