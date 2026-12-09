// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Box, Button, Loader, Select, Text, Textarea, Title, UnstyledButton } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import type { WithId } from '@medplum/core';
import { getReferenceString, normalizeErrorString, serviceTypeIncludesService } from '@medplum/core';
import type { HealthcareService, Schedule } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconCalendarPlus, IconCircleCheck } from '@tabler/icons-react';
import cx from 'clsx';
import type { JSX } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PageBanner } from '../../components/PageBanner';
import type { BookingSettings } from '../../utils/booking';
import { DAYS_AHEAD, findFreeTimes, getBookingSettings, getTakenTimes, joinWaitlist } from '../../utils/booking';
import { useEarliestBookable } from '../../utils/useEarliestBookable';
import { formatClinicDay, formatClinicTime } from '../../utils/clinicTime';
import { showErrorNotification } from '../../utils/notifications';
import { getPrimaryDoctorStatus } from '../../utils/primaryDoctor';
import { AvailabilityByDay } from './AvailabilityByDay';
import classes from './BookAppointment.module.css';

interface Options {
  readonly services: WithId<HealthcareService>[];
  readonly schedules: WithId<Schedule>[];
  readonly primaryDoctor?: string;
  readonly settings: BookingSettings;
  /**
   * Patients without a primary doctor pick a day and time first, then one of the doctors free then.
   * Others, and "Đặt lại" links, pick the doctor first.
   */
  readonly byDay: boolean;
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
  // Times other patients have taken, which the patient can wait for
  const [taken, setTaken] = useState<string[]>([]);
  // Whether the chosen time is a taken one, to wait for
  const [waiting, setWaiting] = useState(false);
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
        setOptions({ services, schedules, primaryDoctor, settings, byDay: !doctor });
        setService(services.find((s) => s.id === searchParams.get('service')));
        setScheduleId(schedules.find((s) => s.actor[0].reference === doctor)?.id ?? null);
      })
      .catch(setError);
  }, [medplum, searchParams]);

  useEffect(() => {
    // By day, AvailabilityByDay finds the times and sets the doctor and time together
    if (options?.byDay) {
      return undefined;
    }
    setTimes(undefined);
    setTaken([]);
    setDay(undefined);
    setTime(undefined);
    setWaiting(false);
    if (!service || !scheduleId || !options) {
      return undefined;
    }
    let active = true;
    Promise.all([
      findFreeTimes(medplum, `Schedule/${scheduleId}`, getReferenceString(service), options.settings),
      // The waiting list is an extra: booking still works without it
      getTakenTimes(medplum, scheduleId).catch(() => []),
    ])
      .then(([found, full]) => {
        if (active) {
          setTimes(found);
          setTaken(full.filter((t) => !found.includes(t)));
          const first = [...found, ...full].sort()[0];
          setDay(first ? formatClinicDay(first) : undefined);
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
      if (waiting) {
        await joinWaitlist(medplum, {
          scheduleId: scheduleId as string,
          serviceId: service?.id as string,
          start: time as string,
          reason,
        });
        showNotification({
          icon: <IconCircleCheck />,
          title: 'Đã đăng ký chờ',
          message: 'Nếu có người hủy giờ này, chúng tôi sẽ tự đặt cho bạn và gửi thông báo.',
        });
        navigate('/get-care/appointments')?.catch(console.error);
        window.scrollTo(0, 0);
        return;
      }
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

  const offering = useMemo(
    () => options?.schedules.filter((s) => !service || serviceTypeIncludesService(s.serviceType, service)) ?? [],
    [options, service]
  );

  const earliest = useEarliestBookable(options?.settings.minLeadMinutes);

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

  // Times drop out once they are too close to book, if the page stays open
  const shownTimes = times?.filter((t) => new Date(t).getTime() >= earliest);
  const shownTaken = taken.filter((t) => new Date(t).getTime() >= earliest);
  const chosen = time && new Date(time).getTime() >= earliest ? time : undefined;
  const doctors = offering.map((s) => ({
    value: s.id,
    label:
      s.actor[0].reference === options.primaryDoctor
        ? `${s.actor[0].display} (bác sĩ chính)`
        : (s.actor[0].display ?? ''),
  }));
  const doctor = options.schedules.find((s) => s.id === scheduleId)?.actor[0].display;
  const days = Array.from(new Set([...(shownTimes ?? []), ...(times ? shownTaken : [])].sort().map(formatClinicDay)));

  return (
    <Box p="xl">
      <PageBanner
        icon={IconCalendarPlus}
        title="Đặt lịch khám"
        description={
          options.byDay
            ? `Chọn ngày và giờ trống trong ${DAYS_AHEAD} ngày tới, rồi chọn một bác sĩ còn trống giờ đó. Bác sĩ sẽ xác nhận lịch của bạn.`
            : `Chọn giờ trống trong ${DAYS_AHEAD} ngày tới, trước giờ khám ít nhất ${options.settings.minLeadMinutes} phút. Bác sĩ sẽ xác nhận lịch của bạn.`
        }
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
          {options.byDay && service && (
            <AvailabilityByDay
              service={service}
              schedules={offering}
              settings={options.settings}
              reloadKey={timesKey}
              scheduleId={scheduleId}
              time={chosen}
              onSelect={(id, t) => {
                setScheduleId(id);
                setTime(t);
              }}
            />
          )}
          {!options.byDay && (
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
          )}
          {!options.byDay && service && scheduleId && (
            <section>
              <Title order={2} className={classes.heading}>
                Ngày và giờ
              </Title>
              {!times && <Loader />}
              {times?.length === 0 && (
                <Text>
                  Bác sĩ này không còn giờ trống.{' '}
                  {shownTaken.length > 0
                    ? 'Bạn có thể đăng ký chờ một giờ đã kín bên dưới, hoặc chọn bác sĩ khác.'
                    : 'Vui lòng chọn bác sĩ khác.'}
                </Text>
              )}
              <div className={classes.chips}>
                {days.map((d) => (
                  <UnstyledButton
                    key={d}
                    className={cx(classes.chip, d === day && classes.selected)}
                    aria-pressed={d === day}
                    onClick={() => {
                      setDay(d);
                      setTime(undefined);
                      setWaiting(false);
                    }}
                  >
                    {d.replace(/\/\d{4}$/, '')}
                  </UnstyledButton>
                ))}
              </div>
              <div className={classes.times}>
                {shownTimes
                  ?.filter((t) => formatClinicDay(t) === day)
                  .map((t) => (
                    <UnstyledButton
                      key={t}
                      className={cx(classes.chip, t === chosen && !waiting && classes.selected)}
                      aria-pressed={t === chosen && !waiting}
                      onClick={() => {
                        setTime(t);
                        setWaiting(false);
                      }}
                    >
                      {formatClinicTime(t)}
                    </UnstyledButton>
                  ))}
              </div>
              {shownTaken.some((t) => formatClinicDay(t) === day) && (
                <>
                  <Text mt="lg" c="dimmed">
                    Giờ đã kín: đăng ký chờ, nếu có người hủy hệ thống sẽ tự đặt cho bạn.
                  </Text>
                  <div className={classes.times}>
                    {shownTaken
                      .filter((t) => formatClinicDay(t) === day)
                      .map((t) => (
                        <UnstyledButton
                          key={t}
                          className={cx(classes.chip, classes.full, t === chosen && waiting && classes.selected)}
                          aria-pressed={t === chosen && waiting}
                          onClick={() => {
                            setTime(t);
                            setWaiting(true);
                          }}
                        >
                          {formatClinicTime(t)} · Đã kín
                        </UnstyledButton>
                      ))}
                  </div>
                </>
              )}
            </section>
          )}
          {chosen && (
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
                  {formatClinicTime(chosen)}, {formatClinicDay(chosen)}
                  <br />
                  <Text component="span" size="sm" c="dimmed">
                    {waiting
                      ? 'Giờ này đã kín. Nếu có người hủy, hệ thống sẽ tự đặt cho bạn và gửi thông báo; bác sĩ vẫn cần xác nhận.'
                      : `Nếu bác sĩ chưa xác nhận trong ${options.settings.confirmTimeoutMinutes} phút, lịch sẽ tự hủy để nhường giờ cho người khác.`}
                  </Text>
                </span>
                <Button type="submit" size="lg" color="yellow.4" c="#0b3b36" loading={saving} disabled={!reason.trim()}>
                  {waiting ? 'Đăng ký chờ' : 'Gửi yêu cầu'}
                </Button>
              </div>
            </section>
          )}
        </form>
      )}
    </Box>
  );
}
