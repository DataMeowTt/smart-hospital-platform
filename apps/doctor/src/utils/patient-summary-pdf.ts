// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { MedplumClient } from '@medplum/core';
import { formatCodeableConcept, formatHumanName, formatObservationValue, getReferenceString } from '@medplum/core';
import type {
  AllergyIntolerance,
  Appointment,
  Condition,
  DiagnosticReport,
  MedicationRequest,
  Observation,
  Patient,
  Practitioner,
} from '@medplum/fhirtypes';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';

export interface PatientSummary {
  patient: Patient;
  author?: Practitioner;
  allergies: AllergyIntolerance[];
  conditions: Condition[];
  medications: MedicationRequest[];
  vitals: Observation[];
  reports: DiagnosticReport[];
  appointments: Appointment[];
  createdAt: Date;
}

const GENDER: Record<string, string> = { male: 'Nam', female: 'Nữ', other: 'Khác', unknown: 'Không rõ' };
const STATUS: Record<string, string> = {
  active: 'Đang điều trị',
  recurrence: 'Tái phát',
  relapse: 'Tái phát',
  inactive: 'Không còn',
  remission: 'Thuyên giảm',
  resolved: 'Đã khỏi',
  final: 'Đã có kết quả',
  preliminary: 'Kết quả sơ bộ',
  amended: 'Đã sửa',
  registered: 'Đang chờ',
  booked: 'Đã đặt',
  pending: 'Chờ xác nhận',
  proposed: 'Đề xuất',
};
const CRITICALITY: Record<string, string> = { high: 'Cao', low: 'Thấp' };
const EMPTY = 'Không có';

// LOINC codes of the common vital signs
const VITAL_NAMES: Record<string, string> = {
  '8867-4': 'Nhịp tim',
  '8310-5': 'Nhiệt độ',
  '9279-1': 'Nhịp thở',
  '8302-2': 'Chiều cao',
  '29463-7': 'Cân nặng',
  '39156-5': 'Chỉ số BMI',
  '85354-9': 'Huyết áp',
  '59408-5': 'SpO2',
  '2708-6': 'SpO2',
};
const SYSTOLIC = '8480-6';
const UNITS: [RegExp, string][] = [
  [/beats\/minute|\/min\b|breaths\/minute/g, 'lần/phút'],
  [/mm\[Hg\]/g, 'mmHg'],
  [/\b(\d+(?:\.\d+)?) C\b/g, '$1 °C'],
];

export async function loadPatientSummary(medplum: MedplumClient, patientId: string): Promise<PatientSummary> {
  const patient = await medplum.readResource('Patient', patientId);
  const ref = getReferenceString(patient);
  const [allergies, conditions, medications, vitals, reports, appointments] = await Promise.all([
    medplum.searchResources('AllergyIntolerance', { patient: ref, _count: '100' }),
    medplum.searchResources('Condition', { patient: ref, _count: '100' }),
    medplum.searchResources('MedicationRequest', { patient: ref, status: 'active', _count: '100' }),
    medplum.searchResources('Observation', { patient: ref, category: 'vital-signs', _sort: '-date', _count: '100' }),
    medplum.searchResources('DiagnosticReport', { patient: ref, _sort: '-date', _count: '5' }),
    medplum.searchResources('Appointment', {
      patient: ref,
      date: `ge${new Date().toISOString()}`,
      status: 'proposed,pending,booked',
      _sort: 'date',
      _count: '5',
    }),
  ]);
  const profile = medplum.getProfile();
  return {
    patient,
    author: profile?.resourceType === 'Practitioner' ? profile : undefined,
    allergies,
    conditions,
    medications,
    vitals: latestPerCode(vitals),
    reports,
    appointments,
    createdAt: new Date(),
  };
}

/**
 * Keeps the newest observation of each kind. The input is sorted newest first.
 * @param observations - Observations, newest first.
 * @returns One observation per code.
 */
