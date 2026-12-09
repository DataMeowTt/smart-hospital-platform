// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { getDisplayString, Operator } from '@medplum/core';
import type { Appointment, Reference, Resource } from '@medplum/fhirtypes';
import type { Repository } from '../fhir/repo';
import type { Cell, Sheet } from './xlsx';

const PAGE_SIZE = 1000;
const NO_DOCTOR = '(Chưa có bác sĩ)';
const NO_SERVICE = '(Không rõ dịch vụ)';
const VN_OFFSET_MS = 7 * 3600_000;

/** Counts of past appointments: visited, no-show, cancelled, and not yet marked either way. */
export interface VisitCounts {
  fulfilled: number;
  noshow: number;
  cancelled: number;
  unmarked: number;
  /** No-shows over the appointments whose outcome is known (visited or no-show); 0 when there are none. */
  noshowRate: number;
}

export interface VisitRow {
  start: string;
  month: string;
  doctor: string;
  service: string;
  patient: string;
  status: Appointment['status'];
}

export interface VisitReport {
  from?: string;
  to?: string;
  generated: string;
  total: VisitCounts;
  byDoctor: ({ doctor: string } & VisitCounts)[];
  byService: ({ service: string } & VisitCounts)[];
  byMonth: ({ month: string } & VisitCounts)[];
  detail: ({ month: string; doctor: string; service: string } & VisitCounts)[];
  rows: VisitRow[];
}

const STATUS_TEXT: Record<Appointment['status'], string> = {
  proposed: 'Đề xuất',
  pending: 'Chờ xác nhận',
  booked: 'Đã đặt, chưa ghi nhận',
  arrived: 'Đã đến',
  fulfilled: 'Đã khám',
  cancelled: 'Đã hủy',
  noshow: 'Không đến',
  'entered-in-error': 'Nhập nhầm',
  'checked-in': 'Đã check-in',
  waitlist: 'Danh sách chờ',
};

/**
 * Returns the month of a time in Vietnam, as YYYY-MM.
 * @param time - An ISO time.
 * @returns The month.
 */
export function vietnamMonth(time: string): string {
  return new Date(new Date(time).getTime() + VN_OFFSET_MS).toISOString().slice(0, 7);
}

