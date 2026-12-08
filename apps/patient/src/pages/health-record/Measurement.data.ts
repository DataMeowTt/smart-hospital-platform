// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

export interface ObservationType {
  id: string;
  code: string;
  title: string;
  /** Standard English name saved in the patient record. */
  recordName: string;
  description: string;
  chartDatasets: {
    label: string;
    /** Standard English name saved in the patient record. */
    recordName: string;
    code?: string;
    unit: string;
    backgroundColor: string;
    borderColor: string;
  }[];
}

const backgroundColor = 'rgba(8, 127, 91, 0.7)';
const borderColor = 'rgba(8, 127, 91, 1)';
const secondBackgroundColor = 'rgba(255, 119, 0, 0.7)';
const secondBorderColor = 'rgba(255, 119, 0, 1)';

export const measurementsMeta: Record<string, ObservationType> = {
  'blood-pressure': {
    id: 'blood-pressure',
    code: '85354-9',
    title: 'Huyết áp',
    recordName: 'Blood Pressure',
    description:
      'Huyết áp là áp lực của máu lên thành mạch. Khi áp lực này cao, nó có thể làm tổn thương mạch máu và tăng nguy cơ nhồi máu cơ tim hoặc đột quỵ. Chúng tôi đo huyết áp định kỳ để chắc chắn huyết áp của bạn không ở mức cao kéo dài. Tình trạng huyết áp cao kéo dài được gọi là tăng huyết áp.',
    chartDatasets: [
      {
        label: 'Tâm trương',
        recordName: 'Diastolic',
        code: '8462-4',
        unit: 'mm[Hg]',
        backgroundColor: secondBackgroundColor,
        borderColor: secondBorderColor,
      },
      {
        label: 'Tâm thu',
        recordName: 'Systolic',
        code: '8480-6',
        unit: 'mm[Hg]',
        backgroundColor,
        borderColor,
      },
    ],
  },
  'body-temperature': {
    id: 'body-temperature',
    code: '8310-5',
    title: 'Nhiệt độ cơ thể',
    recordName: 'Body Temperature',
    description: 'Các lần đo nhiệt độ cơ thể của bạn',
    chartDatasets: [
      {
        label: 'Nhiệt độ cơ thể',
        recordName: 'Body Temperature',
        unit: 'C',
        backgroundColor,
        borderColor,
      },
    ],
  },
  height: {
    id: 'height',
    code: '8302-2',
    title: 'Chiều cao',
    recordName: 'Height',
    description: 'Các lần đo chiều cao của bạn',
    chartDatasets: [
      {
        label: 'Chiều cao',
        recordName: 'Height',
        unit: 'cm',
        backgroundColor,
        borderColor,
      },
    ],
  },
  'respiratory-rate': {
    id: 'respiratory-rate',
    code: '9279-1',
    title: 'Nhịp thở',
    recordName: 'Respiratory Rate',
    description: 'Các lần đo nhịp thở của bạn',
    chartDatasets: [
      {
        label: 'Nhịp thở',
        recordName: 'Respiratory Rate',
        unit: 'breaths/minute',
        backgroundColor,
        borderColor,
      },
    ],
  },
  'heart-rate': {
    id: 'heart-rate',
    code: '8867-4',
    title: 'Nhịp tim',
    recordName: 'Heart Rate',
    description: 'Các lần đo nhịp tim của bạn',
    chartDatasets: [
      {
        label: 'Nhịp tim',
        recordName: 'Heart Rate',
        unit: 'beats/minute',
        backgroundColor,
        borderColor,
      },
    ],
  },
  weight: {
    id: 'weight',
    code: '29463-7',
    title: 'Cân nặng',
    recordName: 'Weight',
    description: 'Các lần đo cân nặng của bạn',
    chartDatasets: [
      {
        label: 'Cân nặng',
        recordName: 'Weight',
        unit: 'kg',
        backgroundColor,
        borderColor,
      },
    ],
  },
};
