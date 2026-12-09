// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

export const CONSENT_SYSTEM = 'https://foomedical.example.com/consent';

/** What the patient agrees to. Each purpose is a separate choice and a separate Consent resource. */
export type ConsentPurpose = 'treatment' | 'ai-assistant';

export const CONSENT_PURPOSES: readonly ConsentPurpose[] = ['treatment', 'ai-assistant'];

export interface ConsentTerms {
  readonly purpose: ConsentPurpose;
  readonly title: string;
  readonly text: string;
  /** A patient must agree to this purpose to use the service. */
  readonly required: boolean;
}

/**
 * The version of the wording below. Change it whenever the wording changes: each recorded
 * choice keeps the version and the exact text the patient saw.
 */
export const CONSENT_VERSION = '2026-12-09';

export const CONSENT_TERMS: readonly ConsentTerms[] = [
  {
    purpose: 'treatment',
    title: 'Đồng ý xử lý dữ liệu để khám chữa bệnh',
    required: true,
    text:
      'Tôi đồng ý để cơ sở y tế thu thập, lưu trữ và xử lý dữ liệu cá nhân và dữ liệu sức khỏe của tôi ' +
      '(họ tên, ngày sinh, thông tin liên hệ, tiền sử bệnh, kết quả khám, xét nghiệm, đơn thuốc) ' +
      'để đặt lịch, khám, chữa bệnh và theo dõi điều trị. Chỉ nhân viên y tế có thẩm quyền được truy cập ' +
      'dữ liệu này và mọi thao tác đều được ghi nhật ký. Tôi có quyền xem, yêu cầu chỉnh sửa dữ liệu và ' +
      'rút lại sự đồng ý bằng cách liên hệ cơ sở y tế.',
  },
  {
    purpose: 'ai-assistant',
    title: 'Đồng ý dùng trợ lý AI hỗ trợ tóm tắt hồ sơ',
    required: false,
    text:
      'Tôi đồng ý để bác sĩ dùng trợ lý AI tóm tắt hồ sơ và gợi ý thao tác dựa trên dữ liệu sức khỏe của tôi. ' +
      'Dữ liệu cần thiết được gửi tới dịch vụ AI bên ngoài để xử lý. Mọi gợi ý của AI đều do bác sĩ kiểm tra ' +
      'và quyết định. Không đồng ý không ảnh hưởng tới việc khám chữa bệnh. Tôi có thể đổi lựa chọn này ' +
      'bất cứ lúc nào trong mục Tài khoản.',
  },
];

export function getConsentTerms(purpose: ConsentPurpose): ConsentTerms {
  return CONSENT_TERMS.find((t) => t.purpose === purpose) as ConsentTerms;
}

export function isConsentPurpose(value: unknown): value is ConsentPurpose {
  return CONSENT_PURPOSES.includes(value as ConsentPurpose);
}