function latestPerCode(observations: Observation[]): Observation[] {
  const seen = new Set<string>();
  return observations.filter((obs) => {
    const key = obs.code?.coding?.[0]?.code ?? formatCodeableConcept(obs.code);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function date(value: string | undefined, withTime = false): string {
  if (!value) {
    return '';
  }
  const d = new Date(value);
  return withTime
    ? d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
    : d.toLocaleDateString('vi-VN');
}

function vitalName(obs: Observation): string {
  return VITAL_NAMES[obs.code?.coding?.[0]?.code ?? ''] ?? formatCodeableConcept(obs.code);
}

function vitalValue(obs: Observation): string {
  // Blood pressure is written systolic first, as doctors read it
  const component = obs.component?.toSorted(
    (a, b) => Number(b.code?.coding?.[0]?.code === SYSTOLIC) - Number(a.code?.coding?.[0]?.code === SYSTOLIC)
  );
  let text = formatObservationValue(component ? { ...obs, component } : obs);
  for (const [pattern, replacement] of UNITS) {
    text = text.replace(pattern, replacement);
  }
  return component ? text.replace(/ mmHg \/ /, '/') : text;
}

function status(code: string | undefined): string {
  return code ? (STATUS[code] ?? code) : '';
}

function section(title: string, header: string[], rows: string[][], widths: (string | number)[]): Content[] {
  // Short sections stay on one page, so a heading is never left alone at the bottom
  return [
    {
      unbreakable: rows.length <= 15,
      stack: [{ text: title, style: 'section' }, body(header, rows, widths)],
    },
  ];
}

function body(header: string[], rows: string[][], widths: (string | number)[]): Content {
  return rows.length === 0
    ? { text: EMPTY, italics: true, color: '#666666', margin: [0, 0, 0, 4] }
    : {
        table: { headerRows: 1, widths, body: [header.map((h) => ({ text: h, bold: true })), ...rows] },
        layout: 'lightHorizontalLines',
      };
}

export function buildPatientSummaryPdf(summary: PatientSummary): TDocumentDefinitions {
  const { patient } = summary;
  const address = patient.address?.[0];
  const info: [string, string][] = [
    ['Họ và tên', formatHumanName(patient.name?.[0])],
    ['Ngày sinh', date(patient.birthDate)],
    ['Giới tính', GENDER[patient.gender ?? ''] ?? ''],
    ['Điện thoại', patient.telecom?.find((t) => t.system === 'phone')?.value ?? ''],
    ['Địa chỉ', [address?.line?.join(', '), address?.district, address?.city].filter(Boolean).join(', ')],
    ['Bác sĩ chính', patient.generalPractitioner?.[0]?.display ?? 'Chưa chọn'],
  ];

  return {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 50],
    info: { title: `Phiếu tóm tắt - ${formatHumanName(patient.name?.[0])}` },
    defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.2 },
    styles: {
      title: { fontSize: 18, bold: true, alignment: 'center' },
      section: { fontSize: 12, bold: true, color: '#1c3a35', margin: [0, 14, 0, 6] },
    },
    footer: (page, pages) => ({
      text: `Trang ${page}/${pages}`,
      alignment: 'center',
      fontSize: 8,
      color: '#666666',
    }),
    content: [
      { text: 'PHIẾU TÓM TẮT BỆNH NHÂN', style: 'title' },
      {
        text: `Lập lúc ${date(summary.createdAt.toISOString(), true)}`,
        alignment: 'center',
        color: '#666666',
        margin: [0, 4, 0, 8],
      },
      { text: 'Thông tin bệnh nhân', style: 'section' },
      {
        table: { widths: [110, '*'], body: info.map(([k, v]) => [{ text: k, bold: true }, v || '—']) },
        layout: 'noBorders',
      },
      ...section(
        'Dị ứng',
        ['Tác nhân', 'Phản ứng', 'Mức độ'],
        summary.allergies.map((a) => [
          formatCodeableConcept(a.code),
          a.reaction?.flatMap((r) => r.manifestation?.map(formatCodeableConcept) ?? []).join(', ') ?? '',
          CRITICALITY[a.criticality ?? ''] ?? '',
        ]),
        ['*', '*', 80]
      ),
      ...section(
        'Bệnh và vấn đề sức khỏe',
        ['Tên bệnh', 'Tình trạng', 'Từ ngày'],
        summary.conditions.map((c) => [
          formatCodeableConcept(c.code),
          status(c.clinicalStatus?.coding?.[0]?.code),
          date(c.onsetDateTime ?? c.recordedDate),
        ]),
        ['*', 100, 80]
      ),
      ...section(
        'Thuốc đang dùng',
        ['Thuốc', 'Cách dùng', 'Bác sĩ kê'],
        summary.medications.map((m) => [
          formatCodeableConcept(m.medicationCodeableConcept) || (m.medicationReference?.display ?? ''),
          m.dosageInstruction
            ?.map((d) => d.text)
            .filter(Boolean)
            .join('; ') ?? '',
          m.requester?.display ?? '',
        ]),
        ['*', '*', 110]
      ),
      ...section(
        'Chỉ số sức khỏe gần nhất',
        ['Chỉ số', 'Giá trị', 'Ngày đo'],
        summary.vitals.map((o) => [vitalName(o), vitalValue(o), date(o.effectiveDateTime ?? o.issued)]),
        ['*', 120, 80]
      ),
      ...section(
        'Kết quả xét nghiệm gần đây',
        ['Xét nghiệm', 'Trạng thái', 'Ngày'],
        summary.reports.map((r) => [
          formatCodeableConcept(r.code),
          status(r.status),
          date(r.effectiveDateTime ?? r.issued),
        ]),
        ['*', 100, 80]
      ),
      ...section(
        'Lịch hẹn sắp tới',
        ['Thời gian', 'Bác sĩ', 'Trạng thái'],
        summary.appointments.map((a) => [
          date(a.start, true),
          a.participant
            ?.map((p) => p.actor)
            .filter((actor) => actor?.reference?.startsWith('Practitioner/'))
            .map((actor) => actor?.display ?? '')
            .join(', ') ?? '',
          status(a.status),
        ]),
        [110, '*', 100]
      ),
      {
        columns: [
          { text: '' },
          {
            width: 200,
            alignment: 'center',
            margin: [0, 30, 0, 0],
            stack: [
              { text: 'Bác sĩ lập phiếu', bold: true },
              { text: '(Ký, ghi rõ họ tên)', italics: true, color: '#666666', margin: [0, 0, 0, 40] },
              { text: summary.author ? formatHumanName(summary.author.name?.[0]) : '' },
            ],
          },
        ],
      },
    ],
  };
}

async function createPdf(summary: PatientSummary): Promise<{ download: (name: string) => void; print: () => void }> {
  const [{ default: pdfMake }, fonts] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  // The font file is CommonJS (`module.exports = vfs`), so the fonts arrive as the default export
  pdfMake.vfs = (fonts as unknown as { default?: Record<string, string> }).default ?? fonts.vfs;
  return pdfMake.createPdf(buildPatientSummaryPdf(summary));
}

export function getSummaryFileName(summary: PatientSummary): string {
  const name = formatHumanName(summary.patient.name?.[0]) || 'benh-nhan';
  return `Phieu-tom-tat-${name.replaceAll(' ', '-')}-${summary.createdAt.toISOString().slice(0, 10)}.pdf`;
}

export async function downloadPatientSummary(summary: PatientSummary): Promise<void> {
  (await createPdf(summary)).download(getSummaryFileName(summary));
}

export async function printPatientSummary(summary: PatientSummary): Promise<void> {
  (await createPdf(summary)).print();
}
