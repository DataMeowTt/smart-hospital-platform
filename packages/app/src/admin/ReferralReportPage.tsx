// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Group, Paper, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core';
import { formatDateTime, normalizeErrorString } from '@medplum/core';
import { Document, Loading, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';

export const REFERRAL_REPORT_PATH = '/admin/referrals';

type Outcome = 'accepted' | 'declined' | 'pending' | 'noAnswer' | 'replaced';
interface Counts {
  total: number;
  accepted: number;
  declined: number;
  pending: number;
  noAnswer: number;
}
interface Report {
  totals: Counts;
  pairs: (Counts & { from: string; to: string })[];
  rows: { id: string; time?: string; start?: string; patient: string; from: string; to: string; outcome: Outcome }[];
  leaderboard: { doctor: string; picks: number; direct: number; waited: number; referredAway: number }[];
}

const OUTCOMES: Record<Outcome, { label: string; color: string }> = {
  accepted: { label: 'Đồng ý', color: 'green' },
  declined: { label: 'Từ chối', color: 'red' },
  pending: { label: 'Chờ trả lời', color: 'yellow' },
  noAnswer: { label: 'Không trả lời', color: 'gray' },
  replaced: { label: 'Đã giới thiệu lại', color: 'gray' },
};

function pct(part: number, total: number): string {
  return total ? `${Math.round((part / total) * 100)}%` : '–';
}

export function ReferralReportPage(): JSX.Element {
  const medplum = useMedplum();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    medplum
      .get<Report>('reports/referrals', { cache: 'reload' })
      .then(setReport)
      .catch((err) => setError(normalizeErrorString(err)));
  }, [medplum]);

  if (error) {
    return (
      <Document>
        <Text c="red">{error}</Text>
      </Document>
    );
  }
  if (!report) {
    return <Loading />;
  }
  const t = report.totals;
  const answered = t.accepted + t.declined;
  return (
    <Document>
      <Stack gap="xl">
        <div>
          <Title order={2}>Giới thiệu bác sĩ</Title>
          <Text c="dimmed" size="sm">
            Khi giờ bệnh nhân chọn đã kín, bác sĩ giới thiệu sang bác sĩ khác đang trống. Bệnh nhân đồng ý hoặc từ chối.
          </Text>
        </div>

        <SimpleGrid cols={{ base: 2, sm: 5 }}>
          <Stat label="Lượt giới thiệu" value={String(t.total)} />
          <Stat
            label="Đồng ý"
            value={String(t.accepted)}
            hint={`${pct(t.accepted, answered)} số đã trả lời`}
            color="green"
          />
          <Stat
            label="Từ chối"
            value={String(t.declined)}
            hint={`${pct(t.declined, answered)} số đã trả lời`}
            color="red"
          />
          <Stat label="Chờ trả lời" value={String(t.pending)} color="yellow" />
          <Stat label="Không trả lời" value={String(t.noAnswer)} hint="Quá giờ khám" color="gray" />
        </SimpleGrid>

        <Stack gap="xs">
          <Title order={3}>Bác sĩ được bệnh nhân chọn nhiều nhất</Title>
          <Text c="dimmed" size="sm">
            Tính theo bác sĩ bệnh nhân chọn đầu tiên: bệnh nhân chọn A, hết giờ, A giới thiệu sang B và bệnh nhân đồng ý
            thì lượt đó vẫn tính cho A.
          </Text>
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>#</Table.Th>
                <Table.Th>Bác sĩ</Table.Th>
                <Table.Th ta="right">Lượt chọn</Table.Th>
                <Table.Th ta="right">Đặt được ngay</Table.Th>
                <Table.Th ta="right">Phải xếp hàng</Table.Th>
                <Table.Th ta="right">Chuyển sang BS khác</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {report.leaderboard.map((d, i) => (
                <Table.Tr key={d.doctor}>
                  <Table.Td>{i + 1}</Table.Td>
                  <Table.Td fw={i < 3 ? 700 : undefined}>{d.doctor}</Table.Td>
                  <Table.Td ta="right" fw={700}>
                    {d.picks}
                  </Table.Td>
                  <Table.Td ta="right">{d.direct}</Table.Td>
                  <Table.Td ta="right">{d.waited}</Table.Td>
                  <Table.Td ta="right">{d.referredAway}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Stack>

        <Stack gap="xs">
          <Title order={3}>Ai giới thiệu sang ai</Title>
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Bác sĩ giới thiệu</Table.Th>
                <Table.Th>Sang bác sĩ</Table.Th>
                <Table.Th ta="right">Lượt</Table.Th>
                <Table.Th ta="right">Đồng ý</Table.Th>
                <Table.Th ta="right">Từ chối</Table.Th>
                <Table.Th ta="right">Chờ / không trả lời</Table.Th>
                <Table.Th ta="right">Tỷ lệ đồng ý</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {report.pairs.map((p) => (
                <Table.Tr key={`${p.from}>${p.to}`}>
                  <Table.Td>{p.from}</Table.Td>
                  <Table.Td>{p.to}</Table.Td>
                  <Table.Td ta="right">{p.total}</Table.Td>
                  <Table.Td ta="right" c="green">
                    {p.accepted}
                  </Table.Td>
                  <Table.Td ta="right" c="red">
                    {p.declined}
                  </Table.Td>
                  <Table.Td ta="right">
                    {p.pending} / {p.noAnswer}
                  </Table.Td>
                  <Table.Td ta="right">{pct(p.accepted, p.accepted + p.declined)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Stack>

        <Stack gap="xs">
          <Title order={3}>Chi tiết từng lượt</Title>
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Thời gian</Table.Th>
                <Table.Th>Bệnh nhân</Table.Th>
                <Table.Th>Giờ khám</Table.Th>
                <Table.Th>Từ</Table.Th>
                <Table.Th>Sang</Table.Th>
                <Table.Th>Kết quả</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {report.rows.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td>{formatDateTime(r.time)}</Table.Td>
                  <Table.Td>{r.patient}</Table.Td>
                  <Table.Td>{formatDateTime(r.start)}</Table.Td>
                  <Table.Td>{r.from}</Table.Td>
                  <Table.Td>{r.to}</Table.Td>
                  <Table.Td>
                    <Badge color={OUTCOMES[r.outcome].color} variant="light">
                      {OUTCOMES[r.outcome].label}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Stack>
      </Stack>
    </Document>
  );
}

function Stat(props: { label: string; value: string; hint?: string; color?: string }): JSX.Element {
  return (
    <Paper withBorder p="md" radius="md">
      <Text size="xs" c="dimmed" tt="uppercase" fw={700}>
        {props.label}
      </Text>
      <Group gap={6} align="baseline">
        <Text fz={28} fw={800} c={props.color}>
          {props.value}
        </Text>
      </Group>
      {props.hint && (
        <Text size="xs" c="dimmed">
          {props.hint}
        </Text>
      )}
    </Paper>
  );
}
