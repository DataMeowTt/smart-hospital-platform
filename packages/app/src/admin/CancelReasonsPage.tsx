// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Group, Progress, SegmentedControl, Stack, Table, Text, Title } from '@mantine/core';
import { formatDateTime, normalizeErrorString } from '@medplum/core';
import type { Appointment } from '@medplum/fhirtypes';
import { Document, Loading, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';

// Must match packages/server/src/booking/constants.ts
const BOOKING_SYSTEM = 'https://foomedical.example.com/booking';
const CANCEL_REASON_SYSTEM = `${BOOKING_SYSTEM}/cancel-reason`;
const MAX_APPOINTMENTS = 1000;
const RECENT_NOTES = 20;
const DAY_MS = 24 * 3600 * 1000;
const NO_REASON = 'Không ghi lý do (hủy trước khi có tính năng này)';

export const CANCEL_REASONS_PATH = '/admin/cancel-reasons';

const PERIODS = [
  { value: '30', label: '30 ngày' },
  { value: '90', label: '90 ngày' },
  { value: '365', label: '1 năm' },
];

/** Other ways a booking ends, shown next to the patients' own reasons. */
const OUTCOMES: Record<string, string> = {
  expired: 'Tự hủy vì bác sĩ chưa xác nhận kịp',
  rescheduled: 'Bác sĩ đề xuất giờ khác',
  'patient-rescheduled': 'Bệnh nhân đổi sang giờ khác',
  'reschedule-declined': 'Bác sĩ từ chối yêu cầu đổi lịch',
};

interface Stats {
  readonly total: number;
  readonly reasons: { label: string; count: number }[];
  readonly outcomes: { label: string; count: number }[];
  readonly notes: Appointment[];
  readonly truncated: boolean;
}

/**
 * Counts why patients cancelled their visits, from the reason they chose when cancelling.
 * @returns The page.
 */
export function CancelReasonsPage(): JSX.Element {
  const medplum = useMedplum();
  const [days, setDays] = useState('30');
  const [stats, setStats] = useState<Stats>();
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    let active = true;
    const since = new Date(Date.now() - Number(days) * DAY_MS).toISOString();
    medplum
      .searchResources(
        'Appointment',
        // Not filtered by the patient-booking tag: bookings made before the tag existed have none.
        // summarize() keeps only the cancellations the booking flow coded.
        `status=cancelled&_lastUpdated=ge${since}&_sort=-_lastUpdated&_count=${MAX_APPOINTMENTS}`,
        { cache: 'reload' }
      )
      .then((appointments) => {
        if (active) {
          setStats(summarize(appointments));
          setError(undefined);
        }
      })
      .catch((err) => active && setError(err));
    return () => {
      active = false;
    };
  }, [medplum, days]);

  return (
    <Document width={1000}>
      <Group justify="space-between" mb="md">
        <Title>Thống kê lý do hủy lịch</Title>
        <SegmentedControl data={PERIODS} value={days} onChange={setDays} />
      </Group>
      {error ? <Text c="red">{normalizeErrorString(error)}</Text> : null}
      {!stats && !error && <Loading />}
      {stats && (
        <Stack gap="xl">
          {stats.truncated && (
            <Text c="dimmed" size="sm">
              Chỉ tính {MAX_APPOINTMENTS} lịch bị hủy gần nhất trong khoảng này.
            </Text>
          )}
          <section>
            <Title order={3} mb="sm">
              Bệnh nhân tự hủy: {stats.total} lịch
            </Title>
            {stats.total === 0 ? (
              <Text c="dimmed">Không có lịch nào bị bệnh nhân hủy trong khoảng này.</Text>
            ) : (
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Lý do</Table.Th>
                    <Table.Th w={100}>Số lịch</Table.Th>
                    <Table.Th w={260}>Tỷ lệ</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {stats.reasons.map((r) => {
                    const percent = Math.round((r.count / stats.total) * 100);
                    return (
                      <Table.Tr key={r.label}>
                        <Table.Td>{r.label}</Table.Td>
                        <Table.Td>{r.count}</Table.Td>
                        <Table.Td>
                          <Group gap="sm" wrap="nowrap">
                            <Progress value={percent} w={180} aria-label={r.label} />
                            <Text size="sm">{percent}%</Text>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            )}
          </section>
          {stats.outcomes.length > 0 && (
            <section>
              <Title order={3} mb="sm">
                Lịch kết thúc theo cách khác
              </Title>
              {stats.outcomes.map((o) => (
                <Text key={o.label}>
                  {o.label}: <b>{o.count}</b>
                </Text>
              ))}
            </section>
          )}
          {stats.notes.length > 0 && (
            <section>
              <Title order={3} mb="sm">
                Ghi chú gần đây của bệnh nhân
              </Title>
              <Table>
                <Table.Tbody>
                  {stats.notes.map((a) => (
                    <Table.Tr key={a.id}>
                      <Table.Td w={180}>{formatDateTime(a.meta?.lastUpdated)}</Table.Td>
                      <Table.Td>{a.cancelationReason?.text}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </section>
          )}
        </Stack>
      )}
    </Document>
  );
}

function summarize(appointments: Appointment[]): Stats {
  const reasons = new Map<string, number>();
  const outcomes = new Map<string, number>();
  const notes: Appointment[] = [];
  let total = 0;
  for (const a of appointments) {
    const codings = a.cancelationReason?.coding ?? [];
    const code = codings.find((c) => c.system === BOOKING_SYSTEM)?.code;
    if (code === 'patient-cancelled') {
      total++;
      const reason = codings.find((c) => c.system === CANCEL_REASON_SYSTEM);
      const label = reason?.display ?? reason?.code ?? NO_REASON;
      reasons.set(label, (reasons.get(label) ?? 0) + 1);
      // The text is the reason's label, followed by what the patient wrote, if anything
      if (reason && a.cancelationReason?.text && a.cancelationReason.text !== reason.display) {
        notes.push(a);
      }
    } else if (code && OUTCOMES[code]) {
      outcomes.set(OUTCOMES[code], (outcomes.get(OUTCOMES[code]) ?? 0) + 1);
    }
  }
  const sorted = (m: Map<string, number>): { label: string; count: number }[] =>
    [...m].map(([label, count]) => ({ label, count })).sort((x, y) => y.count - x.count);
  return {
    total,
    reasons: sorted(reasons),
    outcomes: sorted(outcomes),
    notes: notes.slice(0, RECENT_NOTES),
    truncated: appointments.length >= MAX_APPOINTMENTS,
  };
}
