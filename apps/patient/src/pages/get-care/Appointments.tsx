// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Badge, Box, Button, Group, Loader, Modal, Stack, Text, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import type { WithId } from '@medplum/core';
import { getExtension, getReferenceString, normalizeErrorString, ServiceTypeReferenceURI } from '@medplum/core';
import type { Appointment, Communication, Patient, Task } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconBell, IconCalendarEvent, IconCircleCheck, IconClockHour4 } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { PageBanner } from '../../components/PageBanner';
import {
  acceptProposal,
  declineProposal,
  formatTimeLeft,
  getCancelReason,
  getExpiresAt,
  getNotices,
  getProposals,
  getProposedTimes,
  getRebookQuery,
} from '../../utils/booking';
import { formatClinicDay, formatClinicTime } from '../../utils/clinicTime';
import { showErrorNotification } from '../../utils/notifications';

const statuses: Partial<Record<Appointment['status'], { label: string; color: string }>> = {
  pending: { label: 'Chờ xác nhận', color: 'orange' },
  booked: { label: 'Đã xác nhận', color: 'teal' },
  arrived: { label: 'Đã đến', color: 'teal' },
  'checked-in': { label: 'Đã đến', color: 'teal' },
  fulfilled: { label: 'Đã khám', color: 'teal' },
  cancelled: { label: 'Đã hủy', color: 'gray' },
  noshow: { label: 'Vắng mặt', color: 'red' },
};

const MAX_NOTICES = 5;

