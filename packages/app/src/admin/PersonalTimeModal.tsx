// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Autocomplete, Button, Checkbox, Group, List, Modal, Stack, TextInput } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { getReferenceString, normalizeErrorString } from '@medplum/core';
import type { Appointment, Schedule, Slot } from '@medplum/fhirtypes';
import { convertIsoToLocal, convertLocalToIso, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useState } from 'react';

const PERSONAL_TIME_REASONS = [
  'Họp khoa',
  'Hội chẩn',
  'Phẫu thuật',
  'Đào tạo nội bộ',
  'Trực cấp cứu',
  'Nghỉ phép',
  'Việc riêng',
];

/** Appointments that still hold time: waiting for approval or approved. */
const ACTIVE_APPOINTMENTS = 'proposed,pending,booked,arrived,checked-in';

export interface PersonalTimeDraft {
  /** The slot being edited. Absent when creating one. */
  readonly slot?: Slot;
  readonly start: Date;
  readonly end: Date;
  readonly reason?: string;
  /** Whole days, as for leave. */
  readonly allDay?: boolean;
}

export interface PersonalTimeModalProps {
  readonly schedule: Schedule;
  readonly draft: PersonalTimeDraft;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}

/**
 * Creates, edits or deletes a doctor's personal time: a busy-unavailable slot, which patients cannot book.
 * @param props - The schedule, the time to edit and the callbacks.
 * @returns The modal.
 */
