// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Operator } from '@medplum/core';
import type { Appointment, Reference, Resource, Task } from '@medplum/fhirtypes';
import { BOOKING_SYSTEM, PATIENT_BOOKING_TAG } from '../booking/constants';
import { REFERRAL_CODE, WAITLIST_CODE } from '../booking/waitlist';
import type { Repository } from '../fhir/repo';

const PAGE_SIZE = 1000;

export type ReferralOutcome = 'accepted' | 'declined' | 'pending' | 'noAnswer' | 'replaced';

export interface ReferralRow {
  readonly id: string;
  readonly time: string | undefined;
  readonly start: string | undefined;
  readonly patient: string;
  readonly from: string;
  readonly to: string;
  readonly outcome: ReferralOutcome;
  readonly reason: string | undefined;
}

export interface OutcomeCounts {
  total: number;
  accepted: number;
  declined: number;
  pending: number;
  noAnswer: number;
}

export interface ReferralPair extends OutcomeCounts {
  readonly from: string;
  readonly to: string;
}

export interface DoctorPicks {
  readonly doctor: string;
  /** Every time a patient chose this doctor first. */
  picks: number;
  /** Booked straight away. */
  direct: number;
  /** Waited because the time was taken. */
  waited: number;
  /** Of those who waited, how many accepted another doctor this doctor referred them to. */
  referredAway: number;
}

export interface ReferralReport {
  readonly totals: OutcomeCounts;
  readonly pairs: ReferralPair[];
  readonly rows: ReferralRow[];
  readonly leaderboard: DoctorPicks[];
}

function outcomeOf(task: Task): ReferralOutcome {
  switch (task.status) {
    case 'completed':
      return 'accepted';
    case 'rejected':
      return 'declined';
    case 'requested':
      return 'pending';
    case 'cancelled':
      return 'replaced';
    default:
      return 'noAnswer';
  }
}

function emptyCounts(): OutcomeCounts {
  return { total: 0, accepted: 0, declined: 0, pending: 0, noAnswer: 0 };
}

function add(counts: OutcomeCounts, outcome: ReferralOutcome): void {
  // A referral replaced by another one is not counted: the later one is
  if (outcome === 'replaced') {
    return;
  }
  counts.total++;
  counts[outcome]++;
}

async function readAll<T extends Resource>(
  repo: Repository,
  resourceType: T['resourceType'],
  filters: { code: string; operator: Operator; value: string }[]
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await repo.searchResources<T>({ resourceType, filters, count: PAGE_SIZE, offset });
    all.push(...page);
    if (page.length < PAGE_SIZE) {
      return all;
    }
  }
}

function doctorOf(appointment: Appointment): Reference | undefined {
  return appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor;
}

/**
 * Who referred patients to whom and how the patients answered, and which doctors patients chose
 * most. A patient who chose doctor A, waited, and accepted doctor B counts for A: A was the choice.
 * @param repo - The repository of the admin asking.
 * @returns The report.
 */