export function Appointments(): JSX.Element {
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  const [now, setNow] = useState(() => Date.now());
  const [loadedAt] = useState(() => Date.now());
  const [appointments, setAppointments] = useState<WithId<Appointment>[]>();
  const [proposals, setProposals] = useState<WithId<Task>[]>([]);
  const [notices, setNotices] = useState<Communication[]>([]);
  const [error, setError] = useState<unknown>();
  const [cancelling, setCancelling] = useState<WithId<Appointment>>();
  const [saving, setSaving] = useState(false);

  const loadAppointments = useCallback(
    () =>
      Promise.all([
        medplum
          .searchResources('Appointment', `patient=${getReferenceString(patient)}&_sort=-date&_count=100`, {
            // The doctor may have confirmed since the last visit
            cache: 'reload',
          })
          .then(setAppointments)
          .catch(setError),
        // Proposals and notices are extras: the page still works without them
        getProposals(medplum)
          .then(setProposals)
          .catch(() => setProposals([])),
        getNotices(medplum)
          .then(setNotices)
          .catch(() => setNotices([])),
      ]),
    [medplum, patient]
  );

  useEffect(() => {
    loadAppointments().catch(console.error);
  }, [loadAppointments]);

  // Keeps the time left on pending bookings and proposals current
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!appointments) {
    return (
      <Box p="xl">
        {error ? (
          <Alert color="red" title="Không tải được lịch hẹn">
            {normalizeErrorString(error)}
          </Alert>
        ) : (
          <Loader />
        )}
      </Box>
    );
  }

  const isUpcoming = (a: Appointment): boolean =>
    (a.status === 'pending' || a.status === 'booked') && new Date(a.start as string).getTime() > loadedAt;
  const upcoming = appointments.filter(isUpcoming).reverse();
  const past = appointments.filter((a) => !isUpcoming(a));
  const openProposals = proposals.filter((p) => new Date(p.restriction?.period?.end ?? 0).getTime() > now);

  async function run(action: () => Promise<unknown>, message: string): Promise<boolean> {
    setSaving(true);
    try {
      await action();
      showNotification({ icon: <IconCircleCheck />, title: 'Thành công', message });
      medplum.invalidateSearches('Appointment');
      await loadAppointments();
      return true;
    } catch (err) {
      showErrorNotification(err);
      // A proposed time may have just been taken
      await loadAppointments();
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function cancel(): Promise<void> {
    if (await run(() => medplum.post(`booking/${cancelling?.id}/cancel`, {}), 'Đã hủy lịch hẹn')) {
      setCancelling(undefined);
    }
  }

  return (
    <Box p="xl">
      <PageBanner
        icon={IconCalendarEvent}
        title="Lịch hẹn của tôi"
        description="Xem bác sĩ đã xác nhận chưa, hoặc hủy lịch bạn không đến được."
      >
        <Button component={Link} to="/get-care" variant="white" c="var(--brand-deep)">
          Đặt lịch mới
        </Button>
      </PageBanner>
      {openProposals.length > 0 && (
        <>
          <Title order={2} mb="md">
            Bác sĩ đề xuất giờ khác
          </Title>
          {openProposals.map((p) => (
            <ProposalCard
              key={p.id}
              proposal={p}
              now={now}
              saving={saving}
              onAccept={(start) =>
                run(() => acceptProposal(medplum, p, start), `Đã đặt lịch lúc ${formatClinicTime(start)}`)
              }
              onDecline={() => run(() => declineProposal(medplum, p), 'Đã từ chối đề xuất')}
            />
          ))}
        </>
      )}
      <Title order={2} mb="md">
        Sắp tới
      </Title>
      {upcoming.length === 0 && <Text mb="xl">Bạn chưa có lịch hẹn nào sắp tới.</Text>}
      {upcoming.map((a) => (
        <AppointmentCard key={a.id} appointment={a} now={now} onCancel={() => setCancelling(a)} />
      ))}
      {notices.length > 0 && (
        <>
          <Title order={2} mb="md">
            Thông báo
          </Title>
          <InfoSection>
            <Stack gap="sm">
              {notices.slice(0, MAX_NOTICES).map((n) => (
                <Group key={n.id} gap="sm" wrap="nowrap" align="flex-start">
                  <IconBell size={20} />
                  <div>
                    <Text fw={700}>{n.category?.[0]?.text}</Text>
                    <Text>{n.payload?.[0]?.contentString}</Text>
                  </div>
                </Group>
              ))}
            </Stack>
          </InfoSection>
        </>
      )}
      {past.length > 0 && (
        <>
          <Title order={2} mb="md">
            Đã qua hoặc đã hủy
          </Title>
          {past.map((a) => (
            <AppointmentCard key={a.id} appointment={a} now={now} />
          ))}
        </>
      )}
      <Modal opened={!!cancelling} onClose={() => setCancelling(undefined)} title="Hủy lịch hẹn?" radius="lg" centered>
        <Text mb="lg">
          Lịch hẹn lúc {formatClinicTime(cancelling?.start)}, {formatClinicDay(cancelling?.start)} sẽ bị hủy và giờ này
          được nhường cho người khác.
        </Text>
        <Group justify="flex-end">
          <Button radius="xl" variant="default" onClick={() => setCancelling(undefined)}>
            Giữ lịch
          </Button>
          <Button radius="xl" color="red" loading={saving} onClick={cancel}>
            Hủy lịch
          </Button>
        </Group>
      </Modal>
    </Box>
  );
}

interface ProposalCardProps {
  readonly proposal: Task;
  readonly now: number;
  readonly saving: boolean;
  readonly onAccept: (start: string) => Promise<boolean>;
  readonly onDecline: () => Promise<boolean>;
}

function ProposalCard({ proposal, now, saving, onAccept, onDecline }: ProposalCardProps): JSX.Element {
  const deadline = new Date(proposal.restriction?.period?.end ?? 0).getTime();
  const times = getProposedTimes(proposal).filter((t) => new Date(t).getTime() > now);
  return (
    <InfoSection>
      <Stack gap="sm">
        <Group justify="space-between">
          <Text fz="1.125rem" fw={700}>
            Chọn một giờ khám mới
          </Text>
          <Badge size="lg" color="orange" leftSection={<IconClockHour4 size={14} />}>
            {formatTimeLeft(deadline - now)}
          </Badge>
        </Group>
        {proposal.reasonCode?.text && <Text c="dimmed">Lý do: {proposal.reasonCode.text}</Text>}
        <Group>
          {times.map((t) => (
            <Button key={t} radius="xl" loading={saving} onClick={() => onAccept(t)}>
              {formatClinicTime(t)}, {formatClinicDay(t)}
            </Button>
          ))}
          <Button radius="xl" variant="default" disabled={saving} onClick={onDecline}>
            Không chọn giờ nào
          </Button>
        </Group>
      </Stack>
    </InfoSection>
  );
}

interface AppointmentCardProps {
  readonly appointment: Appointment;
  readonly now: number;
  readonly onCancel?: () => void;
}

function AppointmentCard({ appointment, now, onCancel }: AppointmentCardProps): JSX.Element {
  const status = statuses[appointment.status];
  const serviceType = appointment.serviceType?.[0];
  const service =
    (serviceType && getExtension(serviceType, ServiceTypeReferenceURI)?.valueReference?.display) ?? serviceType?.text;
  const doctor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.display;
  const reason = appointment.reasonCode?.[0]?.text;
  const expiresAt = getExpiresAt(appointment);
  const cancelReason = getCancelReason(appointment);
  const expired = appointment.cancelationReason?.coding?.some((c) => c.code === 'expired');
  return (
    <InfoSection>
      <Group justify="space-between">
        <div>
          <Text fz="1.25rem" fw={700}>
            {formatClinicTime(appointment.start)}, {formatClinicDay(appointment.start)}
          </Text>
          <Text fz="1rem">{[service, doctor && `bác sĩ ${doctor}`].filter(Boolean).join(', ')}</Text>
          {reason && (
            <Text fz="1rem" c="dimmed">
              Lý do: {reason}
            </Text>
          )}
          {expiresAt && (
            <Text fz="0.875rem" c="orange.8">
              Bác sĩ cần xác nhận trước {formatClinicTime(expiresAt.toISOString())} (
              {formatTimeLeft(expiresAt.getTime() - now)}), nếu không lịch sẽ tự hủy.
            </Text>
          )}
          {cancelReason && (
            <Text fz="0.875rem" c="dimmed">
              {cancelReason}
            </Text>
          )}
        </div>
        <Group>
          <Badge size="lg" color={status?.color ?? 'gray'}>
            {status?.label ?? appointment.status}
          </Badge>
          {onCancel && (
            <Button variant="light" color="red" onClick={onCancel}>
              Hủy lịch
            </Button>
          )}
          {expired && (
            <Button component={Link} to={`/get-care?${getRebookQuery(appointment)}`} variant="light">
              Đặt lại
            </Button>
          )}
        </Group>
      </Group>
    </InfoSection>
  );
}
