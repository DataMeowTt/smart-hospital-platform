// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Box, Button, Loader, Select, Text, Textarea, Title, UnstyledButton } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import type { WithId } from '@medplum/core';
import { getReferenceString, normalizeErrorString, serviceTypeIncludesService } from '@medplum/core';
import type { Appointment, Bundle, HealthcareService, Schedule } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconCalendarPlus, IconCircleCheck } from '@tabler/icons-react';
import cx from 'clsx';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PageBanner } from '../../components/PageBanner';
import type { BookingSettings } from '../../utils/booking';
import { getBookingSettings } from '../../utils/booking';
import { formatClinicDay, formatClinicTime } from '../../utils/clinicTime';
import { showErrorNotification } from '../../utils/notifications';
import { getPrimaryDoctorStatus } from '../../utils/primaryDoctor';
import classes from './BookAppointment.module.css';

const DAYS_AHEAD = 14;

interface Options {
  readonly services: WithId<HealthcareService>[];
  readonly schedules: WithId<Schedule>[];
  readonly primaryDoctor?: string;
  readonly settings: BookingSettings;
}

export function BookAppointment(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [options, setOptions] = useState<Options>();
  const [error, setError] = useState<unknown>();
  const [service, setService] = useState<WithId<HealthcareService>>();
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [times, setTimes] = useState<string[]>();
  const [timesKey, setTimesKey] = useState(0);
  const [day, setDay] = useState<string>();
  const [time, setTime] = useState<string>();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      medplum.searchResources('HealthcareService', 'active:not=false&_sort=name&_count=100'),
      medplum.searchResources('Schedule', 'active:not=false&_count=1000'),
      getPrimaryDoctorStatus(medplum),
      getBookingSettings(medplum),
    ])
      .then(([services, schedules, status, settings]) => {
        const primaryDoctor = status.doctor?.reference;
        // "Đặt lại" links name the doctor and service of a cancelled booking
        const doctor = searchParams.get('doctor') ?? primaryDoctor;
        setOptions({ services, schedules, primaryDoctor, settings });
        setService(services.find((s) => s.id === searchParams.get('service')));
        setScheduleId(schedules.find((s) => s.actor[0].reference === doctor)?.id ?? null);
      })
      .catch(setError);
  }, [medplum, searchParams]);

  useEffect(() => {
    setTimes(undefined);
    setDay(undefined);
    setTime(undefined);
    if (!service || !scheduleId || !options) {
      return undefined;
    }
    let active = true;
    // Times closer than the minimum lead time cannot be booked
    const now = Date.now() + options.settings.minLeadMinutes * 60 * 1000;
    const url = medplum.fhirUrl('Appointment', '$find');
    url.searchParams.set('start', new Date(now).toISOString());
    url.searchParams.set('end', new Date(now + DAYS_AHEAD * 24 * 3600 * 1000).toISOString());
    url.searchParams.set('service-type-reference', getReferenceString(service));
    url.searchParams.set('schedule', `Schedule/${scheduleId}`);
    url.searchParams.set('_count', '1000');
    medplum
      .get<Bundle<Appointment>>(url, { cache: 'reload' })
      .then((bundle) => {
        if (active) {
          const found = bundle.entry?.map((e) => e.resource?.start as string) ?? [];
          setTimes(found);
          setDay(found.length > 0 ? formatClinicDay(found[0]) : undefined);
        }
      })
      .catch((err) => {
        if (active) {
          setTimes([]);
          showErrorNotification(err);
        }
      });
    return () => {
      active = false;
    };
  }, [medplum, service, scheduleId, timesKey, options]);

  async function book(): Promise<void> {
    setSaving(true);
    try {
      await medplum.post('booking', { scheduleId, serviceId: service?.id, start: time, reason });
      medplum.invalidateSearches('Appointment');
      showNotification({
        icon: <IconCircleCheck />,
        title: 'Đã gửi yêu cầu đặt lịch',
        message: `Giờ này đã được giữ cho bạn. Bác sĩ sẽ xác nhận trong vòng ${options?.settings.confirmTimeoutMinutes} phút.`,
      });
      navigate('/get-care/appointments')?.catch(console.error);
      window.scrollTo(0, 0);
    } catch (err) {
      showErrorNotification(err);
      // The time may have just been taken
      setTimesKey((key) => key + 1);
    } finally {
      setSaving(false);
    }
  }

  if (!options) {
    return (
      <Box p="xl">
        {error ? (
          <Alert color="red" title="Không tải được lịch khám">
            {normalizeErrorString(error)}
          </Alert>
        ) : (
          <Loader />
        )}
      </Box>
    );
  }

  const doctors = options.schedules
    .filter((s) => !service || serviceTypeIncludesService(s.serviceType, service))
    .map((s) => ({
      value: s.id,
      label:
        s.actor[0].reference === options.primaryDoctor
          ? `${s.actor[0].display} (bác sĩ chính)`
          : (s.actor[0].display ?? ''),
    }));
  const doctor = options.schedules.find((s) => s.id === scheduleId)?.actor[0].display;
  const days = Array.from(new Set(times?.map(formatClinicDay)));

  return (
    <Box p="xl">
      <PageBanner
        icon={IconCalendarPlus}
        title="Đặt lịch khám"
        description={`Chọn giờ trống trong ${DAYS_AHEAD} ngày tới, trước giờ khám ít nhất ${options.settings.minLeadMinutes} phút. Bác sĩ sẽ xác nhận lịch của bạn.`}
      />
      {options.services.length === 0 ? (
        <Text>Phòng khám chưa mở lịch. Vui lòng quay lại sau.</Text>
      ) : (
        <form
          className={classes.form}
          onSubmit={(e) => {
            e.preventDefault();
            book().catch(console.error);
          }}
        >
          <section>
            <Title order={2} className={classes.heading}>
              Bạn cần khám gì?
            </Title>
            <div className={classes.services}>
              {options.services.map((s) => (
                <UnstyledButton
                  key={s.id}
                  className={cx(classes.service, s.id === service?.id && classes.selected)}
                  aria-pressed={s.id === service?.id}
                  onClick={() => setService(s)}
                >
                  <span className={classes.serviceName}>{s.name}</span>
                  <span>{s.comment}</span>
                </UnstyledButton>
              ))}
            </div>
          </section>
          <section>
            <Title order={2} className={classes.heading}>
              Bác sĩ
            </Title>
            <Select
              aria-label="Bác sĩ"
              placeholder="Chọn bác sĩ"
              size="lg"
              radius="xl"
              maw={480}
              searchable
              allowDeselect={false}
              nothingFoundMessage="Không tìm thấy bác sĩ phù hợp"
              data={doctors}
              value={scheduleId}
              onChange={setScheduleId}
            />
          </section>
          {service && scheduleId && (
            <section>
              <Title order={2} className={classes.heading}>
                Ngày và giờ
              </Title>
              {!times && <Loader />}
              {times?.length === 0 && <Text>Bác sĩ này không còn giờ trống. Vui lòng chọn bác sĩ khác.</Text>}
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
                {times
                  ?.filter((t) => formatClinicDay(t) === day)
                  .map((t) => (
                    <UnstyledButton
                      key={t}
                      className={cx(classes.chip, t === time && classes.selected)}
                      aria-pressed={t === time}
                      onClick={() => setTime(t)}
                    >
                      {formatClinicTime(t)}
                    </UnstyledButton>
                  ))}
              </div>
            </section>
          )}
          {time && (
            <section>
              <Title order={2} className={classes.heading}>
                Lý do khám
              </Title>
              <Textarea
                aria-label="Lý do khám"
                placeholder="Ví dụ: đau đầu ba ngày nay"
                size="md"
                radius="lg"
                required
                autosize
                minRows={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.currentTarget.value)}
              />
              <div className={classes.summary}>
                <span>
                  <b>{service?.name}</b> với bác sĩ <b>{doctor}</b>
                  <br />
                  {formatClinicTime(time)}, {day}
                  <br />
                  <Text component="span" size="sm" c="dimmed">
                    Nếu bác sĩ chưa xác nhận trong {options.settings.confirmTimeoutMinutes} phút, lịch sẽ tự hủy để
                    nhường giờ cho người khác.
                  </Text>
                </span>
                <Button type="submit" size="lg" color="yellow.4" c="#0b3b36" loading={saving} disabled={!reason.trim()}>
                  Gửi yêu cầu
                </Button>
              </div>
            </section>
          )}
        </form>
      )}
    </Box>
  );
}
