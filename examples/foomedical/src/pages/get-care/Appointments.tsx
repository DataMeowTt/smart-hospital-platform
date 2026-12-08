// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Badge, Box, Button, Group, Loader, Modal, Text, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import type { WithId } from '@medplum/core';
import { getExtension, getReferenceString, normalizeErrorString, ServiceTypeReferenceURI } from '@medplum/core';
import type { Appointment, Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconCalendarEvent, IconCircleCheck } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { PageBanner } from '../../components/PageBanner';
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

export function Appointments(): JSX.Element {
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  const [loadedAt] = useState(() => Date.now());
  const [appointments, setAppointments] = useState<WithId<Appointment>[]>();
  const [error, setError] = useState<unknown>();
  const [cancelling, setCancelling] = useState<WithId<Appointment>>();
  const [saving, setSaving] = useState(false);

  const loadAppointments = useCallback(
    () =>
      medplum
        .searchResources('Appointment', `patient=${getReferenceString(patient)}&_sort=-date&_count=100`, {
          // The doctor may have confirmed since the last visit
          cache: 'reload',
        })
        .then(setAppointments)
        .catch(setError),
    [medplum, patient]
  );

  useEffect(() => {
    loadAppointments().catch(console.error);
  }, [loadAppointments]);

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

  async function cancel(): Promise<void> {
    setSaving(true);
    try {
      await medplum.post(`booking/${cancelling?.id}/cancel`, {});
      setCancelling(undefined);
      showNotification({ icon: <IconCircleCheck />, title: 'Thành công', message: 'Đã hủy lịch hẹn' });
      await loadAppointments();
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setSaving(false);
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
      <Title order={2} mb="md">
        Sắp tới
      </Title>
      {upcoming.length === 0 && <Text mb="xl">Bạn chưa có lịch hẹn nào sắp tới.</Text>}
      {upcoming.map((a) => (
        <AppointmentCard key={a.id} appointment={a} onCancel={() => setCancelling(a)} />
      ))}
      {past.length > 0 && (
        <>
          <Title order={2} mb="md">
            Đã qua hoặc đã hủy
          </Title>
          {past.map((a) => (
            <AppointmentCard key={a.id} appointment={a} />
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

interface AppointmentCardProps {
  readonly appointment: Appointment;
  readonly onCancel?: () => void;
}

function AppointmentCard({ appointment, onCancel }: AppointmentCardProps): JSX.Element {
  const status = statuses[appointment.status];
  const serviceType = appointment.serviceType?.[0];
  const service =
    (serviceType && getExtension(serviceType, ServiceTypeReferenceURI)?.valueReference?.display) ?? serviceType?.text;
  const doctor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.display;
  const reason = appointment.reasonCode?.[0]?.text;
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
        </Group>
      </Group>
    </InfoSection>
  );
}
