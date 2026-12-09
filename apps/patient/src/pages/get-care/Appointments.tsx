// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Badge, Box, Button, Group, Loader, Stack, Text, Title } from '@mantine/core';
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
import type { BookingSettings } from '../../utils/booking';
import {
  acceptProposal,
  cancelBooking,
  canChange,
  declineProposal,
  DEFAULT_BOOKING_SETTINGS,
  formatTimeLeft,
  getBookingSettings,
  getCancelReason,
  getExpiresAt,
  getNotices,
  answerReferral,
  getWaitlist,
  leaveWaitlist,
  getProposals,
  getProposedTimes,
  getRebookQuery,
  getReplacedReference,
  requestReschedule,
} from '../../utils/booking';
import { formatClinicDay, formatClinicTime } from '../../utils/clinicTime';
import { showErrorNotification } from '../../utils/notifications';
import { CancelModal, RescheduleModal } from './ChangeAppointmentModals';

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
  const [waitlist, setWaitlist] = useState<WithId<Task>[]>([]);
  const [error, setError] = useState<unknown>();
  const [cancelling, setCancelling] = useState<WithId<Appointment>>();
  const [rescheduling, setRescheduling] = useState<WithId<Appointment>>();
  const [settings, setSettings] = useState<BookingSettings>(DEFAULT_BOOKING_SETTINGS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getBookingSettings(medplum).then(setSettings).catch(console.error);
  }, [medplum]);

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
        getWaitlist(medplum)
          .then(setWaitlist)
          .catch(() => setWaitlist([])),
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
  // An open request to move a visit is shown on the visit it would replace
  const requests = new Map<string, WithId<Appointment>>();
  for (const a of appointments) {
    const replaced = getReplacedReference(a);
    if (a.status === 'pending' && replaced && appointments.some((b) => `Appointment/${b.id}` === replaced)) {
      requests.set(replaced, a);
    }
  }
  const isOpenRequest = (a: Appointment): boolean => [...requests.values()].includes(a as WithId<Appointment>);
  const upcoming = appointments.filter((a) => isUpcoming(a) && !isOpenRequest(a)).reverse();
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

  async function cancel(reasonCode: string, note: string): Promise<void> {
    if (await run(() => cancelBooking(medplum, cancelling as Appointment, reasonCode, note), 'Đã hủy lịch hẹn')) {
      setCancelling(undefined);
    }
  }

  async function reschedule(start: string): Promise<void> {
    const message = `Đã gửi yêu cầu đổi sang ${formatClinicTime(start)}, ${formatClinicDay(start)}. Bác sĩ sẽ duyệt trong vòng ${settings.confirmTimeoutMinutes} phút.`;
    if (await run(() => requestReschedule(medplum, rescheduling as Appointment, start), message)) {
      setRescheduling(undefined);
    }
  }

  return (
    <Box p="xl">
      <PageBanner
        icon={IconCalendarEvent}
        title="Lịch hẹn của tôi"
        description={`Xem bác sĩ đã xác nhận chưa, đổi hoặc hủy lịch. Lịch đã xác nhận chỉ đổi hoặc hủy được trước giờ khám ít nhất ${settings.changeMinHours} giờ.`}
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
      {upcoming.map((a) => {
        const request = requests.get(`Appointment/${a.id}`);
        const changeable = canChange(a, settings, now);
        return (
          <AppointmentCard
            key={a.id}
            appointment={a}
            now={now}
            request={request}
            changeMinHours={changeable ? undefined : settings.changeMinHours}
            onCancel={changeable ? () => setCancelling(a) : undefined}
            onReschedule={changeable && a.status === 'booked' && !request ? () => setRescheduling(a) : undefined}
            onWithdraw={
              request
                ? () => run(() => cancelBooking(medplum, request), 'Đã rút yêu cầu đổi lịch. Lịch cũ vẫn giữ nguyên.')
                : undefined
            }
            saving={saving}
          />
        );
      })}
      {waitlist.length > 0 && (
        <>
          <Title order={2} mb="md">
            Đang chờ chỗ trống
          </Title>
          <InfoSection>
            <Stack gap="sm">
              {waitlist.map((w) => {
                const referral = w.input?.find((i) => i.type.coding?.[0]?.code === 'referral')?.valueReference;
                if (w.status === 'failed') {
                  return (
                    <Group key={w.id} gap="sm" wrap="nowrap">
                      <IconClockHour4 size={20} />
                      <Text c="dimmed">{w.description}</Text>
                      <Badge color="gray" variant="light">
                        {w.businessStatus?.text ?? 'Quá hạn (chưa khám)'}
                      </Badge>
                      <Text size="sm" c="dimmed">
                        Lý do: {w.statusReason?.text ?? 'Không trống lịch'}
                      </Text>
                    </Group>
                  );
                }
                return (
                  <Stack key={w.id} gap={6}>
                    <Group justify="space-between" wrap="nowrap">
                      <Group gap="sm" wrap="nowrap">
                        <IconClockHour4 size={20} />
                        <Text>{w.description}</Text>
                      </Group>
                      <Button
                        variant="subtle"
                        color="red"
                        radius="xl"
                        loading={saving}
                        onClick={() => run(() => leaveWaitlist(medplum, w), 'Đã rút đăng ký chờ')}
                      >
                        Rút đăng ký
                      </Button>
                    </Group>
                    {referral && (
                      <Alert color="orange" title="Bác sĩ giới thiệu bác sĩ khác">
                        <Text size="sm" mb="xs">
                          Giờ này vẫn kín. Bác sĩ {referral.display} đang trống đúng giờ này. Đồng ý thì lịch hẹn được
                          đặt ngay với bác sĩ {referral.display}; từ chối thì bạn vẫn ở hàng chờ.
                        </Text>
                        <Group gap="xs">
                          <Button
                            size="xs"
                            radius="xl"
                            loading={saving}
                            onClick={() =>
                              run(() => answerReferral(medplum, w, true), `Đã đặt lịch với bác sĩ ${referral.display}`)
                            }
                          >
                            Đồng ý
                          </Button>
                          <Button
                            size="xs"
                            radius="xl"
                            variant="default"
                            loading={saving}
                            onClick={() => run(() => answerReferral(medplum, w, false), 'Bạn vẫn ở trong hàng chờ')}
                          >
                            Từ chối
                          </Button>
                        </Group>
                      </Alert>
                    )}
                  </Stack>
                );
              })}
              <Text size="sm" c="dimmed">
                Nếu có người hủy, hệ thống tự đặt giờ đó cho bạn và gửi thông báo. Bác sĩ vẫn cần xác nhận.
              </Text>
            </Stack>
          </InfoSection>
        </>
      )}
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
      <CancelModal
        appointment={cancelling}
        saving={saving}
        onClose={() => setCancelling(undefined)}
        onCancel={(reasonCode, note) => cancel(reasonCode, note).catch(console.error)}
      />
      <RescheduleModal
        appointment={rescheduling}
        settings={settings}
        saving={saving}
        onClose={() => setRescheduling(undefined)}
        onReschedule={(start) => reschedule(start).catch(console.error)}
      />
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
  /** An open request to move this visit. */
  readonly request?: Appointment;
  /** Set when the visit is too close to change: the patient must call the clinic. */
  readonly changeMinHours?: number;
  readonly saving?: boolean;
  readonly onCancel?: () => void;
  readonly onReschedule?: () => void;
  readonly onWithdraw?: () => void;
}

