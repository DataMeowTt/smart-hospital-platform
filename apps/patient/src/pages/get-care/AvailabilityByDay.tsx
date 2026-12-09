// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Loader, Text, Title, UnstyledButton } from '@mantine/core';
import type { WithId } from '@medplum/core';
import { getReferenceString } from '@medplum/core';
import type { HealthcareService, Schedule } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import cx from 'clsx';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import type { BookingSettings } from '../../utils/booking';
import { DAYS_AHEAD, findFreeTimes } from '../../utils/booking';
import { useEarliestBookable } from '../../utils/useEarliestBookable';
import { formatClinicDay, formatClinicShortDay, formatClinicTime, getClinicWeekday } from '../../utils/clinicTime';
import { showErrorNotification } from '../../utils/notifications';
import classes from './BookAppointment.module.css';

const DAY_MS = 24 * 3600 * 1000;
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface AvailabilityByDayProps {
  readonly service: WithId<HealthcareService>;
  /** The schedules of the doctors who offer the service. */
  readonly schedules: WithId<Schedule>[];
  readonly settings: BookingSettings;
  /** Changing it loads the free times again, for example after a time was just taken. */
  readonly reloadKey: number;
  readonly scheduleId: string | null;
  readonly time: string | undefined;
  readonly onSelect: (scheduleId: string | null, time: string | undefined) => void;
}

/**
 * Shows when any doctor is free: the patient picks a day, then a time, then one of the doctors free
 * at that time.
 * @param props - The component props.
 * @returns The day calendar, times and doctors.
 */
export function AvailabilityByDay(props: AvailabilityByDayProps): JSX.Element {
  const { service, schedules, settings, reloadKey, scheduleId, time, onSelect } = props;
  const medplum = useMedplum();
  // Start time to the schedules free at that time, earliest first
  const [freeAt, setFreeAt] = useState<Map<string, WithId<Schedule>[]>>();
  // Every day the patient can book, as a time that falls on that day in the clinic's time zone
  const [days, setDays] = useState<string[]>([]);
  const [day, setDay] = useState<string>();
  const [slot, setSlot] = useState<string>();

  useEffect(() => {
    setFreeAt(undefined);
    setDay(undefined);
    setSlot(undefined);
    onSelect(null, undefined);
    let active = true;
    Promise.allSettled(
      schedules.map((s) =>
        findFreeTimes(medplum, getReferenceString(s), getReferenceString(service), settings).then((times) =>
          times.map((t) => [t, s] as const)
        )
      )
    )
      .then((results) => {
        if (!active) {
          return;
        }
        const failed = results.find((r) => r.status === 'rejected');
        if (failed) {
          showErrorNotification(failed.reason);
        }
        const found = new Map<string, WithId<Schedule>[]>();
        const pairs = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
        for (const [t, s] of pairs.sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime())) {
          found.set(t, [...(found.get(t) ?? []), s]);
        }
        const from = Date.now() + settings.minLeadMinutes * 60 * 1000;
        setDays(Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => new Date(from + i * DAY_MS).toISOString()));
        setFreeAt(found);
        const first = found.keys().next().value;
        setDay(first ? formatClinicDay(first) : undefined);
      })
      .catch(console.error);
    return () => {
      active = false;
    };
    // onSelect is not a dependency: a new function each render must not reload the times
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medplum, service, schedules, settings, reloadKey]);

  const earliest = useEarliestBookable(settings.minLeadMinutes);

  if (!freeAt) {
    return <Loader />;
  }
  const times = [...freeAt.keys()].filter((t) => new Date(t).getTime() >= earliest);
  if (times.length === 0) {
    return <Text>Chưa có bác sĩ nào còn giờ trống cho loại khám này. Vui lòng quay lại sau.</Text>;
  }

  const countByDay = new Map<string, number>();
  for (const t of times) {
    countByDay.set(formatClinicDay(t), (countByDay.get(formatClinicDay(t)) ?? 0) + 1);
  }
  const offset = getClinicWeekday(days[0]);
  // A chosen time drops out once it is too close to book
  const current = slot && new Date(slot).getTime() >= earliest ? slot : undefined;
  const doctors = current ? (freeAt.get(current) ?? []) : [];

  return (
    <>
      <section>
        <Title order={2} className={classes.heading}>
          Chọn ngày
        </Title>
        <div className={classes.calendar} role="group" aria-label="Lịch khám">
          {WEEKDAYS.map((w) => (
            <span key={w} className={classes.weekday}>
              {w}
            </span>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={`empty-${i}`} />
          ))}
          {days.map((d) => {
            const key = formatClinicDay(d);
            const count = countByDay.get(key) ?? 0;
            return (
              <UnstyledButton
                key={key}
                className={cx(classes.chip, classes.day, key === day && classes.selected)}
                aria-pressed={key === day}
                aria-label={`${key}: ${count > 0 ? `${count} giờ trống` : 'hết giờ trống'}`}
                disabled={count === 0}
                onClick={() => {
                  setDay(key);
                  setSlot(undefined);
                  onSelect(null, undefined);
                }}
              >
                <span className={classes.dayNumber}>{formatClinicShortDay(d)}</span>
                <span className={classes.dayCount}>{count > 0 ? `${count} giờ` : 'Hết'}</span>
              </UnstyledButton>
            );
          })}
        </div>
      </section>
      {day && (
        <section>
          <Title order={2} className={classes.heading}>
            Chọn giờ, {day}
          </Title>
          <div className={classes.chips}>
            {times
              .filter((t) => formatClinicDay(t) === day)
              .map((t) => (
                <UnstyledButton
                  key={t}
                  className={cx(classes.chip, t === slot && classes.selected)}
                  aria-pressed={t === slot}
                  onClick={() => {
                    setSlot(t);
                    const free = freeAt.get(t) ?? [];
                    // With a single free doctor there is nothing to choose
                    onSelect(free.length === 1 ? free[0].id : null, free.length === 1 ? t : undefined);
                  }}
                >
                  {formatClinicTime(t)}
                  <span className={classes.chipNote}> · {freeAt.get(t)?.length} bác sĩ</span>
                </UnstyledButton>
              ))}
          </div>
        </section>
      )}
      {current && (
        <section>
          <Title order={2} className={classes.heading}>
            Bác sĩ còn trống lúc {formatClinicTime(current)}
          </Title>
          <div className={classes.chips}>
            {doctors.map((s) => (
              <UnstyledButton
                key={s.id}
                className={cx(classes.chip, s.id === scheduleId && time === current && classes.selected)}
                aria-pressed={s.id === scheduleId && time === current}
                onClick={() => onSelect(s.id, current)}
              >
                {s.actor[0].display}
              </UnstyledButton>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
