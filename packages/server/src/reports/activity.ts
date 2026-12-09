// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type {
  AllergyIntolerance,
  Appointment,
  Condition,
  MedicationRequest,
  Patient,
  Practitioner,
  Reference,
  Resource,
  Task,
} from '@medplum/fhirtypes';
import { BOOKING_SYSTEM, CANCEL_REASON_SYSTEM, CANCEL_REASONS, EXPIRED_REASON, PATIENT_CANCELLED_REASON } from '../booking/constants';
import { DatabaseMode, getDatabasePool } from '../database';
import type { Repository } from '../fhir/repo';
import { CHANGE_REQUEST_CODE, PRIMARY_DOCTOR_SYSTEM } from '../primarydoctor/rules';
import { getServiceName, vietnameseName } from './visits';

const QUESTIONNAIRE_REQUEST_SYSTEM = 'https://foomedical.example.com/questionnaire';
const VN_OFFSET_MS = 7 * 3600_000;
const SYSTEM = 'Hệ thống';

/** What kind of action an entry is, so the log can be filtered by it. */
export type ActivityKind = 'approve' | 'cancel' | 'edit' | 'create' | 'other';

export interface ActivityEntry {
  /** The version id, unique per entry. */
  id: string;
  time: string;
  kind: ActivityKind;
  /** Who did it, as a name, or "Hệ thống". */
  actor: string;
  /** The rest of the sentence after the actor, in Vietnamese. */
  text: string;
  /** The resource changed, as Type/id. */
  resource: string;
}

const TYPES = [
  'Appointment',
  'Task',
  'Patient',
  'Practitioner',
  'MedicationRequest',
  'Condition',
  'AllergyIntolerance',
] as const;
type LoggedType = (typeof TYPES)[number];

interface Version {
  type: LoggedType;
  versionId: string;
  time: string;
  current: Resource;
  previous?: Resource;
}

/** Turns a version into an entry; refs and names come from the caller. */
interface Context {
  name: (ref: Reference | undefined) => string;
}