export async function buildReferralReport(repo: Repository): Promise<ReferralReport> {
  const [referrals, waitlist, bookings] = await Promise.all([
    readAll<Task>(repo, 'Task', [
      { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${REFERRAL_CODE}` },
    ]),
    readAll<Task>(repo, 'Task', [
      { code: 'code', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${WAITLIST_CODE}` },
    ]),
    readAll<Appointment>(repo, 'Appointment', [
      { code: '_tag', operator: Operator.EQUALS, value: `${BOOKING_SYSTEM}|${PATIENT_BOOKING_TAG}` },
    ]),
  ]);

  // The doctor each waiting list entry waits for is the doctor of its schedule
  const scheduleRefs = [
    ...new Set(
      waitlist
        .map((t) => t.input?.find((i) => i.type.coding?.[0]?.code === 'schedule')?.valueReference?.reference)
        .filter((r): r is string => !!r)
    ),
  ];
  const scheduleDoctor = new Map<string, Reference | undefined>();
  (await repo.readReferences(scheduleRefs.map((reference) => ({ reference })))).forEach((r, i) => {
    if (!(r instanceof Error) && r.resourceType === 'Schedule') {
      scheduleDoctor.set(scheduleRefs[i], r.actor[0]);
    }
  });
  const waitedFor = (t: Task): Reference | undefined =>
    scheduleDoctor.get(t.input?.find((i) => i.type.coding?.[0]?.code === 'schedule')?.valueReference?.reference ?? '');

  const names = new Map<string, string>();
  const nameOf = (ref: Reference | undefined): string => {
    const key = ref?.reference ?? '';
    return names.get(key) ?? ref?.display ?? '(không rõ)';
  };
  const doctorRefs = new Set<string>();
  for (const t of [...referrals, ...waitlist]) {
    for (const r of [t.requester, t.owner, waitedFor(t)]) {
      if (r?.reference?.startsWith('Practitioner/')) {
        doctorRefs.add(r.reference);
      }
    }
  }
  for (const a of bookings) {
    const d = doctorOf(a)?.reference;
    if (d) {
      doctorRefs.add(d);
    }
  }
  const read = await repo.readReferences([...doctorRefs].map((reference) => ({ reference })));
  for (const r of read) {
    if (!(r instanceof Error) && r.resourceType === 'Practitioner') {
      const n = r.name?.[0];
      names.set(`Practitioner/${r.id}`, n?.text ?? [n?.family, ...(n?.given ?? [])].filter(Boolean).join(' '));
    }
  }

  // Referrals
  const totals = emptyCounts();
  const pairs = new Map<string, ReferralPair>();
  const rows: ReferralRow[] = referrals
    .map((t) => {
      const outcome = outcomeOf(t);
      const from = nameOf(t.requester);
      const to = nameOf(t.owner);
      add(totals, outcome);
      const key = `${t.requester?.reference}>${t.owner?.reference}`;
      let pair = pairs.get(key);
      if (!pair) {
        pair = { from, to, ...emptyCounts() };
        pairs.set(key, pair);
      }
      add(pair, outcome);
      return {
        id: t.id as string,
        time: t.authoredOn,
        start: t.input?.find((i) => i.type.coding?.[0]?.code === 'start')?.valueDateTime,
        patient: t.for?.display ?? '(không rõ)',
        from,
        to,
        outcome,
        reason: t.statusReason?.text,
      };
    })
    .sort((a, b) => (b.time ?? '').localeCompare(a.time ?? ''));

  // Picks: a booking made by the patient, or a waiting list entry, for the doctor chosen first.
  // Bookings that a waiting list entry produced are that entry's pick, not a new one.
  const fromWaitlist = new Set<string>();
  const board = new Map<string, DoctorPicks>();
  const entry = (ref: Reference | undefined): DoctorPicks | undefined => {
    if (!ref?.reference) {
      return undefined;
    }
    let e = board.get(ref.reference);
    if (!e) {
      e = { doctor: nameOf(ref), picks: 0, direct: 0, waited: 0, referredAway: 0 };
      board.set(ref.reference, e);
    }
    return e;
  };
  const acceptedFrom = new Map<string, Reference | undefined>();
  for (const r of referrals) {
    if (r.status === 'completed' && r.focus?.reference) {
      acceptedFrom.set(r.focus.reference, r.requester);
    }
  }
  for (const t of waitlist) {
    for (const o of t.output ?? []) {
      if (o.valueReference?.reference) {
        fromWaitlist.add(o.valueReference.reference);
      }
    }
    const e = entry(waitedFor(t));
    if (e) {
      e.picks++;
      e.waited++;
      if (acceptedFrom.has(`Task/${t.id}`)) {
        e.referredAway++;
      }
    }
  }
  for (const a of bookings) {
    if (fromWaitlist.has(`Appointment/${a.id}`) || a.status === 'entered-in-error') {
      continue;
    }
    const e = entry(doctorOf(a));
    if (e) {
      e.picks++;
      e.direct++;
    }
  }

  return {
    totals,
    pairs: [...pairs.values()].sort((a, b) => b.total - a.total),
    rows,
    leaderboard: [...board.values()].sort((a, b) => b.picks - a.picks || b.direct - a.direct),
  };
}