export function PersonalTimeModal(props: PersonalTimeModalProps): JSX.Element {
  const { schedule, draft, onClose, onSaved } = props;
  const medplum = useMedplum();
  const editing = draft.slot;
  const [reason, setReason] = useState(draft.reason ?? draft.slot?.comment ?? '');
  const [allDay, setAllDay] = useState(draft.allDay ?? isWholeDays(draft.start, draft.end));
  const [start, setStart] = useState(convertIsoToLocal(draft.start.toISOString()));
  const [end, setEnd] = useState(
    convertIsoToLocal(
      (allDay && isWholeDays(draft.start, draft.end) ? addDays(draft.end, -1) : draft.end).toISOString()
    )
  );
  const [clashes, setClashes] = useState<Appointment[]>();
  const [saving, setSaving] = useState(false);

  const interval = toInterval(start, end, allDay);
  const error = !interval ? 'Thời gian kết thúc phải sau thời gian bắt đầu' : undefined;
  const pastError =
    interval && isInPast(interval, allDay, editing) ? 'Không thêm lịch riêng vào thời gian đã qua' : undefined;
  const minValue = allDay
    ? convertIsoToLocal(startOfToday().toISOString()).slice(0, 10)
    : convertIsoToLocal(new Date().toISOString()).slice(0, 16);

  function changed(fn: () => void): void {
    fn();
    setClashes(undefined);
  }

  async function save(): Promise<void> {
    if (!interval || pastError || !reason.trim()) {
      return;
    }
    setSaving(true);
    try {
      if (!clashes) {
        const found = await findClashes(interval);
        if (found.length > 0) {
          setClashes(found);
          return;
        }
      }
      const slot: Slot = {
        ...editing,
        resourceType: 'Slot',
        schedule: { reference: getReferenceString(schedule) },
        status: 'busy-unavailable',
        start: interval.start.toISOString(),
        end: interval.end.toISOString(),
        comment: reason.trim(),
      };
      await (slot.id ? medplum.updateResource(slot) : medplum.createResource(slot));
      showNotification({ color: 'green', message: editing ? 'Đã cập nhật lịch riêng' : 'Đã thêm lịch riêng' });
      onSaved();
    } catch (err) {
      showNotification({ color: 'red', message: normalizeErrorString(err), autoClose: false });
    } finally {
      setSaving(false);
    }
  }

  async function remove(): Promise<void> {
    if (!editing?.id) {
      return;
    }
    setSaving(true);
    try {
      await medplum.deleteResource('Slot', editing.id);
      showNotification({ color: 'green', message: 'Đã xóa lịch riêng' });
      onSaved();
    } catch (err) {
      showNotification({ color: 'red', message: normalizeErrorString(err), autoClose: false });
    } finally {
      setSaving(false);
    }
  }

  async function findClashes(range: { start: Date; end: Date }): Promise<Appointment[]> {
    const doctor = schedule.actor?.[0]?.reference;
    if (!doctor) {
      return [];
    }
    const found = await medplum.searchResources(
      'Appointment',
      [
        ['actor', doctor],
        ['status', ACTIVE_APPOINTMENTS],
        ['date', `lt${range.end.toISOString()}`],
        ['_count', '200'],
      ],
      { cache: 'no-cache' }
    );
    return found
      .filter((a) => a.end && Date.parse(a.end) > range.start.getTime())
      .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
  }

  return (
    <Modal opened onClose={onClose} title={editing ? 'Sửa lịch riêng' : 'Thêm lịch riêng'} centered>
      <Stack>
        <Autocomplete
          label="Lý do"
          placeholder="Ví dụ: Họp khoa"
          data={PERSONAL_TIME_REASONS}
          value={reason}
          onChange={setReason}
          required
        />
        <Checkbox
          label="Cả ngày (nghỉ phép)"
          checked={allDay}
          onChange={(e) => {
            const checked = e.currentTarget.checked;
            changed(() => setAllDay(checked));
          }}
        />
        <Group grow>
          <TextInput
            label={allDay ? 'Từ ngày' : 'Bắt đầu'}
            type={allDay ? 'date' : 'datetime-local'}
            value={allDay ? start.slice(0, 10) : start}
            min={minValue}
            error={pastError}
            onChange={(e) => {
              const value = e.currentTarget.value;
              changed(() => setStart(allDay ? value + start.slice(10) : value));
            }}
          />
          <TextInput
            label={allDay ? 'Đến hết ngày' : 'Kết thúc'}
            type={allDay ? 'date' : 'datetime-local'}
            value={allDay ? end.slice(0, 10) : end}
            min={minValue}
            onChange={(e) => {
              const value = e.currentTarget.value;
              changed(() => setEnd(allDay ? value + end.slice(10) : value));
            }}
            error={error}
          />
        </Group>
        {clashes && (
          <Alert color="orange" title={`Có ${clashes.length} lịch hẹn trong khoảng này`}>
            <List size="sm">
              {clashes.map((a) => (
                <List.Item key={a.id}>
                  {a.start && new Date(a.start).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                  {a.participant.find((p) => p.actor?.reference?.startsWith('Patient/'))?.actor?.display ?? 'Bệnh nhân'}
                </List.Item>
              ))}
            </List>
            Lịch hẹn vẫn giữ nguyên. Hãy dời hoặc hủy chúng nếu bác sĩ không khám được.
          </Alert>
        )}
        <Group justify="space-between">
          <div>
            {editing && (
              <Button color="red" variant="subtle" onClick={remove} loading={saving}>
                Xóa
              </Button>
            )}
          </div>
          <Group>
            <Button variant="default" onClick={onClose}>
              Hủy
            </Button>
            <Button onClick={save} loading={saving} disabled={!interval || !!pastError || !reason.trim()}>
              {clashes ? 'Vẫn lưu' : 'Lưu'}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}

function toInterval(start: string, end: string, allDay: boolean): { start: Date; end: Date } | undefined {
  if (!start || !end) {
    return undefined;
  }
  const s = new Date(allDay ? start.slice(0, 10) + 'T00:00' : convertLocalToIso(start));
  // An all-day range ends at midnight after its last day.
  const e = allDay ? addDays(new Date(end.slice(0, 10) + 'T00:00'), 1) : new Date(convertLocalToIso(end));
  return Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s ? undefined : { start: s, end: e };
}

/**
 * Tells whether personal time would start in the past. Leave may start today. Time already under
 * way may keep its start, but cannot be edited once it has ended.
 * @param interval - The time.
 * @param interval.start - When it starts.
 * @param interval.end - When it ends.
 * @param allDay - Whether it is whole days.
 * @param editing - The slot being edited, if any.
 * @returns True if it cannot be saved.
 */
function isInPast(interval: { start: Date; end: Date }, allDay: boolean, editing: Slot | undefined): boolean {
  const now = Date.now();
  if (interval.end.getTime() <= now) {
    return true;
  }
  const earliest = allDay ? startOfToday().getTime() : now;
  const keptStart = editing?.start !== undefined && new Date(editing.start).getTime() === interval.start.getTime();
  return interval.start.getTime() < earliest && !keptStart;
}

function startOfToday(): Date {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
}

function isWholeDays(start: Date, end: Date): boolean {
  const midnight = (d: Date): boolean => d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0;
  return midnight(start) && midnight(end) && end > start;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
