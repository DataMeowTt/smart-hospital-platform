// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Box, Button, Group, NavLink, Paper, ScrollArea, Stack, Text, TextInput, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { getReferenceString } from '@medplum/core';
import type { Appointment, Schedule, Slot } from '@medplum/fhirtypes';
import { useMedplum, useSearchResources } from '@medplum/react';
import type { DateTimeRange } from '@medplum/react-scheduling';
import { Calendar } from '@medplum/react-scheduling';
import { IconBeach, IconSearch } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import classes from './DoctorSchedulePage.module.css';
import type { PersonalTimeDraft } from './PersonalTimeModal';
import { PersonalTimeModal } from './PersonalTimeModal';

/** Appointments a doctor has confirmed. Pending and cancelled ones are left out. */
const APPROVED = 'booked,arrived,checked-in,fulfilled';

export function DoctorSchedulePage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('');
  const [range, setRange] = useState<DateTimeRange>();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [blocks, setBlocks] = useState<Slot[]>([]);
  const [draft, setDraft] = useState<PersonalTimeDraft>();
  const [reload, setReload] = useState(0);
  const [schedules] = useSearchResources('Schedule', { active: 'true', _count: '200' });

  const doctors = useMemo(
    () =>
      (schedules ?? [])
        .filter((s) => s.actor?.[0]?.reference?.startsWith('Practitioner/'))
        .sort((a, b) => doctorName(a).localeCompare(doctorName(b), 'vi')),
    [schedules]
  );
  const selected = doctors.find((s) => s.id === params.get('doctor')) ?? doctors[0];
  const doctorRef = selected?.actor?.[0]?.reference;

  useEffect(() => {
    let current = true;
    if (!selected || !doctorRef || !range) {
      return undefined;
    }
    const start = range.start.toISOString();
    const end = range.end.toISOString();
    Promise.all([
      medplum.searchResources(
        'Appointment',
        [
          ['actor', doctorRef],
          ['status', APPROVED],
          ['date', `ge${start}`],
          ['date', `lt${end}`],
          ['_count', '500'],
        ],
        { cache: 'no-cache' }
      ),
      medplum.searchResources(
        'Slot',
        [
          ['schedule', getReferenceString(selected)],
          ['status', 'busy-unavailable'],
          ['start', `lt${end}`],
          ['end', `gt${start}`],
          ['_count', '500'],
        ],
        { cache: 'no-cache' }
      ),
    ])
      .then(([a, s]) => {
        if (current) {
          setAppointments(a);
          setBlocks(s);
        }
      })
      .catch(console.error);
    return () => {
      current = false;
    };
  }, [medplum, selected, doctorRef, range, reload]);

  const visible = doctors.filter((s) => doctorName(s).toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className={classes.page}>
      <Paper withBorder className={classes.list}>
        <Stack gap="xs" p="sm">
          <Title order={4}>Bác sĩ</Title>
          <TextInput
            size="xs"
            placeholder="Tìm bác sĩ"
            leftSection={<IconSearch size={14} />}
            value={filter}
            onChange={(e) => setFilter(e.currentTarget.value)}
          />
        </Stack>
        <ScrollArea className={classes.scroll}>
          {visible.map((s) => (
            <NavLink
              key={s.id}
              label={doctorName(s)}
              active={s.id === selected?.id}
              onClick={() => setParams({ doctor: s.id })}
            />
          ))}
          {schedules && visible.length === 0 && (
            <Text size="sm" c="dimmed" p="sm">
              Không có bác sĩ nào
            </Text>
          )}
        </ScrollArea>
      </Paper>

      <Stack className={classes.main} gap="xs">
        <Group justify="space-between">
          <Title order={3}>{selected ? doctorName(selected) : 'Lịch làm việc'}</Title>
          <Group gap="xs">
            {selected && (
              <Button
                size="xs"
                variant="light"
                leftSection={<IconBeach size={14} />}
                onClick={() => setDraft(leaveDraft())}
              >
                Nghỉ phép nhiều ngày
              </Button>
            )}
            <Badge variant="light" color="blue">
              {appointments.length} lịch hẹn đã duyệt
            </Badge>
            <Badge variant="light" color="gray">
              {blocks.length} khung bận
            </Badge>
          </Group>
        </Group>
        <Text size="sm" c="dimmed">
          Ô màu là lịch hẹn bệnh nhân đã được duyệt. Ô xám là lịch riêng của bác sĩ, bệnh nhân không đặt được giờ này.
          Kéo chọn khoảng giờ trống để thêm lịch riêng, bấm vào ô xám để sửa hoặc xóa.
        </Text>
        <Box className={classes.calendar}>
          {selected && (
            <Calendar
              key={selected.id}
              appointments={appointments}
              slots={blocks}
              onRangeChange={setRange}
              onSelectAppointment={(a) => navigate(`/Appointment/${a.id}`)?.catch(console.error)}
              onSelectInterval={({ start, end }) => {
                if (end.getTime() <= Date.now()) {
                  showNotification({ color: 'red', message: 'Không thêm lịch riêng vào thời gian đã qua' });
                  return;
                }
                // A range reaching into the past starts now
                setDraft({ start: start.getTime() < Date.now() ? nextQuarterHour() : start, end });
              }}
              onSelectSlot={(slot) =>
                slot.status === 'busy-unavailable' &&
                setDraft({ slot, start: new Date(slot.start), end: new Date(slot.end) })
              }
            />
          )}
        </Box>
      </Stack>
      {selected && draft && (
        <PersonalTimeModal
          key={draft.slot?.id ?? draft.start.toISOString()}
          schedule={selected}
          draft={draft}
          onClose={() => setDraft(undefined)}
          onSaved={() => {
            setDraft(undefined);
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}

function nextQuarterHour(): Date {
  const date = new Date();
  date.setMinutes(Math.ceil((date.getMinutes() + 1) / 15) * 15, 0, 0);
  return date;
}

/**
 * Returns leave for next week, Monday to Friday, as a starting point.
 * @returns The draft.
 */
function leaveDraft(): PersonalTimeDraft {
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + ((8 - today.getDay()) % 7 || 7));
  const saturday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 5);
  return { start: monday, end: saturday, reason: 'Nghỉ phép', allDay: true };
}

function doctorName(schedule: Schedule): string {
  return schedule.actor?.[0]?.display ?? schedule.id ?? '';
}