function AppointmentCard(props: AppointmentCardProps): JSX.Element {
  const { appointment, now, request, changeMinHours, saving, onCancel, onReschedule, onWithdraw } = props;
  const status = statuses[appointment.status];
  const serviceType = appointment.serviceType?.[0];
  const service =
    (serviceType && getExtension(serviceType, ServiceTypeReferenceURI)?.valueReference?.display) ?? serviceType?.text;
  const doctor = appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor?.display;
  const reason = appointment.reasonCode?.[0]?.text;
  const expiresAt = getExpiresAt(appointment);
  const cancelReason = getCancelReason(appointment);
  const isRequest = !!getReplacedReference(appointment);
  const expired = !isRequest && appointment.cancelationReason?.coding?.some((c) => c.code === 'expired');
  const requestDeadline = request && getExpiresAt(request);
  return (
    <InfoSection>
      <Group justify="space-between">
        <div>
          <Text fz="1.25rem" fw={700}>
            {isRequest && 'Yêu cầu đổi lịch sang '}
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
          {request && (
            <Text fz="0.875rem" c="orange.8">
              Đang chờ bác sĩ duyệt đổi sang {formatClinicTime(request.start)}, {formatClinicDay(request.start)}
              {requestDeadline && ` (${formatTimeLeft(requestDeadline.getTime() - now)})`}. Lịch cũ vẫn giữ nguyên nếu
              bác sĩ không đồng ý.
            </Text>
          )}
          {changeMinHours !== undefined && appointment.status === 'booked' && (
            <Text fz="0.875rem" c="dimmed">
              Đã quá hạn đổi hoặc hủy (trước giờ khám {changeMinHours} giờ). Vui lòng liên hệ phòng khám nếu cần.
            </Text>
          )}
        </div>
        <Group>
          <Badge size="lg" color={status?.color ?? 'gray'}>
            {status?.label ?? appointment.status}
          </Badge>
          {onReschedule && (
            <Button variant="light" onClick={onReschedule}>
              Đổi lịch
            </Button>
          )}
          {onWithdraw && (
            <Button variant="light" color="gray" loading={saving} onClick={onWithdraw}>
              Rút yêu cầu đổi lịch
            </Button>
          )}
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
