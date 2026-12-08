// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { getQuestionnaireAnswers } from '@medplum/core';
import type { Questionnaire, QuestionnaireResponse } from '@medplum/fhirtypes';
import { Document, QuestionnaireForm } from '@medplum/react';
import { useState } from 'react';
import type { JSX } from 'react';

export function ScreeningQuestionnairePage(): JSX.Element {
  const [isSubmitted, setIsSubmitted] = useState(false);

  async function handleQuestionnaireSubmit(formData: QuestionnaireResponse): Promise<void> {
    const answers = getQuestionnaireAnswers(formData);
    console.log(answers);
    setIsSubmitted(true);
    window.scrollTo(0, 0);
  }

  return (
    <Document width={800}>
      {isSubmitted ? (
        <div>Cảm ơn bạn đã hoàn thành khảo sát.</div>
      ) : (
        <QuestionnaireForm submitButtonText="Gửi" questionnaire={questionnaire} onSubmit={handleQuestionnaireSubmit} />
      )}
    </Document>
  );
}

const questionnaire: Questionnaire = {
  id: 'lforms-ahn-hrsn-screening',
  meta: {
    versionId: '1',
    lastUpdated: '2022-07-03T03:13:00.000-04:00',
    source: '#bI9JAV8DuxZjLXqa',
    profile: ['http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire|2.7'],
    tag: [
      {
        code: 'lformsVersion: 30.3.0',
      },
    ],
  },
  language: 'vi',
  extension: [],
  subjectType: ['Patient'],
  status: 'draft',
  experimental: true,
  publisher: 'Center for Medicare and Medicaid Services',
  copyright: 'Public Domain',
  url: 'http://lforms-fhir.nlm.nih.gov/baseR4',
  name: 'AHC HRSN Screening',
  title: 'Khảo sát đời sống (AHC HRSN)',
  resourceType: 'Questionnaire',
  item: [
    {
      type: 'group',
      code: [
        {
          system: 'Custom',
          code: 'coreQuestions',
          display: 'AHC HRSN Screening Core Questions',
        },
      ],
      required: false,
      linkId: '/coreQuestions',
      text: 'Câu hỏi chính',
      prefix: 'I:',
      item: [
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'livingSituation',
              display: 'Living Situation',
            },
          ],
          required: false,
          linkId: '/coreQuestions/livingSituation',
          text: 'Chỗ ở',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '1',
                  display: 'What is your living situation today?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/livingSituation/1',
              text: 'Tình trạng chỗ ở của bạn hiện nay thế nào?',
              prefix: '1.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: '1a1',
                    display: 'Tôi có chỗ ở ổn định',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: '1a2',
                    display: 'Hiện tôi có chỗ ở nhưng lo sẽ mất trong tương lai',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: '1a3',
                    display:
                      'Tôi không có chỗ ở ổn định (đang ở nhờ, ở khách sạn, nhà tạm lánh, ngoài đường, bãi biển, trong xe, nhà bỏ hoang, bến xe, nhà ga hoặc công viên)',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '2',
                  display: 'Think about the place you live. Do you have problems with any of the following?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              repeats: true,
              linkId: '/coreQuestions/livingSituation/2',
              text: 'Hãy nghĩ về nơi bạn đang sống. Bạn có gặp vấn đề nào dưới đây không?',
              prefix: '2.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1*',
                    },
                  ],
                  valueCoding: {
                    code: '2a1',
                    display: 'Côn trùng, kiến hoặc chuột',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: '2a2',
                    display: 'Nấm mốc',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: '2a3',
                    display: 'Sơn hoặc ống nước chứa chì',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: '2a4',
                    display: 'Không đủ sưởi ấm',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: '2a5',
                    display: 'Lò nướng hoặc bếp hỏng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '6*',
                    },
                  ],
                  valueCoding: {
                    code: '2a6',
                    display: 'Thiếu hoặc hỏng thiết bị báo khói',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '7*',
                    },
                  ],
                  valueCoding: {
                    code: '2a7',
                    display: 'Rò rỉ nước',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '8',
                    },
                  ],
                  valueCoding: {
                    code: '2a8',
                    display: 'Không có vấn đề nào ở trên',
                  },
                },
              ],
              item: [
                {
                  text: 'CHỌN TẤT CẢ CÁC Ý ĐÚNG',
                  type: 'display',
                  linkId: '/coreQuestions/livingSituation/2-help',
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                      valueCodeableConcept: {
                        text: 'Help-Button',
                        coding: [
                          {
                            code: 'help',
                            display: 'Help-Button',
                            system: 'http://hl7.org/fhir/questionnaire-item-control',
                          },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'food',
              display: 'Food',
            },
          ],
          required: false,
          linkId: '/coreQuestions/food',
          text: 'Thực phẩm',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '3',
                  display:
                    'Within the past 12 months, you worried that your food would run out before you got money to buy more.',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/food/3',
              text: 'Trong 12 tháng qua, bạn lo rằng sẽ hết thức ăn trước khi có tiền mua thêm.',
              prefix: '3.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1*',
                    },
                  ],
                  valueCoding: {
                    code: 'oTrue',
                    display: 'Thường xuyên đúng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: 'sTrue',
                    display: 'Đôi khi đúng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3',
                    },
                  ],
                  valueCoding: {
                    code: 'nTrue',
                    display: 'Không bao giờ đúng',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '4',
                  display:
                    "Within the past 12 months, the food you bought just didn't last and you didn't have money to get more.",
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/food/4',
              text: 'Trong 12 tháng qua, thức ăn bạn mua không đủ dùng và bạn không có tiền mua thêm.',
              prefix: '4.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1*',
                    },
                  ],
                  valueCoding: {
                    code: 'oTrue',
                    display: 'Thường xuyên đúng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: 'sTrue',
                    display: 'Đôi khi đúng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3',
                    },
                  ],
                  valueCoding: {
                    code: 'nTrue',
                    display: 'Không bao giờ đúng',
                  },
                },
              ],
            },
            {
              text: 'Dưới đây là những điều một số người đã nói về tình hình thực phẩm của họ. Trong 12 tháng qua, những điều này THƯỜNG XUYÊN, ĐÔI KHI hay KHÔNG BAO GIỜ đúng với bạn và gia đình?',
              type: 'display',
              linkId: '/coreQuestions/food-help',
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    text: 'Help-Button',
                    coding: [
                      {
                        code: 'help',
                        display: 'Help-Button',
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'transportation',
              display: 'Transportation',
            },
          ],
          required: false,
          linkId: '/coreQuestions/transportation',
          text: 'Đi lại',
          item: [
            {
              type: 'boolean',
              code: [
                {
                  system: 'Custom',
                  code: '5',
                  display:
                    'In the past 12 months, has lack of reliable transportation kept you from medical appointments, meetings, work or from getting things needed for daily living?',
                },
              ],
              required: false,
              linkId: '/coreQuestions/transportation/5',
              text: 'Trong 12 tháng qua, có khi nào bạn không thể đi khám, đi họp, đi làm hoặc mua đồ dùng cần thiết vì thiếu phương tiện đi lại ổn định không?',
              prefix: '5.',
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'utilities',
              display: 'Utilities',
            },
          ],
          required: false,
          linkId: '/coreQuestions/utilities',
          text: 'Điện, nước, nhiên liệu',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '6',
                  display:
                    'In the past 12 months has the electric, gas, oil, or water company threatened to shut off services in your home?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/utilities/6',
              text: 'Trong 12 tháng qua, công ty điện, khí đốt, dầu hoặc nước có cảnh báo sẽ cắt dịch vụ tại nhà bạn không?',
              prefix: '6.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1*',
                    },
                  ],
                  valueCoding: {
                    code: 'bTrue',
                    display: 'Có',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2',
                    },
                  ],
                  valueCoding: {
                    code: 'bFalse',
                    display: 'Không',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: 'alreadyShutOff',
                    display: 'Đã bị cắt',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'safety',
              display: 'Safety',
            },
          ],
          required: false,
          linkId: '/coreQuestions/safety',
          text: 'An toàn',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '7',
                  display: 'How often does anyone, including family and friends, physically hurt you?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/safety/7',
              text: 'Có ai, kể cả người thân và bạn bè, làm đau bạn về thể chất không? Mức độ thường xuyên thế nào?',
              prefix: '7.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 1,
                    },
                  ],
                  valueCoding: {
                    code: 'fr1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 2,
                    },
                  ],
                  valueCoding: {
                    code: 'fr2',
                    display: 'Hiếm khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 3,
                    },
                  ],
                  valueCoding: {
                    code: 'fr3',
                    display: 'Đôi khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 4,
                    },
                  ],
                  valueCoding: {
                    code: 'fr4',
                    display: 'Khá thường xuyên',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 5,
                    },
                  ],
                  valueCoding: {
                    code: 'fr5',
                    display: 'Rất thường xuyên',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '8',
                  display: 'How often does anyone, including family and friends, insult or talk down to you?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/safety/8',
              text: 'Có ai, kể cả người thân và bạn bè, xúc phạm hoặc coi thường bạn không? Mức độ thường xuyên thế nào?',
              prefix: '8.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 1,
                    },
                  ],
                  valueCoding: {
                    code: 'fr1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 2,
                    },
                  ],
                  valueCoding: {
                    code: 'fr2',
                    display: 'Hiếm khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 3,
                    },
                  ],
                  valueCoding: {
                    code: 'fr3',
                    display: 'Đôi khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 4,
                    },
                  ],
                  valueCoding: {
                    code: 'fr4',
                    display: 'Khá thường xuyên',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 5,
                    },
                  ],
                  valueCoding: {
                    code: 'fr5',
                    display: 'Rất thường xuyên',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '9',
                  display: 'How often does anyone, including family and friends, threaten you with harm?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/safety/9',
              text: 'Có ai, kể cả người thân và bạn bè, đe dọa làm hại bạn không? Mức độ thường xuyên thế nào?',
              prefix: '9.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 1,
                    },
                  ],
                  valueCoding: {
                    code: 'fr1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 2,
                    },
                  ],
                  valueCoding: {
                    code: 'fr2',
                    display: 'Hiếm khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 3,
                    },
                  ],
                  valueCoding: {
                    code: 'fr3',
                    display: 'Đôi khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 4,
                    },
                  ],
                  valueCoding: {
                    code: 'fr4',
                    display: 'Khá thường xuyên',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 5,
                    },
                  ],
                  valueCoding: {
                    code: 'fr5',
                    display: 'Rất thường xuyên',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '10',
                  display: 'How often does anyone, including family and friends, scream or curse at you?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/coreQuestions/safety/10',
              text: 'Có ai, kể cả người thân và bạn bè, la hét hoặc chửi mắng bạn không? Mức độ thường xuyên thế nào?',
              prefix: '10.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 1,
                    },
                  ],
                  valueCoding: {
                    code: 'fr1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 2,
                    },
                  ],
                  valueCoding: {
                    code: 'fr2',
                    display: 'Hiếm khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 3,
                    },
                  ],
                  valueCoding: {
                    code: 'fr3',
                    display: 'Đôi khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 4,
                    },
                  ],
                  valueCoding: {
                    code: 'fr4',
                    display: 'Khá thường xuyên',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                      valueDecimal: 5,
                    },
                  ],
                  valueCoding: {
                    code: 'fr5',
                    display: 'Rất thường xuyên',
                  },
                },
              ],
            },
            {
              type: 'string',
              code: [
                {
                  system: 'Custom',
                  code: 'safetyScore',
                  display: 'Safety score',
                },
              ],
              required: false,
              linkId: '/coreQuestions/safety/safetyScore',
              text: 'Điểm an toàn',
              readOnly: true,
              item: [
                {
                  text: 'Tổng điểm các câu 7 đến 10 từ 11 trở lên cho thấy người trả lời có thể không an toàn.',
                  type: 'display',
                  linkId: '/coreQuestions/safety/safetyScore-help',
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                      valueCodeableConcept: {
                        text: 'Help-Button',
                        coding: [
                          {
                            code: 'help',
                            display: 'Help-Button',
                            system: 'http://hl7.org/fhir/questionnaire-item-control',
                          },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
            {
              text: 'Nhiều người từng bị bạo lực, ngược đãi và điều đó ảnh hưởng đến sức khỏe, nên chúng tôi hỏi các câu dưới đây. Tổng điểm từ 11 trở lên cho thấy người trả lời có thể không an toàn.',
              type: 'display',
              linkId: '/coreQuestions/safety-help',
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    text: 'Help-Button',
                    coding: [
                      {
                        code: 'help',
                        display: 'Help-Button',
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
        {
          text: 'Người chọn câu trả lời có dấu sao (*) có thể đang thiếu hỗ trợ xã hội liên quan đến sức khỏe.',
          type: 'display',
          linkId: '/coreQuestions-help',
          extension: [
            {
              url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
              valueCodeableConcept: {
                text: 'Help-Button',
                coding: [
                  {
                    code: 'help',
                    display: 'Help-Button',
                    system: 'http://hl7.org/fhir/questionnaire-item-control',
                  },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      type: 'group',
      code: [
        {
          system: 'Custom',
          code: 'supplementalQuestions',
          display: 'AHC HRSN Screening Supplemental Questions',
        },
      ],
      required: false,
      linkId: '/supplementalQuestions',
      text: 'Câu hỏi bổ sung',
      prefix: 'II:',
      item: [
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'financialStrain',
              display: 'Financial Strain',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/financialStrain',
          text: 'Khó khăn tài chính',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '11',
                  display:
                    'How hard is it for you to pay for the very basics like food, housing, medical care, and heating? Would you say it is:',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/financialStrain/11',
              text: 'Việc chi trả cho những nhu cầu cơ bản như thức ăn, chỗ ở, khám chữa bệnh và sưởi ấm khó khăn với bạn đến mức nào?',
              prefix: '11.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1*',
                    },
                  ],
                  valueCoding: {
                    code: '11a1',
                    display: 'Rất khó',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: '11a2',
                    display: 'Hơi khó',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3',
                    },
                  ],
                  valueCoding: {
                    code: '11a3',
                    display: 'Không khó chút nào',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'employment',
              display: 'Employment',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/employment',
          text: 'Việc làm',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '10',
                  display: 'Do you want help finding or keeping work or a job?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/employment/10',
              text: 'Bạn có muốn được hỗ trợ tìm việc hoặc giữ việc làm không?',
              prefix: '10.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1*',
                    },
                  ],
                  valueCoding: {
                    code: '12a1',
                    display: 'Có, hỗ trợ tìm việc',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: '12a2',
                    display: 'Có, hỗ trợ giữ việc',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3',
                    },
                  ],
                  valueCoding: {
                    code: '12a3',
                    display: 'Tôi không cần hoặc không muốn hỗ trợ',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'familyCommunitySupport',
              display: 'Family and Community Support',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/familyCommunitySupport',
          text: 'Hỗ trợ từ gia đình và cộng đồng',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '13',
                  display:
                    'If for any reason you need help with day-to-day activities such as bathing, preparing meals, shopping, managing finances, etc., do you get the help you need?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/familyCommunitySupport/13',
              text: 'Nếu vì lý do nào đó bạn cần giúp đỡ trong sinh hoạt hằng ngày như tắm rửa, nấu ăn, mua sắm, quản lý tiền bạc, bạn có nhận được sự giúp đỡ cần thiết không?',
              prefix: '13.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: '13a1',
                    display: 'Tôi không cần giúp đỡ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2',
                    },
                  ],
                  valueCoding: {
                    code: '13a2',
                    display: 'Tôi nhận đủ sự giúp đỡ cần thiết',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: '13a3',
                    display: 'Tôi cần thêm một chút giúp đỡ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: '13a4',
                    display: 'Tôi cần thêm rất nhiều giúp đỡ',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '14',
                  display: 'How often do you feel lonely or isolated from those around you?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/familyCommunitySupport/14',
              text: 'Bạn có thường cảm thấy cô đơn hoặc tách biệt với những người xung quanh không?',
              prefix: '14.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: '14a1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2',
                    },
                  ],
                  valueCoding: {
                    code: '14a2',
                    display: 'Hiếm khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3',
                    },
                  ],
                  valueCoding: {
                    code: '14a3',
                    display: 'Đôi khi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: '14a4',
                    display: 'Thường xuyên',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: '14a5',
                    display: 'Luôn luôn',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'education',
              display: 'Education',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/education',
          text: 'Học tập',
          item: [
            {
              type: 'boolean',
              code: [
                {
                  system: 'Custom',
                  code: '15',
                  display: 'Do you speak a language other than English at home?',
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/education/15',
              text: 'Ở nhà bạn có nói ngôn ngữ nào khác tiếng Anh không?',
              prefix: '15.',
            },
            {
              type: 'boolean',
              code: [
                {
                  system: 'Custom',
                  code: '16',
                  display:
                    'Do you want help with school or training? For example, starting or completing job training or getting a high school diploma, GED or equivalent.',
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/education/16',
              text: 'Bạn có muốn được hỗ trợ về học tập hoặc đào tạo không? Ví dụ: bắt đầu hoặc hoàn thành khóa học nghề, lấy bằng trung học phổ thông hoặc tương đương.',
              prefix: '16.',
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'physicalActivity',
              display: 'Physical Activity',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/physicalActivity',
          text: 'Vận động',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '17',
                  display:
                    'In the last 30 days, other than the activities you did for work, on average, how many days per week did you engage in moderate exercise (like walking fast, running, jogging, dancing, swimming, biking, or other similar activities)?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/physicalActivity/17',
              text: 'Trong 30 ngày qua, ngoài hoạt động trong công việc, trung bình mỗi tuần bạn tập thể dục mức vừa phải bao nhiêu ngày (như đi bộ nhanh, chạy, nhảy múa, bơi, đạp xe hoặc hoạt động tương tự)?',
              prefix: '17.',
              answerOption: [
                {
                  valueCoding: {
                    code: '0',
                    display: '0',
                  },
                },
                {
                  valueCoding: {
                    code: '1',
                    display: '1',
                  },
                },
                {
                  valueCoding: {
                    code: '2',
                    display: '2',
                  },
                },
                {
                  valueCoding: {
                    code: '3',
                    display: '3',
                  },
                },
                {
                  valueCoding: {
                    code: '4',
                    display: '4',
                  },
                },
                {
                  valueCoding: {
                    code: '5',
                    display: '5',
                  },
                },
                {
                  valueCoding: {
                    code: '6',
                    display: '6',
                  },
                },
                {
                  valueCoding: {
                    code: '7',
                    display: '7',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '18',
                  display:
                    'On average, how many minutes did you usually spend exercising at this level on one of those days?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/physicalActivity/18',
              text: 'Trung bình mỗi ngày tập như vậy, bạn tập bao nhiêu phút?',
              prefix: '18.',
              answerOption: [
                {
                  valueCoding: {
                    code: '0',
                    display: '0',
                  },
                },
                {
                  valueCoding: {
                    code: '10',
                    display: '10',
                  },
                },
                {
                  valueCoding: {
                    code: '20',
                    display: '20',
                  },
                },
                {
                  valueCoding: {
                    code: '30',
                    display: '30',
                  },
                },
                {
                  valueCoding: {
                    code: '40',
                    display: '40',
                  },
                },
                {
                  valueCoding: {
                    code: '50',
                    display: '50',
                  },
                },
                {
                  valueCoding: {
                    code: '60',
                    display: '60',
                  },
                },
                {
                  valueCoding: {
                    code: '90',
                    display: '90',
                  },
                },
                {
                  valueCoding: {
                    code: '120',
                    display: '120',
                  },
                },
                {
                  valueCoding: {
                    code: 'ge150',
                    display: 'Từ 150 trở lên',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'substanceUse',
              display: 'Substance Use',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/substanceUse',
          text: 'Sử dụng chất',
          item: [
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '19',
                  display:
                    'How many times in the past 12 months have you had 5 or more drinks in a day (males) or 4 or more drinks in a day (females)? One drink is 12 ounces of beer, 5 ounces of wine, or 1.5 ounces of 80-proof spirits.',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/substanceUse/19',
              text: 'Trong 12 tháng qua, bao nhiêu lần bạn uống từ 5 ly trở lên (nam) hoặc từ 4 ly trở lên (nữ) trong một ngày? Một ly tương đương 355 ml bia, 150 ml rượu vang hoặc 45 ml rượu mạnh 40 độ.',
              prefix: '19.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq2',
                    display: 'Một hoặc hai lần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq3',
                    display: 'Hằng tháng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq4',
                    display: 'Hằng tuần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq5',
                    display: 'Hằng ngày hoặc gần như hằng ngày',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '20',
                  display:
                    'How many times in the past 12 months have you used tobacco products (like cigarettes, cigars, snuff, chew, electronic cigarettes)?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/substanceUse/20',
              text: 'Trong 12 tháng qua, bao nhiêu lần bạn dùng sản phẩm thuốc lá (như thuốc lá điếu, xì gà, thuốc lá hít, thuốc lá nhai, thuốc lá điện tử)?',
              prefix: '20.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq2',
                    display: 'Một hoặc hai lần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq3',
                    display: 'Hằng tháng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq4',
                    display: 'Hằng tuần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq5',
                    display: 'Hằng ngày hoặc gần như hằng ngày',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '21',
                  display: 'How many times in the past year have you used prescription drugs for non-medical reasons?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/substanceUse/21',
              text: 'Trong năm qua, bao nhiêu lần bạn dùng thuốc kê đơn không vì lý do y tế?',
              prefix: '21.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq2',
                    display: 'Một hoặc hai lần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq3',
                    display: 'Hằng tháng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq4',
                    display: 'Hằng tuần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq5',
                    display: 'Hằng ngày hoặc gần như hằng ngày',
                  },
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '22',
                  display: 'How many times in the past year have you used illegal drugs?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/substanceUse/22',
              text: 'Trong năm qua, bao nhiêu lần bạn dùng chất cấm?',
              prefix: '22.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq1',
                    display: 'Không bao giờ',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq2',
                    display: 'Một hoặc hai lần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq3',
                    display: 'Hằng tháng',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq4',
                    display: 'Hằng tuần',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: 'alFreq5',
                    display: 'Hằng ngày hoặc gần như hằng ngày',
                  },
                },
              ],
            },
            {
              text: 'Các câu tiếp theo hỏi về rượu bia, thuốc lá và các chất khác. Một số chất do bác sĩ kê đơn (như thuốc giảm đau), chỉ tính khi bạn dùng sai mục đích hoặc sai liều được kê. Có một câu hỏi về chất cấm, chúng tôi hỏi chỉ để tìm dịch vụ cộng đồng có thể hỗ trợ bạn.',
              type: 'display',
              linkId: '/supplementalQuestions/substanceUse-help',
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    text: 'Help-Button',
                    coding: [
                      {
                        code: 'help',
                        display: 'Help-Button',
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'mentalHealth',
              display: 'Mental Health',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/mentalHealth',
          text: 'Sức khỏe tinh thần',
          item: [
            {
              type: 'group',
              code: [
                {
                  system: 'Custom',
                  code: '23',
                  display: 'Over the past 2 weeks, how often have you been bothered by any of the following problems?',
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/mentalHealth/23',
              text: 'Trong 2 tuần qua, bạn có thường bị những vấn đề sau làm phiền không?',
              prefix: '23.',
              item: [
                {
                  type: 'choice',
                  code: [
                    {
                      system: 'Custom',
                      code: '23a',
                      display: 'Little interest or pleasure in doing things?',
                    },
                  ],
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                      valueCodeableConcept: {
                        coding: [
                          {
                            system: 'http://hl7.org/fhir/questionnaire-item-control',
                            code: 'drop-down',
                            display: 'Drop down',
                          },
                        ],
                        text: 'Drop down',
                      },
                    },
                  ],
                  required: false,
                  linkId: '/supplementalQuestions/mentalHealth/23/23a',
                  text: 'Ít hứng thú hoặc ít thấy vui khi làm mọi việc?',
                  prefix: 'a.',
                  answerOption: [
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 0,
                        },
                      ],
                      valueCoding: {
                        code: '23a1',
                        display: 'Không hề',
                      },
                    },
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 1,
                        },
                      ],
                      valueCoding: {
                        code: '23a2',
                        display: 'Vài ngày',
                      },
                    },
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 2,
                        },
                      ],
                      valueCoding: {
                        code: '23a3',
                        display: 'Hơn một nửa số ngày',
                      },
                    },
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 3,
                        },
                      ],
                      valueCoding: {
                        code: '23a4',
                        display: 'Gần như mỗi ngày',
                      },
                    },
                  ],
                },
                {
                  type: 'choice',
                  code: [
                    {
                      system: 'Custom',
                      code: '23b',
                      display: 'Feeling down, depressed, or hopeless?',
                    },
                  ],
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                      valueCodeableConcept: {
                        coding: [
                          {
                            system: 'http://hl7.org/fhir/questionnaire-item-control',
                            code: 'drop-down',
                            display: 'Drop down',
                          },
                        ],
                        text: 'Drop down',
                      },
                    },
                  ],
                  required: false,
                  linkId: '/supplementalQuestions/mentalHealth/23/23b',
                  text: 'Cảm thấy buồn bã, chán nản hoặc tuyệt vọng?',
                  prefix: 'b.',
                  answerOption: [
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 0,
                        },
                      ],
                      valueCoding: {
                        code: '23a1',
                        display: 'Không hề',
                      },
                    },
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 1,
                        },
                      ],
                      valueCoding: {
                        code: '23a2',
                        display: 'Vài ngày',
                      },
                    },
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 2,
                        },
                      ],
                      valueCoding: {
                        code: '23a3',
                        display: 'Hơn một nửa số ngày',
                      },
                    },
                    {
                      extension: [
                        {
                          url: 'http://hl7.org/fhir/StructureDefinition/ordinalValue',
                          valueDecimal: 3,
                        },
                      ],
                      valueCoding: {
                        code: '23a4',
                        display: 'Gần như mỗi ngày',
                      },
                    },
                  ],
                },
                {
                  type: 'string',
                  code: [
                    {
                      system: 'Custom',
                      code: 'metalHealthScore',
                      display: 'Mental health score',
                    },
                  ],
                  required: false,
                  linkId: '/supplementalQuestions/mentalHealth//supplementalQuestions/mentalHealth/23/metalHealthScore',
                  text: 'Điểm sức khỏe tinh thần',
                  readOnly: true,
                },
                {
                  text: 'Tổng điểm câu 23a và 23b từ 3 trở lên cho thấy người trả lời có thể cần hỗ trợ về sức khỏe tinh thần.',
                  type: 'display',
                  linkId: '/supplementalQuestions/mentalHealth/23-help',
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                      valueCodeableConcept: {
                        text: 'Help-Button',
                        coding: [
                          {
                            code: 'help',
                            display: 'Help-Button',
                            system: 'http://hl7.org/fhir/questionnaire-item-control',
                          },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
            {
              type: 'choice',
              code: [
                {
                  system: 'Custom',
                  code: '24',
                  display:
                    'Stress means a situation in which a person feels tense, restless, nervous, or anxious, or is unable to sleep at night because his or her mind is troubled all the time. Do you feel this kind of stress these days?',
                },
              ],
              extension: [
                {
                  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                  valueCodeableConcept: {
                    coding: [
                      {
                        system: 'http://hl7.org/fhir/questionnaire-item-control',
                        code: 'drop-down',
                        display: 'Drop down',
                      },
                    ],
                    text: 'Drop down',
                  },
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/mentalHealth/24',
              text: 'Căng thẳng là khi một người thấy bồn chồn, lo lắng, bất an hoặc mất ngủ vì lúc nào cũng phải suy nghĩ. Dạo này bạn có thấy căng thẳng như vậy không?',
              prefix: '24.',
              answerOption: [
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '1',
                    },
                  ],
                  valueCoding: {
                    code: '24a1',
                    display: 'Không hề',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '2*',
                    },
                  ],
                  valueCoding: {
                    code: '24a2',
                    display: 'Một chút',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '3*',
                    },
                  ],
                  valueCoding: {
                    code: '24a3',
                    display: 'Hơi hơi',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '4*',
                    },
                  ],
                  valueCoding: {
                    code: '24a4',
                    display: 'Khá nhiều',
                  },
                },
                {
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-optionPrefix',
                      valueString: '5*',
                    },
                  ],
                  valueCoding: {
                    code: '24a5',
                    display: 'Rất nhiều',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'group',
          code: [
            {
              system: 'Custom',
              code: 'disabilities',
              display: 'Disabilities',
            },
          ],
          required: false,
          linkId: '/supplementalQuestions/disabilities',
          text: 'Khuyết tật',
          item: [
            {
              type: 'boolean',
              code: [
                {
                  system: 'Custom',
                  code: '25',
                  display:
                    'Because of a physical, mental, or emotional condition, do you have serious difficulty concentrating, remembering, or making decisions? (5 years old or older)',
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/disabilities/25',
              text: 'Do tình trạng thể chất, tâm thần hoặc cảm xúc, bạn có gặp khó khăn nghiêm trọng khi tập trung, ghi nhớ hoặc ra quyết định không? (từ 5 tuổi trở lên)',
              prefix: '25.',
            },
            {
              type: 'boolean',
              code: [
                {
                  system: 'Custom',
                  code: '26',
                  display:
                    "Because of a physical, mental, or emotional condition, do you have difficulty doing errands alone such as visiting a doctor's office or shopping? (15 years old or older)",
                },
              ],
              required: false,
              linkId: '/supplementalQuestions/disabilities/26',
              text: 'Do tình trạng thể chất, tâm thần hoặc cảm xúc, bạn có gặp khó khăn khi tự mình đi khám hoặc mua sắm không? (từ 15 tuổi trở lên)',
              prefix: '26.',
            },
          ],
        },
        {
          text: 'Người chọn câu trả lời có dấu sao (*) có thể đang thiếu hỗ trợ xã hội liên quan đến sức khỏe.',
          type: 'display',
          linkId: '/supplementalQuestions-help',
          extension: [
            {
              url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
              valueCodeableConcept: {
                text: 'Help-Button',
                coding: [
                  {
                    code: 'help',
                    display: 'Help-Button',
                    system: 'http://hl7.org/fhir/questionnaire-item-control',
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  ],
};
