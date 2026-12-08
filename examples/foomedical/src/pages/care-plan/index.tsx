// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Suspense } from 'react';
import type { JSX } from 'react';
import { Outlet } from 'react-router';
import { Loading } from '../../components/Loading';
import { SideMenuLayout } from '../../components/SideMenuLayout';

const sideMenu = {
  title: 'Kế hoạch chăm sóc',
  menu: [{ name: 'Việc cần làm', href: '/care-plan/action-items' }],
};

export function CarePlanPage(): JSX.Element {
  return (
    <SideMenuLayout sideMenu={sideMenu}>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
    </SideMenuLayout>
  );
}
