// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Card, Group, Progress, SegmentedControl, SimpleGrid, Table, Text, Title } from '@mantine/core';
import type { MedplumClient } from '@medplum/core';
import type { Appointment } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { DoctorLoad, Outcome, Period, Range } from './bookingStats';
import { countOutcomes, doctorLoads, getOutcome, OUTCOMES, periodRange } from './bookingStats';

const PERIOD_LABELS: Record<Period, string> = { day: 'Hôm nay', week: 'Tuần này', month: 'Tháng này' };
const OUTCOME_LABELS: Record<Outcome, string> = {
  approved: 'Đã duyệt',
  pending: 'Chờ duyệt',
  cancelled: 'Bị hủy',
  expired: 'Tự hết hạn',
};
const OUTCOME_COLORS: Record<Outcome, string> = {
  approved: 'teal',
  pending: 'yellow',
  cancelled: 'red',
  expired: 'gray',
};
/** At or above this share of working hours taken, a doctor counts as fully booked. */
const FULL = 0.8;
/** At or below this share, a doctor has a lot of free time. */
const FREE = 0.3;

interface Data {
  readonly today: Appointment[];
  readonly week: Appointment[];
  readonly period: Appointment[];
  readonly loads: DoctorLoad[];
}

export function BookingDashboard(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>('week');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    loadData(medplum, period)
      .then((result) => {
        if (current) {
          setData(result);
          setError(false);
        }
      })
      .catch((err) => {
        console.error(err);
        if (current) {
          setError(true);
        }
      });
    return () => {
      current = false;
    };
  }, [medplum, period]);

  const counts = data && countOutcomes(data.period);
  const total = data?.period.length ?? 0;
  const full = data?.loads.filter((d) => d.load !== undefined && d.load >= FULL).length;
  const free = data?.loads.filter((d) => d.load !== undefined && d.load <= FREE).length;

  return (
    <div>
      <Group justify="space-between" mb="md">
        <Title order={2}>Tổng quan lịch hẹn</Title>
        <SegmentedControl
          value={period}
          onChange={(value) => setPeriod(value as Period)}
          data={(Object.keys(PERIOD_LABELS) as Period[]).map((value) => ({ value, label: PERIOD_LABELS[value] }))}
        />
      </Group>

      {error && (
        <Text c="red" mb="md">
          Không tải được số liệu lịch hẹn.
        </Text>
      )}

      <SimpleGrid cols={{ base: 2, md: 4 }}>
        <Stat label="Lịch hẹn hôm nay" value={data && activeCount(data.today)} />
        <Stat label="Lịch hẹn tuần này" value={data && activeCount(data.week)} />
        <Stat label="Bác sĩ kín lịch" value={full} hint={`Từ ${percent(FULL)} giờ làm việc trở lên`} />
        <Stat label="Bác sĩ trống nhiều" value={free} hint={`Kín không quá ${percent(FREE)}`} />
      </SimpleGrid>

      <Card withBorder radius="md" p="lg" mt="md">
        <Group justify="space-between" mb="sm">
          <Text fw={600}>Kết quả lịch hẹn · {PERIOD_LABELS[period].toLowerCase()}</Text>
          <Text c="dimmed" size="sm">
            {data ? `${total} lịch hẹn` : 'Đang tải…'}
          </Text>
        </Group>
        <Progress.Root size={18}>
          {counts &&
            total > 0 &&
            OUTCOMES.map((o) => (
              <Progress.Section key={o} value={(counts[o] / total) * 100} color={OUTCOME_COLORS[o]} />
            ))}
        </Progress.Root>
        <SimpleGrid cols={{ base: 2, md: 4 }} mt="md">
          {OUTCOMES.map((o) => (
            <div key={o}>
              <Group gap={6}>
                <Badge color={OUTCOME_COLORS[o]} variant="dot" size="lg">
                  {OUTCOME_LABELS[o]}
                </Badge>
              </Group>
              <Text fw={700} size="xl" mt={4}>
                {counts && total > 0 ? percent(counts[o] / total) : '—'}
              </Text>
              <Text c="dimmed" size="sm">
                {counts ? `${counts[o]} lịch hẹn` : ''}
              </Text>
            </div>
          ))}
        </SimpleGrid>
      </Card>

      <Card withBorder radius="md" p="lg" mt="md">
        <Text fw={600}>Mức kín lịch của bác sĩ · {PERIOD_LABELS[period].toLowerCase()}</Text>
        <Text c="dimmed" size="sm" mb="sm">
          Phần giờ làm việc đã có lịch hẹn (đã duyệt hoặc chờ duyệt) hay lịch riêng. Bấm vào bác sĩ để xem lịch.
        </Text>
        <Table highlightOnHover verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Bác sĩ</Table.Th>
              <Table.Th ta="right">Lịch hẹn</Table.Th>
              <Table.Th ta="right">Giờ đã kín</Table.Th>
              <Table.Th w="35%">Mức kín</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data?.loads.map((d) => (
              <Table.Tr
                key={d.schedule.id}
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/Schedule?doctor=${d.schedule.id}`)?.catch(console.error)}
              >
                <Table.Td>{d.name}</Table.Td>
                <Table.Td ta="right">{d.appointments}</Table.Td>
                <Table.Td ta="right">
                  {hours(d.busyMinutes)} / {hours(d.workMinutes)}
                </Table.Td>
                <Table.Td>
                  <Group gap="xs" wrap="nowrap">
                    <Progress value={(d.load ?? 0) * 100} color={loadColor(d.load)} style={{ flex: 1 }} />
                    <Text size="sm" w={44} ta="right">
                      {d.load === undefined ? '—' : percent(d.load)}
                    </Text>
                  </Group>
                </Table.Td>
                <Table.Td>
                  {d.load !== undefined && d.load >= FULL && <Badge color="red">Kín lịch</Badge>}
                  {d.load !== undefined && d.load <= FREE && <Badge color="teal">Trống nhiều</Badge>}
                  {d.load === undefined && <Badge color="gray">Không làm việc</Badge>}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {data?.loads.length === 0 && (
          <Text c="dimmed" mt="sm">
            Chưa có bác sĩ nào có lịch làm việc.
          </Text>
        )}
      </Card>
    </div>
  );
}

function Stat(props: { label: string; value: number | undefined; hint?: string }): JSX.Element {
  return (
    <Card withBorder radius="md" p="lg">
      <Text c="dimmed" size="sm">
        {props.label}
      </Text>
      <Text fw={700} size="xl" mt={4}>
        {props.value ?? '—'}
      </Text>
      {props.hint && (
        <Text c="dimmed" size="xs" mt={2}>
          {props.hint}
        </Text>
      )}
    </Card>
  );
}

async function loadData(medplum: MedplumClient, period: Period): Promise<Data> {
  const range = periodRange(period);
  const today = periodRange('day');
  const week = periodRange('week');
  // One fetch covers every range shown: the selected period, today and this week.
  const all: Range = {
    start: new Date(Math.min(range.start.getTime(), week.start.getTime())),
    end: new Date(Math.max(range.end.getTime(), week.end.getTime())),
  };
  const [appointments, blocks, schedules, services] = await Promise.all([
    medplum.searchResources('Appointment', [
      ['date', `ge${all.start.toISOString()}`],
      ['date', `lt${all.end.toISOString()}`],
      ['_count', '1000'],
    ]),
    medplum.searchResources('Slot', [
      ['status', 'busy-unavailable'],
      ['start', `lt${range.end.toISOString()}`],
      ['end', `gt${range.start.toISOString()}`],
      ['_count', '1000'],
    ]),
    medplum.searchResources('Schedule', { active: 'true', _count: '200' }),
    medplum.searchResources('HealthcareService', { _count: '200' }),
  ]);
  const within = (r: Range): Appointment[] =>
    appointments.filter(
      (a) => a.start && Date.parse(a.start) >= r.start.getTime() && Date.parse(a.start) < r.end.getTime()
    );
  const inPeriod = within(range);
  return {
    today: within(today),
    week: within(week),
    period: inPeriod,
    loads: doctorLoads(range, schedules, services, inPeriod, blocks),
  };
}

/**
 * Counts appointments still going ahead: approved or waiting for approval.
 * @param appointments - The appointments.
 * @returns How many are still going ahead.
 */
function activeCount(appointments: Appointment[]): number {
  return appointments.filter((a) => {
    const outcome = getOutcome(a);
    return outcome === 'approved' || outcome === 'pending';
  }).length;
}

function loadColor(load: number | undefined): string {
  if (load === undefined) {
    return 'gray';
  }
  if (load >= FULL) {
    return 'red';
  }
  return load <= FREE ? 'teal' : 'blue';
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function hours(minutes: number): string {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} giờ`;
}