function vietnamDateTime(time: string): string {
  const d = new Date(new Date(time).getTime() + VN_OFFSET_MS).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${d.slice(11, 16)}`;
}

/**
 * Returns the service of an appointment: the text the seed and older apps write, or the
 * display of the HealthcareService the booking flow links.
 * @param appointment - The appointment.
 * @returns The service name, or undefined.
 */
export function getServiceName(appointment: Appointment): string | undefined {
  const type = appointment.serviceType?.[0];
  return (
    type?.text ??
    type?.coding?.[0]?.display ??
    type?.extension?.find((e) => e.valueReference)?.valueReference?.display
  );
}

/**
 * Names a person the Vietnamese way, family name first.
 * @param resource - The person, or any resource.
 * @returns The name.
 */
export function vietnameseName(resource: Resource): string {
  const name = (resource.resourceType === 'Patient' || resource.resourceType === 'Practitioner') ? (resource.name?.[0]) : undefined;
  if (name && !name.text && (name.family || name.given)) {
    return [name.family, ...(name.given ?? [])].filter(Boolean).join(' ');
  }
  return getDisplayString(resource);
}

function emptyCounts(): VisitCounts {
  return { fulfilled: 0, noshow: 0, cancelled: 0, unmarked: 0, noshowRate: 0 };
}

function add(counts: VisitCounts, status: Appointment['status']): void {
  if (status === 'fulfilled' || status === 'arrived' || status === 'checked-in') {
    counts.fulfilled++;
  } else if (status === 'noshow') {
    counts.noshow++;
  } else if (status === 'cancelled') {
    counts.cancelled++;
  } else if (status === 'booked') {
    counts.unmarked++;
  }
}

function finish(counts: VisitCounts): VisitCounts {
  const known = counts.fulfilled + counts.noshow;
  counts.noshowRate = known ? counts.noshow / known : 0;
  return counts;
}

function group<K extends string>(
  rows: VisitRow[],
  keyOf: (row: VisitRow) => Record<K, string>
): (Record<K, string> & VisitCounts)[] {
  const groups = new Map<string, Record<K, string> & VisitCounts>();
  for (const row of rows) {
    const key = keyOf(row);
    const id = JSON.stringify(key);
    let entry = groups.get(id);
    if (!entry) {
      entry = { ...key, ...emptyCounts() };
      groups.set(id, entry);
    }
    add(entry, row.status);
  }
  return [...groups.values()].map((g) => finish(g) as Record<K, string> & VisitCounts);
}

async function readAllAppointments(repo: Repository): Promise<Appointment[]> {
  const all: Appointment[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await repo.searchResources<Appointment>({
      resourceType: 'Appointment',
      count: PAGE_SIZE,
      offset,
      filters: [{ code: 'date', operator: Operator.LESS_THAN, value: new Date().toISOString() }],
    });
    all.push(...page);
    if (page.length < PAGE_SIZE) {
      return all;
    }
  }
}

/**
 * Names the people an appointment refers to, from their records.
 * @param repo - The repository of the person asking.
 * @param refs - The references.
 * @returns The names by reference.
 */
async function nameReferences(repo: Repository, refs: Reference[]): Promise<Map<string, string>> {
  const unique = [...new Set(refs.map((r) => r.reference).filter((r): r is string => !!r))];
  const names = new Map<string, string>();
  const read = await repo.readReferences(unique.map((reference) => ({ reference })));
  read.forEach((resource, i) => {
    const display = refs.find((r) => r.reference === unique[i])?.display;
    names.set(unique[i], resource instanceof Error ? (display ?? '') : vietnameseName(resource));
  });
  return names;
}

/**
 * Counts the appointments that have already started: visits, no-shows and cancellations,
 * by doctor, by service and by month (Vietnam time).
 * @param repo - The repository of the person asking: only the appointments they can read count.
 * @param from - Optional first day, YYYY-MM-DD, Vietnam time.
 * @param to - Optional last day, YYYY-MM-DD, Vietnam time.
 * @returns The report.
 */
export async function buildVisitReport(repo: Repository, from?: string, to?: string): Promise<VisitReport> {
  const fromTime = from ? new Date(`${from}T00:00:00+07:00`).getTime() : -Infinity;
  const toTime = to ? new Date(`${to}T23:59:59.999+07:00`).getTime() : Infinity;
  const appointments = (await readAllAppointments(repo)).filter((a) => {
    const start = a.start ? new Date(a.start).getTime() : NaN;
    return start >= fromTime && start <= toTime;
  });

  const actors = appointments.flatMap((a) => a.participant.flatMap((p) => (p.actor ? [p.actor as Reference] : [])));
  const names = await nameReferences(repo, actors);
  const nameOf = (a: Appointment, type: string): string | undefined => {
    const ref = a.participant.find((p) => p.actor?.reference?.startsWith(type + '/'))?.actor?.reference;
    return ref ? names.get(ref) : undefined;
  };

  const rows: VisitRow[] = appointments
    .map((a) => ({
      start: a.start as string,
      month: vietnamMonth(a.start as string),
      doctor: nameOf(a, 'Practitioner') ?? NO_DOCTOR,
      service: getServiceName(a) ?? NO_SERVICE,
      patient: nameOf(a, 'Patient') ?? '',
      status: a.status,
    }))
    .sort((a, b) => a.start.localeCompare(b.start));

  const total = emptyCounts();
  rows.forEach((r) => add(total, r.status));
  const byName = (a: string, b: string): number => a.localeCompare(b, 'vi');
  return {
    from,
    to,
    generated: new Date().toISOString(),
    total: finish(total),
    byDoctor: group(rows, (r) => ({ doctor: r.doctor })).sort((a, b) => byName(a.doctor, b.doctor)),
    byService: group(rows, (r) => ({ service: r.service })).sort((a, b) => byName(a.service, b.service)),
    byMonth: group(rows, (r) => ({ month: r.month })).sort((a, b) => a.month.localeCompare(b.month)),
    detail: group(rows, (r) => ({ month: r.month, doctor: r.doctor, service: r.service })).sort(
      (a, b) => a.month.localeCompare(b.month) || byName(a.doctor, b.doctor) || byName(a.service, b.service)
    ),
    rows,
  };
}

const COUNT_HEADER = ['Tổng lượt hẹn', 'Đã khám', 'Không đến', 'Đã hủy', 'Chưa ghi nhận', 'Tỉ lệ không đến'];
const COUNT_WIDTHS = [14, 10, 11, 9, 14, 16];

function countCells(c: VisitCounts): Cell[] {
  const total = c.fulfilled + c.noshow + c.cancelled + c.unmarked;
  return [total, c.fulfilled, c.noshow, c.cancelled, c.unmarked, { percent: c.noshowRate }];
}

function monthLabel(month: string): string {
  return `${month.slice(5, 7)}/${month.slice(0, 4)}`;
}

/**
 * Lays the report out as spreadsheet sheets.
 * @param report - The report.
 * @returns The sheets: overview, by doctor, by service, by month, detail, and the appointment list.
 */
export function visitReportSheets(report: VisitReport): Sheet[] {
  const period =
    report.from || report.to
      ? `${report.from ? report.from.split('-').reverse().join('/') : '…'} – ${report.to ? report.to.split('-').reverse().join('/') : 'nay'}`
      : 'Toàn bộ';
  const t = report.total;
  return [
    {
      name: 'Tổng quan',
      widths: [34, 22],
      rows: [
        ['Báo cáo lượt khám', ''],
        ['Khoảng thời gian', period],
        ['Ngày lập', vietnamDateTime(report.generated)],
        ['Tổng lượt hẹn đã qua', t.fulfilled + t.noshow + t.cancelled + t.unmarked],
        ['Đã khám', t.fulfilled],
        ['Không đến', t.noshow],
        ['Đã hủy', t.cancelled],
        ['Chưa ghi nhận (đã đặt nhưng chưa đánh dấu)', t.unmarked],
        ['Tỉ lệ không đến', { percent: t.noshowRate }],
        ['', ''],
        ['Ghi chú', 'Tỉ lệ không đến = Không đến / (Đã khám + Không đến)'],
      ],
    },
    {
      name: 'Theo bác sĩ',
      widths: [28, ...COUNT_WIDTHS],
      rows: [['Bác sĩ', ...COUNT_HEADER], ...report.byDoctor.map((r) => [r.doctor, ...countCells(r)])],
    },
    {
      name: 'Theo dịch vụ',
      widths: [28, ...COUNT_WIDTHS],
      rows: [['Dịch vụ', ...COUNT_HEADER], ...report.byService.map((r) => [r.service, ...countCells(r)])],
    },
    {
      name: 'Theo tháng',
      widths: [10, ...COUNT_WIDTHS],
      rows: [['Tháng', ...COUNT_HEADER], ...report.byMonth.map((r) => [monthLabel(r.month), ...countCells(r)])],
    },
    {
      name: 'Bác sĩ - dịch vụ - tháng',
      widths: [10, 28, 24, ...COUNT_WIDTHS],
      rows: [
        ['Tháng', 'Bác sĩ', 'Dịch vụ', ...COUNT_HEADER],
        ...report.detail.map((r) => [monthLabel(r.month), r.doctor, r.service, ...countCells(r)]),
      ],
    },
    {
      name: 'Danh sách lịch hẹn',
      widths: [18, 26, 28, 24, 22],
      rows: [
        ['Thời gian', 'Bệnh nhân', 'Bác sĩ', 'Dịch vụ', 'Trạng thái'],
        ...report.rows.map((r) => [vietnamDateTime(r.start), r.patient, r.doctor, r.service, STATUS_TEXT[r.status]]),
      ],
    },
  ];
}
