// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Suspense } from 'react';
import type { JSX } from 'react';
import { Outlet } from 'react-router';
import { Loading } from '../../components/Loading';
import { SideMenuLayout } from '../../components/SideMenuLayout';

const sideMenu = {
  title: 'Đặt lịch khám',
  menu: [
    { name: 'Đặt lịch mới', href: '/get-care' },
    { name: 'Lịch hẹn của tôi', href: '/get-care/appointments' },
  ],
};

export function GetCarePage(): JSX.Element {
  return (
    <SideMenuLayout sideMenu={sideMenu}>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
    </SideMenuLayout>
  );
}
