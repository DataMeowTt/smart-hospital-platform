// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Button, Group, Loader, Modal, Radio, Stack, Text, Textarea, UnstyledButton } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { Appointment } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import cx from 'clsx';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import type { BookingSettings } from '../../utils/booking';
import { CANCEL_REASONS, findFreeTimes, getBookingTarget, OTHER_CANCEL_REASON } from '../../utils/booking';
import { useEarliestBookable } from '../../utils/useEarliestBookable';
import { formatClinicDay, formatClinicTime } from '../../utils/clinicTime';
import classes from './BookAppointment.module.css';

const MAX_NOTE_LENGTH = 1000;

interface CancelModalProps {
  readonly appointment: Appointment | undefined;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onCancel: (reasonCode: string, note: string) => void;
}

/**
 * Asks why the patient cancels, so the clinic can see why visits are cancelled.
 * @param props - The component props.
 * @returns The modal.
 */
export function CancelModal(props: CancelModalProps): JSX.Element {
  const { appointment, saving, onClose, onCancel } = props;
  const [reasonCode, setReasonCode] = useState<string>();
  const [note, setNote] = useState('');

  // Each visit starts with an empty form
  useEffect(() => {
    setReasonCode(undefined);
    setNote('');
  }, [appointment]);

  const needsNote = reasonCode === OTHER_CANCEL_REASON && !note.trim();
  return (
    <Modal opened={!!appointment} onClose={onClose} title="Hủy lịch hẹn?" radius="lg" centered>
      <Text mb="md">
        Lịch hẹn lúc {formatClinicTime(appointment?.start)}, {formatClinicDay(appointment?.start)} sẽ bị hủy và giờ này
        được nhường cho người khác.
      </Text>
      <Radio.Group label="Vì sao bạn hủy?" required value={reasonCode ?? null} onChange={setReasonCode}>
        <Stack gap="xs" mt="xs">
          {CANCEL_REASONS.map((r) => (
            <Radio key={r.value} value={r.value} label={r.label} />
          ))}
        </Stack>
      </Radio.Group>
      <Textarea
        mt="md"
        label={reasonCode === OTHER_CANCEL_REASON ? 'Lý do của bạn' : 'Ghi chú thêm (không bắt buộc)'}
        required={reasonCode === OTHER_CANCEL_REASON}
        autosize
        minRows={2}
        maxLength={MAX_NOTE_LENGTH}
        value={note}
        onChange={(e) => setNote(e.currentTarget.value)}
      />
      <Group justify="flex-end" mt="lg">
        <Button radius="xl" variant="default" onClick={onClose}>
          Giữ lịch
        </Button>
        <Button
          radius="xl"
          color="red"
          loading={saving}
          disabled={!reasonCode || needsNote}
          onClick={() => reasonCode && onCancel(reasonCode, note.trim())}
        >
          Hủy lịch
        </Button>
      </Group>
    </Modal>
  );
}

interface RescheduleModalProps {
  readonly appointment: Appointment | undefined;
  readonly settings: BookingSettings;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onReschedule: (start: string) => void;
}

/**
 * Lets the patient pick another free time with the same doctor and service. The doctor approves it.
 * @param props - The component props.
 * @returns The modal.
 */
export function RescheduleModal(props: RescheduleModalProps): JSX.Element {
  const { appointment, settings, saving, onClose, onReschedule } = props;
  const medplum = useMedplum();
  const [times, setTimes] = useState<string[]>();
  const [error, setError] = useState<unknown>();
  const [day, setDay] = useState<string>();
  const [time, setTime] = useState<string>();

  useEffect(() => {
    setTimes(undefined);
    setError(undefined);
    setDay(undefined);
    setTime(undefined);
    if (!appointment) {
      return undefined;
    }
    let active = true;
    getBookingTarget(medplum, appointment)
      .then((target) => {
        if (!target) {
          throw new Error('Không tìm thấy lịch làm việc của bác sĩ cho lịch hẹn này');
        }
        return findFreeTimes(medplum, target.schedule, target.service, settings);
      })
      .then((found) => {
        if (active) {
          const others = found.filter((t) => new Date(t).getTime() !== new Date(appointment.start as string).getTime());
          setTimes(others);
          setDay(others.length > 0 ? formatClinicDay(others[0]) : undefined);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err);
        }
      });
    return () => {
      active = false;
    };
  }, [medplum, appointment, settings]);

  const earliest = useEarliestBookable(settings.minLeadMinutes);
  // Times drop out once they are too close to book
  const shown = times?.filter((t) => new Date(t).getTime() >= earliest);
  const chosen = time && new Date(time).getTime() >= earliest ? time : undefined;
  const days = Array.from(new Set(shown?.map(formatClinicDay)));
  const doctor = appointment?.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.display;
  return (
    <Modal opened={!!appointment} onClose={onClose} title="Đổi lịch hẹn" radius="lg" size="lg" centered>
      <Text mb="md">
        Đang hẹn lúc {formatClinicTime(appointment?.start)}, {formatClinicDay(appointment?.start)}
        {doctor && ` với bác sĩ ${doctor}`}. Chọn giờ mới: lịch chỉ được đổi khi bác sĩ đồng ý, còn trước đó lịch cũ vẫn
        giữ nguyên.
      </Text>
      {error ? (
        <Alert color="red" title="Không tải được giờ trống">
          {normalizeErrorString(error)}
        </Alert>
      ) : null}
      {!times && !error && <Loader />}
      {shown?.length === 0 && <Text>Bác sĩ không còn giờ trống khác trong thời gian tới.</Text>}
      <div className={classes.chips}>
        {days.map((d) => (
          <UnstyledButton
            key={d}
            className={cx(classes.chip, d === day && classes.selected)}
            aria-pressed={d === day}
            onClick={() => {
              setDay(d);
              setTime(undefined);
            }}
          >
            {d.replace(/\/\d{4}$/, '')}
          </UnstyledButton>
        ))}
      </div>
      <div className={classes.times}>
        {shown
          ?.filter((t) => formatClinicDay(t) === day)
          .map((t) => (
            <UnstyledButton
              key={t}
              className={cx(classes.chip, t === chosen && classes.selected)}
              aria-pressed={t === chosen}
              onClick={() => setTime(t)}
            >
              {formatClinicTime(t)}
            </UnstyledButton>
          ))}
      </div>
      <Group justify="flex-end" mt="lg">
        <Button radius="xl" variant="default" onClick={onClose}>
          Đóng
        </Button>
        <Button radius="xl" loading={saving} disabled={!chosen} onClick={() => chosen && onReschedule(chosen)}>
          Gửi yêu cầu đổi lịch
        </Button>
      </Group>
    </Modal>
  );
}
