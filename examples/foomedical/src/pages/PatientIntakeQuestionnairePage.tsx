// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Questionnaire, QuestionnaireResponse } from '@medplum/fhirtypes';
import { Document, QuestionnaireForm } from '@medplum/react';
import { useState } from 'react';
import type { JSX } from 'react';

export function PatientIntakeQuestionnairePage(): JSX.Element {
  const [isSubmitted, setIsSubmitted] = useState(false);

  async function handleQuestionnaireSubmit(_formData: QuestionnaireResponse): Promise<void> {
    setIsSubmitted(true);
    window.scrollTo(0, 0);
  }

  return (
    <Document width={800}>
      {isSubmitted ? (
        <div>Cảm ơn bạn đã điền thông tin.</div>
      ) : (
        <QuestionnaireForm submitButtonText="Gửi" questionnaire={questionnaire} onSubmit={handleQuestionnaireSubmit} />
      )}
    </Document>
  );
}

const questionnaire: Questionnaire = {
  resourceType: 'Questionnaire',
  status: 'active',
  title: 'Thông tin trước khi khám',
  name: 'patient-intake',
  item: [
    {
      linkId: 'patient-demographics',
      text: 'Thông tin cá nhân',
      type: 'group',
      item: [
        {
          linkId: 'first-name',
          text: 'Tên',
          type: 'string',
          required: true,
        },
        {
          linkId: 'middle-name',
          text: 'Tên đệm',
          type: 'string',
        },
        {
          linkId: 'last-name',
          text: 'Họ',
          type: 'string',
          required: true,
        },
        {
          linkId: 'dob',
          text: 'Ngày sinh',
          type: 'date',
        },
        {
          linkId: 'street',
          text: 'Số nhà, tên đường',
          type: 'string',
        },
        {
          linkId: 'city',
          text: 'Thành phố',
          type: 'string',
        },
        {
          linkId: 'state',
          text: 'Bang',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/us/core/ValueSet/us-core-usps-state',
        },
        {
          linkId: 'zip',
          text: 'Mã bưu chính',
          type: 'string',
        },
        {
          linkId: 'phone',
          text: 'Số điện thoại',
          type: 'string',
        },
        {
          linkId: 'ssn',
          text: 'Số an sinh xã hội (SSN)',
          type: 'string',
          required: true,
        },
        {
          linkId: 'race',
          text: 'Chủng tộc',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/us/core/ValueSet/omb-race-category',
        },
        {
          linkId: 'ethnicity',
          text: 'Dân tộc',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/us/core/ValueSet/omb-ethnicity-category',
        },
        {
          linkId: 'gender-identity',
          text: 'Bản dạng giới',
          type: 'choice',
          answerValueSet: 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113762.1.4.1021.32',
        },
        {
          linkId: 'sexual-orientation',
          text: 'Xu hướng tính dục',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/us/core/ValueSet/us-core-sexual-orientation',
        },
      ],
    },
    {
      linkId: 'emergency-contact',
      text: 'Người liên hệ khẩn cấp',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'emergency-contact-first-name',
          text: 'Tên',
          type: 'string',
        },
        {
          linkId: 'emergency-contact-middle-name',
          text: 'Tên đệm',
          type: 'string',
        },
        {
          linkId: 'emergency-contact-last-name',
          text: 'Họ',
          type: 'string',
        },
        {
          linkId: 'emergency-contact-phone',
          text: 'Số điện thoại',
          type: 'string',
        },
      ],
    },
    {
      linkId: 'allergies',
      text: 'Dị ứng',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'allergy-substance',
          text: 'Chất gây dị ứng',
          type: 'choice',
          answerValueSet: 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113762.1.4.1186.8',
        },
        {
          linkId: 'allergy-reaction',
          text: 'Phản ứng',
          type: 'string',
        },
        {
          linkId: 'allergy-onset',
          text: 'Thời điểm bắt đầu',
          type: 'dateTime',
        },
      ],
    },
    {
      linkId: 'medications',
      text: 'Thuốc đang dùng',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'medication-code',
          text: 'Tên thuốc',
          type: 'choice',
          answerValueSet: 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113762.1.4.1010.4',
        },
        {
          linkId: 'medication-note',
          text: 'Ghi chú',
          type: 'string',
        },
      ],
    },
    {
      linkId: 'medical-history',
      text: 'Tiền sử bệnh',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'medical-history-problem',
          text: 'Vấn đề sức khỏe',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/us/core/ValueSet/us-core-condition-code',
        },
        {
          linkId: 'medical-history-clinical-status',
          text: 'Tình trạng',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/ValueSet/condition-clinical',
        },
        {
          linkId: 'medical-history-onset',
          text: 'Thời điểm bắt đầu',
          type: 'dateTime',
        },
      ],
    },
    {
      linkId: 'family-member-history',
      text: 'Tiền sử bệnh trong gia đình',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'family-member-history-problem',
          text: 'Vấn đề sức khỏe',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/us/core/ValueSet/us-core-condition-code',
        },
        {
          linkId: 'family-member-history-relationship',
          text: 'Quan hệ',
          type: 'choice',
          answerValueSet: 'http://terminology.hl7.org/ValueSet/v3-FamilyMember',
        },
        {
          linkId: 'family-member-history-deceased',
          text: 'Đã mất',
          type: 'boolean',
        },
      ],
    },
    {
      linkId: 'vaccination-history',
      text: 'Lịch sử tiêm chủng',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'immunization-vaccine',
          text: 'Vắc xin',
          type: 'choice',
          answerValueSet: 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113762.1.4.1010.6',
        },
        {
          linkId: 'immunization-date',
          text: 'Ngày tiêm',
          type: 'dateTime',
        },
      ],
    },
    {
      linkId: 'preferred-pharmacy',
      text: 'Nhà thuốc thường dùng',
      type: 'group',
      item: [
        {
          linkId: 'preferred-pharmacy-reference',
          text: 'Nhà thuốc',
          type: 'reference',
          extension: [
            {
              id: 'reference-pharmacy',
              url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-referenceResource',
              valueCodeableConcept: {
                coding: [
                  {
                    system: 'http://hl7.org/fhir/fhir-types',
                    display: 'Organizations',
                    code: 'Organization',
                  },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      linkId: 'coverage-information',
      text: 'Thông tin bảo hiểm',
      type: 'group',
      repeats: true,
      item: [
        {
          linkId: 'insurance-provider',
          text: 'Đơn vị bảo hiểm',
          type: 'reference',
          required: true,
          extension: [
            {
              id: 'reference-insurance',
              url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-referenceResource',
              valueCodeableConcept: {
                coding: [
                  {
                    system: 'http://hl7.org/fhir/fhir-types',
                    display: 'Organizations',
                    code: 'Organization',
                  },
                ],
              },
            },
          ],
        },
        {
          linkId: 'subscriber-id',
          text: 'Mã số bảo hiểm',
          type: 'string',
          required: true,
        },
        {
          linkId: 'relationship-to-subscriber',
          text: 'Quan hệ với chủ thẻ',
          type: 'choice',
          answerValueSet: 'http://hl7.org/fhir/ValueSet/subscriber-relationship',
          required: true,
        },
        {
          linkId: 'related-person',
          text: 'Thông tin chủ thẻ',
          type: 'group',
          enableBehavior: 'all',
          enableWhen: [
            {
              question: 'relationship-to-subscriber',
              operator: '!=',
              answerCoding: {
                system: 'http://terminology.hl7.org/CodeSystem/subscriber-relationship',
                code: 'other',
                display: 'Other',
              },
            },
            {
              question: 'relationship-to-subscriber',
              operator: '!=',
              answerCoding: {
                system: 'http://terminology.hl7.org/CodeSystem/subscriber-relationship',
                code: 'self',
                display: 'Self',
              },
            },
            {
              question: 'relationship-to-subscriber',
              operator: '!=',
              answerCoding: {
                system: 'http://terminology.hl7.org/CodeSystem/subscriber-relationship',
                code: 'injured',
                display: 'Injured Party',
              },
            },
          ],
          item: [
            {
              linkId: 'related-person-first-name',
              text: 'Tên',
              type: 'string',
            },
            {
              linkId: 'related-person-middle-name',
              text: 'Tên đệm',
              type: 'string',
            },
            {
              linkId: 'related-person-last-name',
              text: 'Họ',
              type: 'string',
            },
            {
              linkId: 'related-person-dob',
              text: 'Ngày sinh',
              type: 'date',
            },
            {
              linkId: 'related-person-gender-identity',
              text: 'Bản dạng giới',
              type: 'choice',
              answerValueSet: 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113762.1.4.1021.32',
            },
          ],
        },
      ],
    },
    {
      linkId: 'social-determinants-of-health',
      text: 'Hoàn cảnh sống',
      type: 'group',
      item: [
        {
          linkId: 'housing-status',
          text: 'Tình trạng chỗ ở',
          type: 'choice',
          answerValueSet: 'http://terminology.hl7.org/ValueSet/v3-LivingArrangement',
        },
        {
          linkId: 'education-level',
          text: 'Trình độ học vấn',
          type: 'choice',
          answerValueSet: 'http://terminology.hl7.org/ValueSet/v3-EducationLevel',
        },
        {
          linkId: 'smoking-status',
          text: 'Tình trạng hút thuốc',
          type: 'choice',
          answerValueSet: 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113883.11.20.9.38',
        },
        {
          linkId: 'veteran-status',
          text: 'Là cựu chiến binh',
          type: 'boolean',
        },
        {
          linkId: 'pregnancy-status',
          text: 'Tình trạng thai kỳ',
          type: 'choice',
          code: [
            {
              code: '82810-3',
              display: 'Pregnancy status',
              system: 'http://loinc.org',
            },
          ],
          answerValueSet: 'http://example.com/pregnancy-status',
        },
        {
          linkId: 'estimated-delivery-date',
          text: 'Ngày dự sinh',
          type: 'date',
          code: [
            {
              code: '11778-8',
              display: 'Estimated date of delivery',
              system: 'http://loinc.org',
            },
          ],
          enableWhen: [
            {
              question: 'pregnancy-status',
              operator: '=',
              answerCoding: {
                system: 'http://snomed.info/sct',
                code: '77386006',
                display: 'Pregnancy',
              },
            },
          ],
        },
      ],
    },
    {
      linkId: 'languages-spoken',
      text: 'Ngôn ngữ sử dụng',
      type: 'choice',
      answerValueSet: 'http://hl7.org/fhir/ValueSet/languages',
      repeats: true,
    },
    {
      linkId: 'preferred-language',
      text: 'Ngôn ngữ ưu tiên',
      type: 'choice',
      answerValueSet: 'http://hl7.org/fhir/ValueSet/languages',
    },
    {
      linkId: 'consent-for-treatment',
      text: 'Đồng ý điều trị',
      type: 'group',
      item: [
        {
          linkId: 'consent-for-treatment-signature',
          text: 'Tôi, bệnh nhân ký tên dưới đây (hoặc người đại diện được ủy quyền, cha mẹ, người giám hộ), đồng ý và cho phép thực hiện việc điều trị, thăm khám, dịch vụ y tế, phẫu thuật hoặc thủ thuật chẩn đoán, gồm cả xét nghiệm và chụp X-quang, theo chỉ định của cơ sở này và nhân viên y tế của cơ sở.',
          type: 'boolean',
        },
        {
          linkId: 'consent-for-treatment-date',
          text: 'Ngày',
          type: 'date',
        },
      ],
    },
    {
      linkId: 'agreement-to-pay-for-treatment',
      text: 'Cam kết thanh toán chi phí điều trị',
      type: 'group',
      item: [
        {
          linkId: 'agreement-to-pay-for-treatment-help',
          text: 'Tôi, người chịu trách nhiệm thanh toán, đồng ý trả mọi chi phí do cơ sở này đưa ra trong quá trình điều trị cho bệnh nhân. Nếu bệnh nhân có bảo hiểm của tổ chức quản lý chăm sóc sức khỏe đã ký hợp đồng với cơ sở này, tôi đồng ý trả các khoản đồng chi trả, đồng bảo hiểm và khấu trừ phát sinh trong quá trình điều trị. Người chịu trách nhiệm cũng đồng ý trả cho những dịch vụ điều trị không được công ty bảo hiểm của tôi, bên bảo hiểm thứ ba hoặc bên chi trả khác chấp nhận. Tôi hiểu rằng Sample Hospital tính phí linh hoạt theo số người trong gia đình và thu nhập hằng năm của hộ, và sẽ không từ chối phục vụ vì bệnh nhân không có khả năng thanh toán tại thời điểm khám.',
          type: 'boolean',
        },
        {
          linkId: 'agreement-to-pay-for-treatment-date',
          text: 'Ngày',
          type: 'date',
        },
      ],
    },
    {
      linkId: 'notice-of-privacy-practices',
      text: 'Thông báo về quyền riêng tư',
      type: 'group',
      item: [
        {
          linkId: 'notice-of-privacy-practices-help',
          text: 'Thông báo về quyền riêng tư của Sample Hospital cho biết Sample Hospital có thể sử dụng và tiết lộ thông tin sức khỏe được bảo vệ (PHI) của bạn như thế nào. Tôi hiểu rằng:\n- Tôi có quyền nhận một bản Thông báo về quyền riêng tư của Sample Hospital.\n- Tôi có thể yêu cầu một bản bất cứ lúc nào.\n- Thông báo về quyền riêng tư của Sample Hospital có thể được sửa đổi.',
          type: 'display',
        },
        {
          linkId: 'notice-of-privacy-practices-signature',
          text: 'Tôi xác nhận những điều trên và đã nhận một bản Thông báo về quyền riêng tư của Sample Hospital.',
          type: 'boolean',
        },
        {
          linkId: 'notice-of-privacy-practices-date',
          text: 'Ngày',
          type: 'date',
        },
      ],
    },
    {
      linkId: 'acknowledgement-for-advance-directives',
      text: 'Xác nhận về chỉ thị y tế trước',
      type: 'group',
      item: [
        {
          linkId: 'acknowledgement-for-advance-directives-help',
          text: 'Chỉ thị y tế trước là văn bản trong đó một người nêu trước các quyết định về chăm sóc sức khỏe, phòng khi sau này họ không còn khả năng tự quyết định.',
          type: 'display',
        },
        {
          linkId: 'acknowledgement-for-advance-directives-signature',
          text: 'Tôi xác nhận đã nhận được thông tin về chỉ thị y tế trước.',
          type: 'boolean',
        },
        {
          linkId: 'acknowledgement-for-advance-directives-date',
          text: 'Ngày',
          type: 'date',
        },
      ],
    },
  ],
};
