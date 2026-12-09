// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Button, Group, Modal, Paper, Radio, Stack, Text } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import type { WithId } from '@medplum/core';
import { formatDateTime, normalizeErrorString } from '@medplum/core';
import type { Appointment, Practitioner, Reference, Task } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconArrowForwardUp, IconUsersGroup } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';

interface ReferralOption {
  readonly scheduleId: string;
  readonly doctor: Reference<Practitioner>;
}

function getInput(task: Task, code: string): NonNullable<Task['input']>[number] | undefined {
  return task.input?.find((i) => i.type.coding?.[0]?.code === code);
}

/**
 * The patients waiting for an appointment's time, so the doctor can refer one to another doctor
 * who is free then. The patient accepts or declines in the patient app.
 * @param props - The appointment.
 * @param props.appointment - The appointment whose time patients wait for.
 * @returns The queue, or nothing if no one waits.
 */
export function WaitlistQueue({ appointment }: { readonly appointment: Appointment }): JSX.Element | null {
  const medplum = useMedplum();
  const [queue, setQueue] = useState<WithId<Task>[]>();
  const [referring, setReferring] = useState<WithId<Task>>();
  const start = appointment.start ? new Date(appointment.start).toISOString() : undefined;
  const doctor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.reference;

  const load = useCallback(() => {
    if (!start || !doctor) {
      return;
    }
    medplum
      .get<WithId<Task>[]>(medplum.getBaseUrl() + `booking/waitlist/queue?doctor=${doctor}`, { cache: 'no-cache' })
      .then((tasks) => setQueue(tasks.filter((t) => getInput(t, 'start')?.valueDateTime === start)))
      .catch(() => setQueue([]));
  }, [medplum, start, doctor]);
  useEffect(load, [load]);

  if (!queue?.length) {
    return null;
  }
  return (
    <Stack gap="xs">
      <Group gap="xs">
        <IconUsersGroup size={18} />
        <Text fw={700}>Đang xếp hàng chờ giờ này ({queue.length})</Text>
      </Group>
      {queue.map((task, index) => {
        const referral = getInput(task, 'referral')?.valueReference;
        return (
          <Paper key={task.id} withBorder p="sm" radius="md">
            <Stack gap="xs">
              <div>
                <Text fw={600}>
                  {index + 1}. {task.for?.display ?? 'Bệnh nhân'}
                </Text>
                <Text size="xs" c="dimmed">
                  Đăng ký lúc {formatDateTime(task.authoredOn)}
                </Text>
                {getInput(task, 'reason')?.valueString && (
                  <Text size="sm">Lý do: {getInput(task, 'reason')?.valueString}</Text>
                )}
                {referral && (
                  <Badge mt={4} color="orange" variant="light">
                    Đã giới thiệu BS {referral.display}, chờ bệnh nhân trả lời
                  </Badge>
                )}
              </div>
              <Button
                size="xs"
                variant="light"
                style={{ alignSelf: 'flex-start' }}
                leftSection={<IconArrowForwardUp size={14} />}
                onClick={() => setReferring(task)}
              >
                {referral ? 'Giới thiệu lại' : 'Giới thiệu bác sĩ khác'}
              </Button>
            </Stack>
          </Paper>
        );
      })}
      {referring && (
        <ReferModal
          task={referring}
          onClose={() => setReferring(undefined)}
          onDone={() => {
            setReferring(undefined);
            load();
          }}
        />
      )}
    </Stack>
  );
}

function ReferModal(props: {
  readonly task: WithId<Task>;
  readonly onClose: () => void;
  readonly onDone: () => void;
}): JSX.Element {
  const medplum = useMedplum();
  const [options, setOptions] = useState<ReferralOption[]>();
  const [chosen, setChosen] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    medplum
      .get<ReferralOption[]>(medplum.getBaseUrl() + `booking/waitlist/${props.task.id}/referrals`, {
        cache: 'no-cache',
      })
      .then(setOptions)
      .catch((err) => {
        setOptions([]);
        showNotification({ color: 'red', message: normalizeErrorString(err) });
      });
  }, [medplum, props.task.id]);

  async function refer(): Promise<void> {
    setSaving(true);
    try {
      await medplum.post(medplum.getBaseUrl() + `booking/waitlist/${props.task.id}/refer`, { scheduleId: chosen });
      showNotification({ color: 'green', message: 'Đã gửi lời giới thiệu cho bệnh nhân' });
      props.onDone();
    } catch (err) {
      showNotification({ color: 'red', message: normalizeErrorString(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      opened
      onClose={props.onClose}
      title={`Giới thiệu ${props.task.for?.display ?? 'bệnh nhân'} sang bác sĩ khác`}
    >
      <Stack>
        <Text size="sm" c="dimmed">
          Các bác sĩ còn trống đúng giờ này. Bệnh nhân sẽ nhận thông báo; đồng ý thì lịch tự chuyển sang bác sĩ đó, từ
          chối hoặc không trả lời thì vẫn ở hàng chờ.
        </Text>
        {options === undefined && <Text size="sm">Đang tìm bác sĩ trống…</Text>}
        {options?.length === 0 && <Text size="sm">Không có bác sĩ nào trống giờ này.</Text>}
        {!!options?.length && (
          <Radio.Group value={chosen} onChange={setChosen}>
            <Stack gap="xs">
              {options.map((o) => (
                <Radio key={o.scheduleId} value={o.scheduleId} label={`BS ${o.doctor.display ?? o.doctor.reference}`} />
              ))}
            </Stack>
          </Radio.Group>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={props.onClose}>
            Đóng
          </Button>
          <Button disabled={!chosen} loading={saving} onClick={refer}>
            Gửi giới thiệu
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
