// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Button, Group, Modal, Text, Textarea } from '@mantine/core';
import type { WithId } from '@medplum/core';
import { formatDateTime } from '@medplum/core';
import type { Appointment } from '@medplum/fhirtypes';
import { useMedplum, useResource } from '@medplum/react';
import { IconCalendarRepeat, IconX } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useState } from 'react';
import { declineReschedule } from '../../utils/booking';
import { showErrorNotification } from '../../utils/notifications';

const MAX_REASON_LENGTH = 1000;

/**
 * Shows which visit a patient asked to move, and when to.
 * @param props - The component props.
 * @param props.appointment - The pending reschedule request.
 * @param props.replaced - Reference string of the visit it would replace.
 * @returns The alert.
 */
export function RescheduleRequestAlert(props: {
  readonly appointment: Appointment;
  readonly replaced: string;
}): JSX.Element {
  const old = useResource<Appointment>({ reference: props.replaced });
  return (
    <Alert color="blue" icon={<IconCalendarRepeat size={16} />} title="Bệnh nhân xin đổi lịch">
      Từ <b>{old?.start ? formatDateTime(old.start) : '…'}</b> sang <b>{formatDateTime(props.appointment.start)}</b>.
      Duyệt thì lịch cũ tự hủy; từ chối thì lịch cũ giữ nguyên.
    </Alert>
  );
}

type DeclineRescheduleButtonProps = {
  readonly appointment: WithId<Appointment>;
  readonly onDeclined?: (appointment: WithId<Appointment>) => void;
};

/**
 * Turns down a patient's request to move a visit, with an optional reason for the patient.
 * @param props - The component props.
 * @returns The button and its modal.
 */
export function DeclineRescheduleButton(props: DeclineRescheduleButtonProps): JSX.Element {
  const { appointment, onDeclined } = props;
  const medplum = useMedplum();
  const [opened, setOpened] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  async function decline(): Promise<void> {
    setSaving(true);
    try {
      const updated = await declineReschedule(medplum, appointment, reason.trim());
      setOpened(false);
      onDeclined?.(updated);
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        color="red"
        leftSection={<IconX size={16} />}
        onClick={() => {
          setReason('');
          setOpened(true);
        }}
      >
        Từ chối đổi lịch
      </Button>
      <Modal opened={opened} onClose={() => setOpened(false)} title="Từ chối đổi lịch">
        <Text size="sm" mb="sm">
          Giờ mới được nhường lại cho người khác. Lịch cũ của bệnh nhân vẫn giữ nguyên.
        </Text>
        <Textarea
          label="Lý do (bệnh nhân sẽ thấy)"
          placeholder="Ví dụ: giờ này tôi có ca mổ"
          autosize
          minRows={2}
          maxLength={MAX_REASON_LENGTH}
          value={reason}
          onChange={(e) => setReason(e.currentTarget.value)}
        />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setOpened(false)}>
            Đóng
          </Button>
          <Button color="red" loading={saving} onClick={() => decline().catch(console.error)}>
            Từ chối
          </Button>
        </Group>
      </Modal>
    </>
  );
}
