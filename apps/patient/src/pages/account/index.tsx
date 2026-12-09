// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Suspense } from 'react';
import type { JSX } from 'react';
import { Outlet } from 'react-router';
import { SideMenuLayout } from '../../components/SideMenuLayout';

const sideMenu = {
  title: 'Tài khoản',
  menu: [
    { name: 'Thông tin cá nhân', href: '/account/profile' },
    { name: 'Bác sĩ của tôi', href: '/account/provider' },
    { name: 'Gói thành viên', href: '/account/membership-and-billing' },
    { name: 'Quyền riêng tư', href: '/account/privacy' },
  ],
};

export function AccountPage(): JSX.Element {
  return (
    <SideMenuLayout sideMenu={sideMenu}>
      <Suspense fallback={<div>Đang tải...</div>}>
        <Outlet />
      </Suspense>
    </SideMenuLayout>
  );
}
