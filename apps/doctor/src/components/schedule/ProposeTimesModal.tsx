// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Button, Chip, Group, Loader, Modal, ScrollArea, Stack, Text, Textarea } from '@mantine/core';
import type { WithId } from '@medplum/core';
import { isDefined } from '@medplum/core';
import type { Appointment, Bundle } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { getBookingTarget, MAX_PROPOSED_TIMES, proposeTimes } from '../../utils/booking';
import { showErrorNotification } from '../../utils/notifications';

const SEARCH_DAYS = 14;
const MAX_REASON_LENGTH = 1000;

const dayFormat = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });

type ProposeTimesModalProps = {
  readonly appointment: WithId<Appointment>;
  readonly opened: boolean;
  readonly onClose: () => void;
  readonly onProposed: (appointment: WithId<Appointment>) => void;
};

/**
 * Lets the doctor turn down the time a patient requested and offer up to three free times instead.
 * The patient then picks one of them in the patient app.
 * @param props - The component props.
 * @returns The modal.
 */
export function ProposeTimesModal(props: ProposeTimesModalProps): JSX.Element {
  const { appointment, opened, onClose, onProposed } = props;
  return (
    <Modal opened={opened} onClose={onClose} title="Đề xuất giờ khác cho bệnh nhân" size="lg">
      {/* Mounted only while open, so each opening starts from a fresh search and selection */}
      {opened && <ProposeTimesForm appointment={appointment} onClose={onClose} onProposed={onProposed} />}
    </Modal>
  );
}

function ProposeTimesForm(props: Omit<ProposeTimesModalProps, 'opened'>): JSX.Element {
  const { appointment, onClose, onProposed } = props;
  const medplum = useMedplum();
  const [starts, setStarts] = useState<string[]>();
  const [loadError, setLoadError] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const target = await getBookingTarget(medplum, appointment);
      if (!target) {
        throw new Error('Lịch hẹn này không ghi lại lịch làm việc và dịch vụ, không thể tìm giờ khác.');
      }
      const now = new Date();
      const url = medplum.fhirUrl('Appointment', '$find');
      url.searchParams.append('start', now.toISOString());
      url.searchParams.append('end', new Date(now.getTime() + SEARCH_DAYS * 86_400_000).toISOString());
      url.searchParams.append('service-type-reference', target.service);
      url.searchParams.append('schedule', target.schedule);
      const bundle = await medplum.get<Bundle<Appointment>>(url, { cache: 'reload' });
      const found = (bundle.entry ?? []).map((entry) => entry.resource?.start).filter(isDefined);
      return [...new Set(found)].filter((start) => start !== appointment.start).sort();
    })()
      .then((result) => !cancelled && setStarts(result))
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)));
    return () => {
      cancelled = true;
    };
  }, [medplum, appointment]);

  const days = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const start of starts ?? []) {
      const day = dayFormat.format(new Date(start));
      groups.set(day, [...(groups.get(day) ?? []), start]);
    }
    return [...groups.entries()];
  }, [starts]);

  const trimmedReason = reason.trim();
  const canSubmit = selected.length > 0 && trimmedReason.length > 0 && !submitting;

  const handleSubmit = async (): Promise<void> => {
    setSubmitting(true);
    try {
      const updated = await proposeTimes(medplum, appointment, [...selected].sort(), trimmedReason);
      onProposed(updated);
      onClose();
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Lịch hẹn hiện tại sẽ được hủy. Bệnh nhân nhận được lý do và chọn một trong các giờ bạn đề xuất (tối đa{' '}
        {MAX_PROPOSED_TIMES}). Giờ đề xuất chưa được giữ chỗ cho đến khi bệnh nhân chọn.
      </Text>

      {loadError && (
        <Alert color="red" title="Không tải được giờ trống">
          {loadError}
        </Alert>
      )}
      {!starts && !loadError && (
        <Group justify="center">
          <Loader size="sm" />
        </Group>
      )}
      {starts?.length === 0 && <Alert color="yellow">Không còn giờ trống trong {SEARCH_DAYS} ngày tới.</Alert>}

      {days.length > 0 && (
        <ScrollArea.Autosize mah={320}>
          <Chip.Group multiple value={selected} onChange={setSelected}>
            <Stack gap="sm">
              {days.map(([day, times]) => (
                <div key={day}>
                  <Text fw={600} size="sm" mb={4}>
                    {day}
                  </Text>
                  <Group gap="xs">
                    {times.map((start) => (
                      <Chip
                        key={start}
                        value={start}
                        size="sm"
                        disabled={selected.length >= MAX_PROPOSED_TIMES && !selected.includes(start)}
                      >
                        {timeFormat.format(new Date(start))}
                      </Chip>
                    ))}
                  </Group>
                </div>
              ))}
            </Stack>
          </Chip.Group>
        </ScrollArea.Autosize>
      )}

      <Textarea
        label="Lý do (gửi cho bệnh nhân)"
        placeholder="Ví dụ: Bác sĩ có ca mổ đột xuất vào giờ này"
        required
        autosize
        minRows={2}
        maxLength={MAX_REASON_LENGTH}
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
      />

      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          Đã chọn {selected.length}/{MAX_PROPOSED_TIMES} giờ
        </Text>
        <Group gap="sm">
          <Button variant="default" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit} loading={submitting}>
            Gửi đề xuất
          </Button>
        </Group>
      </Group>
    </Stack>
  );
}