function vnTime(time: string | undefined): string {
  if (!time) {
    return '';
  }
  const d = new Date(new Date(time).getTime() + VN_OFFSET_MS).toISOString();
  return `${d.slice(11, 16)} ${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

function participant(appointment: Appointment, type: string): Reference | undefined {
  return appointment.participant.find((p) => p.actor?.reference?.startsWith(type + '/'))?.actor;
}

function cancelReason(appointment: Appointment): { code?: string; text?: string } {
  const codings = appointment.cancelationReason?.coding ?? [];
  const booking = codings.find((c) => c.system === BOOKING_SYSTEM)?.code;
  const chosen = codings.find((c) => c.system === CANCEL_REASON_SYSTEM)?.code;
  const text = appointment.cancelationReason?.text ?? (chosen ? CANCEL_REASONS[chosen] : undefined);
  return { code: booking, text };
}

type Described = Pick<ActivityEntry, 'kind' | 'text'> & { actor?: Reference | string };

function describeAppointment(cur: Appointment, prev: Appointment | undefined, ctx: Context): Described | undefined {
  const patient = ctx.name(participant(cur, 'Patient'));
  const doctor = ctx.name(participant(cur, 'Practitioner'));
  const service = getServiceName(cur);
  const what = `lịch hẹn ${service ? `"${service}" ` : ''}của ${patient} với BS ${doctor} lúc ${vnTime(cur.start)}`;
  if (!prev) {
    if (cur.status === 'pending') {
      // Patients book through the booking service, which writes as the system
      return { kind: 'create', text: `đã đặt ${what}, chờ bác sĩ xác nhận`, actor: participant(cur, 'Patient') };
    }
    return { kind: 'create', text: `đã tạo ${what}` };
  }
  if (cur.status !== prev.status) {
    switch (cur.status) {
      case 'booked':
        return { kind: 'approve', text: `đã duyệt ${what}` };
      case 'cancelled': {
        const { code, text } = cancelReason(cur);
        const reason = text ? ` (lý do: ${text})` : '';
        if (code === EXPIRED_REASON) {
          return { kind: 'cancel', text: `đã tự hủy ${what} vì quá hạn xác nhận`, actor: SYSTEM };
        }
        if (code === PATIENT_CANCELLED_REASON) {
          return { kind: 'cancel', text: `đã hủy ${what}${reason}`, actor: participant(cur, 'Patient') };
        }
        return { kind: 'cancel', text: `đã hủy ${what}${reason}` };
      }
      case 'noshow':
        return { kind: 'edit', text: `đã ghi nhận bệnh nhân không đến ${what}` };
      case 'fulfilled':
        return { kind: 'edit', text: `đã ghi nhận hoàn tất ${what}` };
      default:
        return { kind: 'edit', text: `đã đổi trạng thái ${what}` };
    }
  }
  if (cur.start !== prev.start) {
    return { kind: 'edit', text: `đã dời lịch hẹn của ${patient} từ ${vnTime(prev.start)} sang ${vnTime(cur.start)}` };
  }
  return undefined;
}

function hasCode(task: Task, system: string, code?: string): boolean {
  return !!task.code?.coding?.some((c) => c.system === system && (!code || c.code === code));
}

function describeTask(cur: Task, prev: Task | undefined, ctx: Context): Described | undefined {
  const patient = ctx.name(cur.for);
  if (hasCode(cur, PRIMARY_DOCTOR_SYSTEM, CHANGE_REQUEST_CODE)) {
    const doctor = ctx.name(cur.focus);
    if (!prev) {
      return { kind: 'create', text: `đã gửi yêu cầu đổi bác sĩ chính sang BS ${doctor}`, actor: cur.for };
    }
    if (cur.status !== prev.status && cur.status === 'completed') {
      return { kind: 'approve', text: `đã duyệt yêu cầu đổi bác sĩ chính của ${patient} sang BS ${doctor}`, actor: cur.owner };
    }
    if (cur.status !== prev.status && cur.status === 'rejected') {
      return { kind: 'cancel', text: `đã từ chối yêu cầu đổi bác sĩ chính của ${patient} sang BS ${doctor}`, actor: cur.owner };
    }
    return undefined;
  }
  if (hasCode(cur, QUESTIONNAIRE_REQUEST_SYSTEM)) {
    const title = cur.description ?? cur.contained?.find((r) => r.resourceType === 'Questionnaire')?.title ?? 'phiếu hỏi';
    if (!prev) {
      return { kind: 'create', text: `đã gửi phiếu hỏi "${title}" cho ${patient}` };
    }
    if (cur.status !== prev.status && cur.status === 'completed') {
      return { kind: 'other', text: `đã trả lời phiếu hỏi "${title}"`, actor: cur.for };
    }
    if (cur.status !== prev.status && cur.status === 'cancelled') {
      return { kind: 'cancel', text: `đã hủy phiếu hỏi "${title}" gửi ${patient}` };
    }
  }
  // Other tasks, such as the confirmation reminders of bookings, are bookkeeping
  return undefined;
}

const PERSON_FIELDS: Record<string, string> = {
  name: 'họ tên',
  telecom: 'số điện thoại/email',
  address: 'địa chỉ',
  birthDate: 'ngày sinh',
  gender: 'giới tính',
  identifier: 'mã định danh',
  photo: 'ảnh đại diện',
  maritalStatus: 'tình trạng hôn nhân',
  communication: 'ngôn ngữ',
  contact: 'người liên hệ',
  generalPractitioner: 'bác sĩ chính',
  qualification: 'bằng cấp',
  active: 'trạng thái hoạt động',
  extension: 'thông tin bổ sung',
};

function changedFields(cur: Resource, prev: Resource): string[] {
  const keys = new Set([...Object.keys(cur), ...Object.keys(prev)]);
  keys.delete('meta');
  keys.delete('text');
  const record = (r: Resource): Record<string, unknown> => r as unknown as Record<string, unknown>;
  return [...keys]
    .filter((k) => JSON.stringify(record(cur)[k]) !== JSON.stringify(record(prev)[k]))
    .map((k) => PERSON_FIELDS[k] ?? k);
}

function describePerson(cur: Patient | Practitioner, prev: Resource | undefined, ctx: Context): Described | undefined {
  const who = `${cur.resourceType === 'Patient' ? 'bệnh nhân' : 'bác sĩ'} ${vietnameseName(cur)}`;
  if (!prev) {
    return { kind: 'create', text: `đã tạo hồ sơ ${who}` };
  }
  const fields = changedFields(cur, prev);
  if (!fields.length) {
    return undefined;
  }
  if (cur.resourceType === 'Patient' && fields.length === 1 && fields[0] === PERSON_FIELDS.generalPractitioner) {
    return { kind: 'edit', text: `đã đổi bác sĩ chính của ${who} thành BS ${ctx.name(cur.generalPractitioner?.[0])}` };
  }
  return { kind: 'edit', text: `đã sửa hồ sơ ${who} (${fields.join(', ')})` };
}

function describeMedication(cur: MedicationRequest, prev: MedicationRequest | undefined, ctx: Context): Described | undefined {
  const med = cur.medicationCodeableConcept?.text ?? cur.medicationCodeableConcept?.coding?.[0]?.display ?? cur.medicationReference?.display ?? 'thuốc';
  const patient = ctx.name(cur.subject);
  if (!prev) {
    return { kind: 'create', text: `đã kê đơn ${med} cho ${patient}` };
  }
  if (cur.status !== prev.status) {
    const verb: Partial<Record<MedicationRequest['status'], string>> = {
      cancelled: 'đã hủy đơn',
      stopped: 'đã ngừng đơn',
      completed: 'đã đánh dấu hoàn tất đơn',
      'on-hold': 'đã tạm dừng đơn',
      active: 'đã kích hoạt lại đơn',
    };
    const kind = cur.status === 'cancelled' || cur.status === 'stopped' ? 'cancel' : 'edit';
    return { kind, text: `${verb[cur.status] ?? 'đã đổi trạng thái đơn'} ${med} của ${patient}` };
  }
  return { kind: 'edit', text: `đã sửa đơn ${med} của ${patient} (${changedFields(cur, prev).join(', ')})` };
}

function describeClinical(
  cur: Condition | AllergyIntolerance,
  prev: Resource | undefined,
  ctx: Context
): Described | undefined {
  const label = cur.resourceType === 'Condition' ? 'chẩn đoán' : 'dị ứng';
  const what = cur.code?.text ?? cur.code?.coding?.[0]?.display ?? '';
  const patient = ctx.name(cur.resourceType === 'Condition' ? cur.subject : cur.patient);
  if (!prev) {
    return { kind: 'create', text: `đã thêm ${label} "${what}" vào hồ sơ của ${patient}` };
  }
  if (!changedFields(cur, prev).length) {
    return undefined;
  }
  return { kind: 'edit', text: `đã sửa ${label} "${what}" trong hồ sơ của ${patient}` };
}

function describe(v: Version, ctx: Context): Described | undefined {
  switch (v.type) {
    case 'Appointment':
      return describeAppointment(v.current as Appointment, v.previous as Appointment | undefined, ctx);
    case 'Task':
      return describeTask(v.current as Task, v.previous as Task | undefined, ctx);
    case 'Patient':
    case 'Practitioner':
      return describePerson(v.current as Patient | Practitioner, v.previous, ctx);
    case 'MedicationRequest':
      return describeMedication(v.current as MedicationRequest, v.previous as MedicationRequest | undefined, ctx);
    default:
      return describeClinical(v.current as Condition | AllergyIntolerance, v.previous, ctx);
  }
}

/**
 * Returns the people a version may name, so their names can be read in one go.
 * @param r - The resource.
 * @returns The Patient and Practitioner references.
 */
function referencesOf(r: Resource): Reference[] {
  const refs: (Reference | undefined)[] = [r.meta?.author];
  switch (r.resourceType) {
    case 'Appointment':
      refs.push(...r.participant.map((p) => p.actor));
      break;
    case 'Task':
      refs.push(r.for, r.focus, r.owner);
      break;
    case 'Patient':
      refs.push(...(r.generalPractitioner ?? []));
      break;
    case 'MedicationRequest':
    case 'Condition':
      refs.push(r.subject);
      break;
    case 'AllergyIntolerance':
      refs.push(r.patient);
      break;
    default:
  }
  return refs.filter((ref): ref is Reference => !!ref?.reference && /^(Patient|Practitioner)\//.test(ref.reference));
}

async function readVersions(
  type: LoggedType,
  projectId: string | undefined,
  before: string,
  limit: number
): Promise<Version[]> {
  // lag() pairs each version with the one before it, so the change can be told
  const result = await getDatabasePool(DatabaseMode.READER).query(
    `SELECT "versionId", "lastUpdated", content, prev FROM (
       SELECT "versionId", "lastUpdated", content,
         lag(content) OVER (PARTITION BY id ORDER BY "lastUpdated", "versionId") AS prev
       FROM "${type}_History"
       WHERE content LIKE '{%' AND ($1::text IS NULL OR content LIKE '%"project":"' || $1 || '"%')
         -- Bulk loads by client applications, such as the Synthea import, are not anyone's action
         AND content NOT LIKE '%"author":{"reference":"ClientApplication/%'
     ) versions
     WHERE "lastUpdated" < $2
     ORDER BY "lastUpdated" DESC
     LIMIT $3`,
    [projectId ?? null, before, limit]
  );
  return result.rows.map((row) => ({
    type,
    versionId: row.versionId,
    time: new Date(row.lastUpdated).toISOString(),
    current: JSON.parse(row.content),
    previous: row.prev?.startsWith('{') ? JSON.parse(row.prev) : undefined,
  }));
}

/**
 * Reads the recent changes of a project and tells them in Vietnamese: who approved, cancelled,
 * created or edited what, and when. Changes no one made by hand, such as seeded data and
 * bookkeeping tasks, are left out.
 * @param repo - The repository of the admin asking, used to read names.
 * @param projectId - The project, or undefined for every project (super admins).
 * @param options - Paging and filter.
 * @param options.before - Only changes before this time.
 * @param options.limit - The most entries to return.
 * @param options.kind - Only entries of this kind.
 * @returns The entries, newest first, and the time to pass as before for the next page.
 */
export async function readActivityLog(
  repo: Repository,
  projectId: string | undefined,
  options: { before?: string; limit: number; kind?: ActivityKind }
): Promise<{ entries: ActivityEntry[]; next?: string }> {
  // Most versions may be left out, so keep reading until the page is full
  const entries: ActivityEntry[] = [];
  let before = options.before;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const page = await readActivityPage(repo, projectId, { ...options, before, limit: options.limit - entries.length });
    entries.push(...page.entries);
    before = page.next;
    if (!before || entries.length >= options.limit) {
      break;
    }
  }
  return { entries, next: before };
}

const MAX_ROUNDS = 10;

async function readActivityPage(
  repo: Repository,
  projectId: string | undefined,
  options: { before?: string; limit: number; kind?: ActivityKind }
): Promise<{ entries: ActivityEntry[]; next?: string }> {
  const before = options.before ?? new Date(Date.now() + 1000).toISOString();
  // Many versions are left out, so read more than asked for
  const fetchSize = options.limit * 4;
  const versions = (await Promise.all(TYPES.map((t) => readVersions(t, projectId, before, fetchSize))))
    .flat()
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, fetchSize);

  const refs = new Map<string, Reference>();
  for (const v of versions) {
    for (const ref of referencesOf(v.current)) {
      refs.set(ref.reference as string, { reference: ref.reference });
    }
  }
  const names = new Map<string, string>();
  for (const resource of await repo.readReferences([...refs.values()])) {
    if (!(resource instanceof Error)) {
      names.set(`${resource.resourceType}/${resource.id}`, vietnameseName(resource));
    }
  }
  const ctx: Context = {
    name: (ref) => (ref?.reference ? (names.get(ref.reference) ?? ref.display) : ref?.display) ?? '(không rõ)',
  };

  const entries: ActivityEntry[] = [];
  let next: string | undefined;
  for (const v of versions) {
    if (entries.length >= options.limit) {
      break;
    }
    next = v.time;
    const described = describe(v, ctx);
    if (!described || (options.kind && described.kind !== options.kind)) {
      continue;
    }
    // Who did it: who the step names, else the author of the version
    let actor = described.actor;
    if (actor === undefined || (typeof actor !== 'string' && !actor.reference)) {
      actor = v.current.meta?.author;
    }
    let actorName = SYSTEM;
    if (typeof actor === 'string') {
      actorName = actor;
    } else if (actor?.reference !== 'system') {
      actorName = ctx.name(actor);
    }
    // Data the system wrote on its own, such as seeded records, is not anyone's action
    if (actorName === SYSTEM && described.actor !== SYSTEM) {
      continue;
    }
    entries.push({
      id: v.versionId,
      time: v.time,
      kind: described.kind,
      actor: actorName,
      text: described.text,
      resource: `${v.type}/${v.current.id}`,
    });
  }
  return { entries, next: versions.length === fetchSize || entries.length >= options.limit ? next : undefined };
}
