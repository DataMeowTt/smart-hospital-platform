// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Suspense } from 'react';
import type { JSX } from 'react';
import { Outlet } from 'react-router';
import { Loading } from '../../components/Loading';
import { SideMenuLayout } from '../../components/SideMenuLayout';
import { measurementsMeta } from './Measurement.data';

const sideMenu = {
  title: 'Hồ sơ sức khỏe',
  menu: [
    { name: 'Kết quả xét nghiệm', href: '/health-record/lab-results' },
    { name: 'Đơn thuốc', href: '/health-record/medications' },
    { name: 'Phiếu đã trả lời', href: '/health-record/questionnaire-responses' },
    { name: 'Tiêm chủng', href: '/health-record/vaccines' },
    {
      name: 'Chỉ số sức khỏe',
      href: '/health-record/vitals',
      subMenu: Object.values(measurementsMeta).map(({ title, id }) => ({
        name: title,
        href: `/health-record/vitals/${id}`,
      })),
    },
  ],
};

export function HealthRecord(): JSX.Element {
  return (
    <SideMenuLayout sideMenu={sideMenu}>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
    </SideMenuLayout>
  );
}
